const express = require('express');
const multer = require('multer');
const path = require('path');
const JSZip = require('jszip');
const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const db = require('../config/db');
const s3Client = require('../config/s3');
const verifyToken = require('../middleware/auth');
const {
    decryptBuffer,
    encryptFileWithName,
    verifyEncryptedFilename,
    decryptFileWithName
} = require('../utils/crypto');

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

function getUniqueEntryName(usedNames, desiredName) {
    if (!usedNames.has(desiredName)) {
        usedNames.add(desiredName);
        return desiredName;
    }
    const ext = path.extname(desiredName);
    const base = path.basename(desiredName, ext);
    let counter = 1;
    let candidate = `${base} (${counter})${ext}`;
    while (usedNames.has(candidate)) {
        counter += 1;
        candidate = `${base} (${counter})${ext}`;
    }
    usedNames.add(candidate);
    return candidate;
}

router.post('/verify-decrypt', (req, res) => {
    try {
        const { password, files } = req.body;
        if (!password || !Array.isArray(files) || files.length === 0) {
            return res.status(400).json({ message: 'Vui lòng chọn ít nhất một file .enc và nhập mật khẩu' });
        }

        for (const item of files) {
            if (!item || typeof item.name !== 'string' || typeof item.salt !== 'string') {
                return res.status(400).json({ message: 'Dữ liệu kiểm tra không hợp lệ' });
            }
            if (!item.name.toLowerCase().endsWith('.enc')) {
                return res.status(400).json({ message: 'Chỉ chấp nhận file có định dạng .enc để giải mã' });
            }
            const saltBuffer = Buffer.from(item.salt, 'hex');
            try {
                verifyEncryptedFilename(saltBuffer, item.name, password);
            } catch (err) {
                if (files.length === 1) {
                    return res.status(400).json({ message: 'Mật khẩu giải mã không chính xác hoặc file bị hỏng' });
                }
                return res.status(400).json({
                    message: `Tệp "${item.name}" không khớp mật khẩu giải mã hoặc bị hỏng. Vui lòng tách riêng các tệp có mật khẩu khác nhau.`
                });
            }
        }

        return res.json({ valid: true });
    } catch (err) {
        return res.status(400).json({ message: 'Không thể xác thực mật khẩu giải mã' });
    }
});

router.post('/encrypt-download', upload.array('files'), async (req, res) => {
    try {
        const { password } = req.body;
        const files = req.files;
        if (!files || files.length === 0 || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn ít nhất một file và nhập mật khẩu' });
        }

        for (const file of files) {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            if (originalName.toLowerCase().endsWith('.enc')) {
                return res.status(400).json({ message: 'Không được phép tải lên file có định dạng .enc để mã hóa' });
            }
        }

        if (files.length === 1) {
            const file = files[0];
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            const { encryptedBuffer, encryptedFilename } = encryptFileWithName(file.buffer, originalName, password);
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('X-Filename', encodeURIComponent(encryptedFilename));
            res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(encryptedFilename)}`);
            return res.send(encryptedBuffer);
        }

        const zip = new JSZip();
        const usedNames = new Set();

        for (const file of files) {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            const { encryptedBuffer, encryptedFilename } = encryptFileWithName(file.buffer, originalName, password);
            const entryName = getUniqueEntryName(usedNames, encryptedFilename);
            zip.file(entryName, encryptedBuffer);
        }

        const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
        const zipFilename = 'escloud_encrypted.zip';
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('X-Filename', encodeURIComponent(zipFilename));
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(zipFilename)}`);
        return res.send(zipBuffer);
    } catch (err) {
        return res.status(500).json({ message: 'Quá trình mã hóa thất bại' });
    }
});

router.post('/decrypt-download', upload.array('files'), async (req, res) => {
    try {
        const { password } = req.body;
        const files = req.files;
        if (!files || files.length === 0 || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn ít nhất một file .enc và nhập mật khẩu' });
        }

        for (const file of files) {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            if (!originalName.toLowerCase().endsWith('.enc')) {
                return res.status(400).json({ message: 'Chỉ chấp nhận file có định dạng .enc để giải mã' });
            }
        }

        if (files.length === 1) {
            const file = files[0];
            const encName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            try {
                const { decryptedBuffer, originalFilename } = decryptFileWithName(file.buffer, encName, password);
                res.setHeader('Content-Type', 'application/octet-stream');
                res.setHeader('X-Filename', encodeURIComponent(originalFilename));
                res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(originalFilename)}`);
                return res.send(decryptedBuffer);
            } catch (decryptErr) {
                return res.status(400).json({ message: 'Mật khẩu giải mã không chính xác hoặc tên/nội dung file bị hỏng' });
            }
        }

        const zip = new JSZip();
        const usedNames = new Set();

        for (const file of files) {
            const encName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            let result;
            try {
                result = decryptFileWithName(file.buffer, encName, password);
            } catch (decryptErr) {
                return res.status(400).json({
                    message: `Tệp "${encName}" không khớp mật khẩu giải mã hoặc bị hỏng. Vui lòng tách riêng các tệp có mật khẩu khác nhau.`
                });
            }
            const entryName = getUniqueEntryName(usedNames, result.originalFilename);
            zip.file(entryName, result.decryptedBuffer);
        }

        const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
        const zipFilename = 'escloud_decrypted.zip';
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('X-Filename', encodeURIComponent(zipFilename));
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(zipFilename)}`);
        return res.send(zipBuffer);
    } catch (err) {
        return res.status(400).json({ message: 'Quá trình giải mã thất bại' });
    }
});

router.post('/encrypt-upload', verifyToken, upload.array('files'), async (req, res) => {
    try {
        const { password } = req.body;
        const files = req.files;
        if (!files || files.length === 0 || !password) {
            return res.status(400).json({ message: 'Vui lòng chọn ít nhất một file và nhập mật khẩu' });
        }

        for (const file of files) {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            if (originalName.toLowerCase().endsWith('.enc')) {
                return res.status(400).json({ message: 'Không được phép tải lên file có định dạng .enc để mã hóa' });
            }
        }

        for (const file of files) {
            const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
            const { encryptedBuffer, encryptedFilename } = encryptFileWithName(file.buffer, originalName, password);
            const storedName = `${req.user.id}/${encryptedFilename}`;

            await s3Client.send(new PutObjectCommand({
                Bucket: process.env.AWS_S3_BUCKET,
                Key: storedName,
                Body: encryptedBuffer,
                ContentType: 'application/octet-stream'
            }));

            await db.query(
                'INSERT INTO `file` (user_id, original_name, stored_name, size) VALUES (?, ?, ?, ?)',
                [req.user.id, originalName, storedName, file.size]
            );
        }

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