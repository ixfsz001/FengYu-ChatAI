import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data.db');

// ── Persistence helpers ──

function saveDb(sqliteDb) {
  const data = sqliteDb.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
}

// ── Parameter handling ──
// Converts better-sqlite3 style params (? positional or :name named) to sql.js positional

function parseParams(sql) {
  const params = [];
  let i = 0;
  const len = sql.length;
  let inSingle = false, inDouble = false;

  while (i < len) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) { inSingle = !inSingle; i++; continue; }
    if (ch === '"' && !inSingle) { inDouble = !inDouble; i++; continue; }
    if (inSingle || inDouble) { i++; continue; }

    if (ch === '?') {
      params.push({ type: 'positional' });
      i++;
    } else if ((ch === ':' || ch === '@' || ch === '$') && i + 1 < len) {
      const start = i + 1;
      let end = start;
      while (end < len && /[\w]/.test(sql[end])) end++;
      if (end > start) {
        params.push({ type: 'named', name: sql.slice(start, end) });
        i = end;
      } else {
        i++;
      }
    } else {
      i++;
    }
  }
  return params;
}

function resolveArgs(sql, args) {
  if (args.length === 0) return [];
  const parsed = parseParams(sql);

  if (parsed.length === 0) return [];

  // Object form for named params
  if (args.length === 1 && typeof args[0] === 'object' && args[0] !== null && !Array.isArray(args[0])) {
    const obj = args[0];
    return parsed.map(p => p.type === 'named' ? obj[p.name] : undefined);
  }

  // Positional args
  return args;
}

// ── Compatibility wrapper ──

class PreparedStmt {
  constructor(sqliteDb, sql) {
    this._db = sqliteDb;
    this._sql = sql;
  }

  _bind(args) {
    const stmt = this._db.prepare(this._sql);
    const resolved = resolveArgs(this._sql, args);
    if (resolved.length > 0) {
      stmt.bind(resolved);
    }
    return stmt;
  }

  get(...args) {
    const stmt = this._bind(args);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return row;
    }
    stmt.free();
    return undefined;
  }

  all(...args) {
    const stmt = this._bind(args);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  run(...args) {
    const stmt = this._bind(args);
    stmt.step();
    stmt.free();
    // Read BEFORE saveDb — export() resets these counters
    const changes = this._db.getRowsModified();
    const lastInsertRowid = this._db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] ?? 0;
    saveDb(this._db);
    return { changes, lastInsertRowid };
  }
}

class WrappedDatabase {
  constructor(sqliteDb) {
    this._db = sqliteDb;
  }

  prepare(sql) {
    return new PreparedStmt(this._db, sql);
  }

  exec(sql) {
    this._db.exec(sql);
    saveDb(this._db);
  }

  pragma(str) {
    // sql.js supports PRAGMA via exec
    this._db.exec(`PRAGMA ${str}`);
  }
}

// ── Initialization ──

const SQL = await initSqlJs();

let sqliteDb;
if (fs.existsSync(dbPath)) {
  const fileBuffer = fs.readFileSync(dbPath);
  sqliteDb = new SQL.Database(fileBuffer);
} else {
  sqliteDb = new SQL.Database();
}

const db = new WrappedDatabase(sqliteDb);

// Apply pragmas
db.pragma('foreign_keys = ON');

// ── Schema ──

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'user' CHECK(role IN ('user', 'admin')),
    credits INTEGER NOT NULL DEFAULT 1000,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT UNIQUE NOT NULL,
    key TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS model_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT UNIQUE NOT NULL,
    credits_per_1k INTEGER NOT NULL DEFAULT 10
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT DEFAULT '新对话',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS credit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    reason TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Migration: add enabled column if upgrading from old schema
try {
  db.exec('ALTER TABLE api_keys ADD COLUMN enabled INTEGER NOT NULL DEFAULT 0');
} catch {
  // column already exists
}

// Migration: rename qwen → Qwen for consistency
try {
  db.prepare("UPDATE api_keys SET provider = 'Qwen' WHERE provider = 'qwen'").run();
} catch {
  // ignore
}

// Migration: add credits column to existing users table
try {
  db.exec('ALTER TABLE users ADD COLUMN credits INTEGER NOT NULL DEFAULT 1000');
} catch {
  // column already exists
}

// Migration: add reason column to credit_logs if upgrading from old schema
try {
  db.exec("ALTER TABLE credit_logs ADD COLUMN reason TEXT DEFAULT ''");
} catch {
  // column already exists
}

export default db;
