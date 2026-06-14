import { Router } from 'express';
import db from '../db.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();

// All routes require auth
router.use(authRequired);

// List user's conversations
router.get('/', (req, res) => {
  const conversations = db.prepare(
    'SELECT id, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC'
  ).all(req.user.id);

  res.json({ conversations });
});

// Create new conversation
router.post('/', (req, res) => {
  const title = req.body.title || '新对话';

  const result = db.prepare(
    'INSERT INTO conversations (user_id, title) VALUES (?, ?)'
  ).run(req.user.id, title);

  const conversation = db.prepare(
    'SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?'
  ).get(result.lastInsertRowid);

  res.status(201).json({ conversation });
});

// Delete conversation
router.delete('/:id', (req, res) => {
  const conv = db.prepare(
    'SELECT id FROM conversations WHERE id = ? AND user_id = ?'
  ).get(req.params.id, req.user.id);

  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }

  db.prepare('DELETE FROM conversations WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Rename conversation
router.patch('/:id', (req, res) => {
  const { title } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: '标题不能为空' });
  }

  const conv = db.prepare(
    'SELECT id FROM conversations WHERE id = ? AND user_id = ?'
  ).get(req.params.id, req.user.id);

  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }

  db.prepare(
    'UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).run(title.trim(), req.params.id);

  const updated = db.prepare(
    'SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?'
  ).get(req.params.id);

  res.json({ conversation: updated });
});

// Get messages of a conversation
router.get('/:id/messages', (req, res) => {
  const conv = db.prepare(
    'SELECT id FROM conversations WHERE id = ? AND user_id = ?'
  ).get(req.params.id, req.user.id);

  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }

  const messages = db.prepare(
    'SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC'
  ).all(req.params.id);

  res.json({ messages });
});

export default router;
