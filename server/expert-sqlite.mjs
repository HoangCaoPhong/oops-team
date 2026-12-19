// Explicit single-host adapter. Never loaded by Vite, Vercel or the default server.
// Requires a durable local volume shared by all writers, with SQLite file locking.
import { DatabaseSync } from 'node:sqlite';
import { isAbsolute } from 'node:path';

export function sqliteExpertStore(file) {
  if (!isAbsolute(file))
    throw new Error('An absolute database path is required');
  function run(write, task) {
    const db = new DatabaseSync(file, { timeout: 2000 });
    try {
      db.exec(`PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS expert_requests (
          id TEXT PRIMARY KEY, organizer TEXT NOT NULL, enterprise TEXT NOT NULL,
          data TEXT NOT NULL, submission TEXT NOT NULL, UNIQUE(organizer, submission)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS by_organizer ON expert_requests(organizer);
        CREATE INDEX IF NOT EXISTS by_enterprise ON expert_requests(enterprise);`);
      if (write) db.exec('BEGIN IMMEDIATE');
      const result = task(db);
      if (write) db.exec('COMMIT');
      return result;
    } finally {
      // Closing without a successful COMMIT rolls the transaction back.
      db.close();
    }
  }

  function find(db, actor, id) {
    const column = actor.side === 'organizer' ? 'organizer' : 'enterprise';
    const row = db
      .prepare(
        `SELECT data FROM expert_requests WHERE ${column}=? AND id=? AND json_extract(data, '$.assignees.${column}')=?`,
      )
      .get(actor.id, id, actor.subjectId);
    return row && JSON.parse(row.data);
  }

  return {
    list(actor) {
      const column = actor.side === 'organizer' ? 'organizer' : 'enterprise';
      return run(false, (db) =>
        db
          .prepare(
            `SELECT data FROM expert_requests WHERE ${column}=?
            AND json_extract(data, '$.assignees.${column}')=?
            ORDER BY rowid DESC LIMIT 100`,
          )
          .all(actor.id, actor.subjectId)
          .map((row) => JSON.parse(row.data)),
      );
    },
    read(actor, id) {
      return run(false, (db) => find(db, actor, id));
    },
    create(record, submission, checkSession) {
      return run(true, (db) => {
        checkSession();
        const inserted = db
          .prepare(
            'INSERT INTO expert_requests (id, organizer, enterprise, data, submission) VALUES (?, ?, ?, ?, ?) ON CONFLICT(organizer, submission) DO NOTHING',
          )
          .run(
            record.id,
            record.organizer,
            record.enterprise,
            JSON.stringify(record),
            submission,
          );
        if (inserted.changes === 1) return record;
        const existing = db
          .prepare(
            'SELECT data FROM expert_requests WHERE organizer=? AND submission=?',
          )
          .get(record.organizer, submission);
        return JSON.parse(existing.data);
      });
    },
    update(actor, id, transition) {
      return run(true, (db) => {
        const current = find(db, actor, id);
        if (!current) return;
        // Run the version check and transition under the writer lock.
        const next = transition(current);
        db.prepare('UPDATE expert_requests SET data=? WHERE id=?').run(
          JSON.stringify(next),
          id,
        );
        return next;
      });
    },
  };
}
