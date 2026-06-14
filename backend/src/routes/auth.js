import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authRequired, signToken } from '../middleware/auth.js';

const router = Router();

router.post('/register', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }
  if (username.length < 2 || username.length > 20) {
    return res.status(400).json({ error: '用户名需要 2-20 个字符' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码至少需要 6 个字符' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(409).json({ error: '用户名已存在' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (username, password, role, credits) VALUES (?, ?, ?, ?)'
  ).run(username, hash, 'user', 1000);

  const user = { id: result.lastInsertRowid, username, role: 'user', credits: 1000 };
  const token = signToken(user);

  res.status(201).json({ token, user });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;

  const user = db.prepare(
    'SELECT id, username, password, role, credits FROM users WHERE username = ?'
  ).get(username);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const tokenPayload = { id: user.id, username: user.username, role: user.role, credits: user.credits };
  const token = signToken(tokenPayload);

  res.json({ token, user: tokenPayload });
});

router.get('/me', authRequired, (req, res) => {
  const user = db.prepare(
    'SELECT id, username, role, credits FROM users WHERE id = ?'
  ).get(req.user.id);

  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  res.json({ user });
});

export default router;
