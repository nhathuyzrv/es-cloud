const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const router = express.Router();

router.post('/register', async (req, res) => {
    try {
        const { name, username, password } = req.body;
        if (!name || !username || !password) {
            return res.status(400).json({ message: 'Vui lòng nhập đầy đủ họ tên, tên đăng nhập và mật khẩu' });
        }
        const [existing] = await db.query('SELECT id FROM `user` WHERE username = ?', [username.trim()]);
        if (existing.length > 0) {
            return res.status(409).json({ message: 'Tên đăng nhập đã tồn tại' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.query(
            'INSERT INTO `user` (name, username, password) VALUES (?, ?, ?)',
            [name.trim(), username.trim(), hashedPassword]
        );
        return res.status(201).json({ message: 'Đăng ký thành công' });
    } catch (err) {
        return res.status(500).json({ message: 'Đã có lỗi xảy ra' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: 'Vui lòng nhập tên đăng nhập và mật khẩu' });
        }
        const [rows] = await db.query('SELECT id, name, username, password FROM `user` WHERE username = ?', [username.trim()]);
        if (rows.length === 0) {
            return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không đúng' });
        }
        const user = rows[0];
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Tên đăng nhập hoặc mật khẩu không đúng' });
        }
        const token = jwt.sign(
            { id: user.id, name: user.name, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );
        return res.json({
            token,
            user: { id: user.id, name: user.name, username: user.username }
        });
    } catch (err) {
        return res.status(500).json({ message: 'Đã có lỗi xảy ra' });
    }
});

module.exports = router;