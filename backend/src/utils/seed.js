import bcrypt from 'bcryptjs';
import db from '../db.js';

export function seed() {
  const adminExists = db.prepare(
    'SELECT id FROM users WHERE username = ?'
  ).get('admin');

  if (!adminExists) {
    const hash = bcrypt.hashSync('123456', 10);
    db.prepare(
      'INSERT INTO users (username, password, role, credits) VALUES (?, ?, ?, ?)'
    ).run('admin', hash, 'admin', 999999);
    console.log('[seed] Admin account created: admin');
  }

  // Ensure admin always has plenty of credits
  db.prepare(
    'UPDATE users SET credits = 999999 WHERE username = ? AND credits < 999999'
  ).run('admin');

  const providers = ['mimo', 'deepseek', 'Qwen'];
  const insertKey = db.prepare(
    'INSERT OR IGNORE INTO api_keys (provider, key) VALUES (?, ?)'
  );
  for (const p of providers) {
    insertKey.run(p, '');
  }

  const insertRate = db.prepare(
    'INSERT OR IGNORE INTO model_rates (provider, credits_per_1k) VALUES (?, ?)'
  );
  for (const p of providers) {
    insertRate.run(p, 10);
  }
}
