const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const db = require('../config/db');
const s3Client = require('../config/s3');
const verifyToken = require('../middleware/auth');
const { encryptBuffer, decryptBuffer } = require('../utils/crypto');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

function streamToBuffer(stream) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
    });
}

router.post('/encrypt-download', upload.single('file'), (req, res) => {
    try {
        const { password } = req.body;
        const file = req.file;
        if (!file || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn file và nhập mật khẩu' });
        }
        const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        if (originalName.toLowerCase().endsWith('.enc')) {
            return res.status(400).json({ message: 'Không được phép tải lên file có định dạng .enc để mã hóa' });
        }
        const encryptedData = encryptBuffer(file.buffer, password);
        const downloadName = originalName + '.enc';
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Filename', encodeURIComponent(downloadName));
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
        return res.send(encryptedData);
    } catch (err) {
        return res.status(500).json({ message: 'Quá trình mã hóa thất bại' });
    }
});

router.post('/decrypt-download', upload.single('file'), (req, res) => {
    try {
        const { password } = req.body;
        const file = req.file;
        if (!file || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn file .enc và nhập mật khẩu' });
        }
        const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        if (!originalName.toLowerCase().endsWith('.enc')) {
            return res.status(400).json({ message: 'Chỉ chấp nhận file có định dạng .enc để giải mã' });
        }
        const decryptedData = decryptBuffer(file.buffer, password);
        const restoredName = originalName.replace(/\.enc$/i, '') || 'decrypted_file';
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Filename', encodeURIComponent(restoredName));
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(restoredName)}`);
        return res.send(decryptedData);
    } catch (err) {
        return res.status(400).json({ message: 'Mật khẩu giải mã không chính xác hoặc file bị hỏng' });
    }
});

router.post('/encrypt-upload', verifyToken, upload.single('file'), async (req, res) => {
    try {
        const { password } = req.body;
        const file = req.file;
        if (!file || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn file và nhập mật khẩu' });
        }
        const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        if (originalName.toLowerCase().endsWith('.enc')) {
            return res.status(400).json({ message: 'Không được phép tải lên file có định dạng .enc để mã hóa' });
        }
        const encryptedData = encryptBuffer(file.buffer, password);
        const storedName = `${req.user.id}/${crypto.randomUUID()}.enc`;

        await s3Client.send(new PutObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: storedName,
            Body: encryptedData,
            ContentType: 'application/octet-stream'
        }));

        await db.query(
            'INSERT INTO `file` (user_id, original_name, stored_name, size) VALUES (?, ?, ?, ?)',
            [req.user.id, originalName, storedName, file.size]
        );

        return res.status(201).json({ message: 'Mã hóa và lưu trữ trên hệ thống thành công' });
    } catch (err) {
        return res.status(500).json({ message: 'Lỗi khi lưu trữ file lên hệ thống' });
    }
});

router.get('/', verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query(
            'SELECT id, original_name, size, created_at FROM `file` WHERE user_id = ? ORDER BY created_at DESC',
            [req.user.id]
        );
        return res.json(rows);
    } catch (err) {
        return res.status(500).json({ message: 'Không thể tải danh sách file' });
    }
});

router.post('/:id/download', verifyToken, async (req, res) => {
    try {
        const { password } = req.body;
        if (!password) {
            return res.status(400).json({ message: 'Vui lòng nhập mật khẩu' });
        }
        const [rows] = await db.query(
            'SELECT original_name, stored_name FROM `file` WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Không tìm thấy file' });
        }
        const fileRecord = rows[0];
        const s3Response = await s3Client.send(new GetObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: fileRecord.stored_name
        }));
        const encryptedBuffer = await streamToBuffer(s3Response.Body);
        const decryptedData = decryptBuffer(encryptedBuffer, password);

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('X-Filename', encodeURIComponent(fileRecord.original_name));
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileRecord.original_name)}`);
        return res.send(decryptedData);
    } catch (err) {
        return res.status(400).json({ message: 'Mật khẩu không chính xác hoặc không thể tải file' });
    }
});

router.post('/:id/delete', verifyToken, async (req, res) => {
    try {
        const { password } = req.body;
        if (!password) {
            return res.status(400).json({ message: 'Vui lòng nhập mật khẩu' });
        }
        const [rows] = await db.query(
            'SELECT stored_name FROM `file` WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Không tìm thấy file' });
        }
        const fileRecord = rows[0];
        const s3Response = await s3Client.send(new GetObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: fileRecord.stored_name
        }));
        const encryptedBuffer = await streamToBuffer(s3Response.Body);
        decryptBuffer(encryptedBuffer, password);

        await s3Client.send(new DeleteObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: fileRecord.stored_name
        }));

        await db.query('DELETE FROM `file` WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);

        return res.json({ message: 'Đã xóa file khỏi hệ thống' });
    } catch (err) {
        return res.status(400).json({ message: 'Mật khẩu không chính xác, không thể xóa file' });
    }
});

module.exports = router;