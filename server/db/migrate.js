const fs = require('fs');
const path = require('path');
const { getDb } = require('./connection');

function runMigrations() {
  const db = getDb();
  const migrationsDir = path.resolve(__dirname, '../migrations');

  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedStmt = db.prepare('SELECT 1 FROM _migrations WHERE filename = ?');
  const insertStmt = db.prepare('INSERT INTO _migrations (filename) VALUES (?)');

  for (const file of files) {
    const alreadyApplied = appliedStmt.get(file);
    if (alreadyApplied) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const applyMigration = db.transaction(() => {
      db.exec(sql);
      insertStmt.run(file);
    });

    applyMigration();
    console.log(`[migrations] Applied ${file}`);
  }
}

module.exports = { runMigrations };
