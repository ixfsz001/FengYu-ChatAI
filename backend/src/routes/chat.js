import { Router } from 'express';
import db from '../db.js';
import { authRequired } from '../middleware/auth.js';
import { callAIStream, getEnabledModels } from '../services/ai.js';

const router = Router();
router.use(authRequired);

// Get available models
router.get('/models', (req, res) => {
  res.json({ models: getEnabledModels() });
});

// Streaming chat endpoint
router.post('/:conversationId/stream', async (req, res) => {
  const { content, model } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: '消息不能为空' });
  }

  // Check credits
  const user = db.prepare('SELECT credits FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: '用户不存在' });
  }
  if (user.credits <= 0) {
    return res.status(402).json({ error: '积分不足，无法发送消息。请联系管理员充值。' });
  }

  const conv = db.prepare(
    'SELECT id, title FROM conversations WHERE id = ? AND user_id = ?'
  ).get(req.params.conversationId, req.user.id);

  if (!conv) {
    return res.status(404).json({ error: '对话不存在' });
  }

  const userContent = content.trim();

  // Save user message
  db.prepare(
    'INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)'
  ).run(conv.id, 'user', userContent);

  if (conv.title === '新对话') {
    db.prepare('UPDATE conversations SET title = ? WHERE id = ?')
      .run(userContent.slice(0, 30), conv.id);
  }

  db.prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(conv.id);

  const history = db.prepare(
    'SELECT role, content FROM messages WHERE conversation_id = ? AND id < (SELECT MAX(id) FROM messages WHERE conversation_id = ?) ORDER BY id ASC'
  ).all(conv.id, conv.id);

  // Get model rate
  let creditsPer1k = 10; // default
  if (model) {
    const rateRow = db.prepare(
      'SELECT credits_per_1k FROM model_rates WHERE provider = ?'
    ).get(model);
    if (rateRow) creditsPer1k = rateRow.credits_per_1k;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let fullContent = '';
  let hasError = false;

  try {
    for await (const chunk of callAIStream(userContent, history, model)) {
      if (chunk.error) {
        hasError = true;
        res.write(`data: ${JSON.stringify({ error: chunk.error })}\n\n`);
        fullContent = `[错误] ${chunk.error}`;
        break;
      }
      if (chunk.token) {
        fullContent += chunk.token;
        res.write(`data: ${JSON.stringify({ token: chunk.token })}\n\n`);
      }
    }
  } catch (err) {
    hasError = true;
    const errMsg = err.message || 'AI 服务异常';
    if (!fullContent) {
      fullContent = `[错误] ${errMsg}`;
    }
    res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
  }

  // Save AI message
  const result = db.prepare(
    'INSERT INTO messages (conversation_id, role, content) VALUES (?, ?, ?)'
  ).run(conv.id, 'assistant', fullContent);

  // Calculate and deduct credits (skip if unlimited or AI returned an error)
  const isUnlimited = user.credits >= 999999;
  let actualDeduction = 0;
  if (!isUnlimited && !hasError) {
    const totalChars = userContent.length + fullContent.length;
    const deduction = Math.max(1, Math.round((totalChars / 1000) * creditsPer1k));
    actualDeduction = Math.min(deduction, 999999);
    db.prepare('UPDATE users SET credits = MAX(0, credits - ?) WHERE id = ?')
      .run(actualDeduction, req.user.id);

    // Log the deduction
    db.prepare('INSERT INTO credit_logs (user_id, amount, reason) VALUES (?, ?, ?)')
      .run(req.user.id, -actualDeduction, `对话消耗 (${model || 'auto'})`);
  }

  const updatedUser = db.prepare('SELECT credits FROM users WHERE id = ?').get(req.user.id);

  // Get today's consumption
  const todayConsumed = db.prepare(`
    SELECT COALESCE(SUM(ABS(amount)), 0) as total
    FROM credit_logs
    WHERE user_id = ? AND amount < 0 AND reason != '管理员调整' AND date(created_at) = date('now')
  `).get(req.user.id);

  res.write(`data: ${JSON.stringify({
    done: true,
    messageId: result.lastInsertRowid,
    credits: updatedUser.credits,
    deducted: actualDeduction,
    todayConsumed: todayConsumed.total,
  })}\n\n`);
  res.end();
});

// Get user credit stats
router.get('/credits-stats', (req, res) => {
  const user = db.prepare('SELECT credits FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });

  const todayConsumed = db.prepare(`
    SELECT COALESCE(SUM(ABS(amount)), 0) as total
    FROM credit_logs
    WHERE user_id = ? AND amount < 0 AND reason != '管理员调整' AND date(created_at) = date('now')
  `).get(req.user.id);

  res.json({
    credits: user.credits,
    todayConsumed: todayConsumed.total,
  });
});

export default router;
