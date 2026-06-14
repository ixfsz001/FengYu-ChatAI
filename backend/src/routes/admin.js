import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { authRequired, adminRequired } from '../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

// ── User management ──

router.get('/users', (req, res) => {
  const users = db.prepare(
    'SELECT id, username, role, credits, created_at FROM users ORDER BY id ASC'
  ).all();

  const convCounts = db.prepare(
    'SELECT user_id, COUNT(*) as count FROM conversations GROUP BY user_id'
  ).all();

  const countMap = {};
  for (const c of convCounts) {
    countMap[c.user_id] = c.count;
  }

  const result = users.map((u) => ({
    ...u,
    conversationCount: countMap[u.id] || 0,
  }));

  res.json({ users: result });
});

router.delete('/users/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: '不能删除自己的管理员账号' });
  }

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.patch('/users/:id', (req, res) => {
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const { username, password, role } = req.body;
  const updates = [];
  const params = [];

  if (username) {
    const dup = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?')
      .get(username, req.params.id);
    if (dup) {
      return res.status(409).json({ error: '用户名已存在' });
    }
    updates.push('username = ?');
    params.push(username);
  }

  if (password && password.length >= 6) {
    updates.push('password = ?');
    params.push(bcrypt.hashSync(password, 10));
  }

  if (role && ['user', 'admin'].includes(role)) {
    updates.push('role = ?');
    params.push(role);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: '没有要更新的字段' });
  }

  params.push(req.params.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  const updated = db.prepare(
    'SELECT id, username, role, credits, created_at FROM users WHERE id = ?'
  ).get(req.params.id);

  res.json({ user: updated });
});

// User credit adjustment
router.patch('/users/:id/credits', (req, res) => {
  const { amount } = req.body;
  if (amount === undefined || amount === null) {
    return res.status(400).json({ error: '请输入调整金额' });
  }

  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount === 0) {
    return res.status(400).json({ error: '调整金额无效' });
  }

  const user = db.prepare('SELECT id, username, credits FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }

  const newCredits = Math.max(0, user.credits + numAmount);
  db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(newCredits, req.params.id);

  // Log the adjustment
  db.prepare('INSERT INTO credit_logs (user_id, amount, reason) VALUES (?, ?, ?)')
    .run(req.params.id, numAmount, '管理员调整');

  const updated = db.prepare(
    'SELECT id, username, role, credits, created_at FROM users WHERE id = ?'
  ).get(req.params.id);

  res.json({ user: updated });
});

// ── API Key management ──

router.get('/api-keys', (req, res) => {
  const keys = db.prepare(
    'SELECT id, provider, key, enabled, updated_at FROM api_keys ORDER BY id ASC'
  ).all();

  const result = keys.map((k) => ({
    ...k,
    key: k.key || '',
    masked: k.key ? maskKey(k.key) : '',
    hasKey: !!k.key,
    enabled: !!k.enabled,
  }));

  res.json({ apiKeys: result });
});

router.put('/api-keys/:provider', (req, res) => {
  const { key } = req.body;
  const { provider } = req.params;

  if (!['mimo', 'deepseek', 'Qwen'].includes(provider)) {
    return res.status(400).json({ error: '无效的服务商' });
  }
  if (key === undefined) {
    return res.status(400).json({ error: 'API Key 不能为空' });
  }

  if (!key || !key.trim()) {
    db.prepare(
      'UPDATE api_keys SET key = ?, enabled = 0, updated_at = CURRENT_TIMESTAMP WHERE provider = ?'
    ).run('', provider);
  } else {
    db.prepare(
      'UPDATE api_keys SET key = ?, updated_at = CURRENT_TIMESTAMP WHERE provider = ?'
    ).run(key.trim(), provider);
  }

  const updated = db.prepare(
    'SELECT id, provider, key, enabled, updated_at FROM api_keys WHERE provider = ?'
  ).get(provider);

  res.json({
    apiKey: {
      ...updated,
      masked: updated.key ? maskKey(updated.key) : '',
      hasKey: !!updated.key,
      enabled: !!updated.enabled,
    },
  });
});

router.patch('/api-keys/:provider', (req, res) => {
  const { enabled } = req.body;
  const { provider } = req.params;

  if (!['mimo', 'deepseek', 'Qwen'].includes(provider)) {
    return res.status(400).json({ error: '无效的服务商' });
  }
  if (enabled === undefined) {
    return res.status(400).json({ error: '缺少 enabled 参数' });
  }

  db.prepare(
    'UPDATE api_keys SET enabled = ?, updated_at = CURRENT_TIMESTAMP WHERE provider = ?'
  ).run(enabled ? 1 : 0, provider);

  const updated = db.prepare(
    'SELECT id, provider, key, enabled, updated_at FROM api_keys WHERE provider = ?'
  ).get(provider);

  res.json({
    apiKey: {
      ...updated,
      masked: updated.key ? maskKey(updated.key) : '',
      hasKey: !!updated.key,
      enabled: !!updated.enabled,
    },
  });
});

// ── Model rates ──

router.get('/model-rates', (req, res) => {
  const rates = db.prepare(
    'SELECT id, provider, credits_per_1k FROM model_rates ORDER BY id ASC'
  ).all();
  res.json({ rates });
});

router.put('/model-rates/:provider', (req, res) => {
  const { credits_per_1k } = req.body;
  const { provider } = req.params;

  if (!['mimo', 'deepseek', 'Qwen'].includes(provider)) {
    return res.status(400).json({ error: '无效的服务商' });
  }
  const val = Number(credits_per_1k);
  if (isNaN(val) || val < 1 || val > 999) {
    return res.status(400).json({ error: '费率需在 1-999 之间' });
  }

  db.prepare(
    'UPDATE model_rates SET credits_per_1k = ? WHERE provider = ?'
  ).run(val, provider);

  const updated = db.prepare(
    'SELECT id, provider, credits_per_1k FROM model_rates WHERE provider = ?'
  ).get(provider);

  res.json({ rate: updated });
});

function maskKey(key) {
  if (key.length <= 8) return '****';
  return key.slice(0, 4) + '****' + key.slice(-4);
}

export default router;
