import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getSqliteDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('bibliolingo.db');
      await runMigrations(db);
      return db;
    })();
  }
  return dbPromise;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY NOT NULL,
      remote_user_id TEXT NULL,
      display_name TEXT NULL,
      avatar_type TEXT NOT NULL DEFAULT 'initials',
      avatar_value TEXT NULL,
      current_streak INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      streak_freezes INTEGER NOT NULL DEFAULT 1,
      days_toward_next_freeze INTEGER NOT NULL DEFAULT 0,
      total_xp INTEGER NOT NULL DEFAULT 0,
      last_completed_local_date TEXT NULL,
      streak_anchor_local_date TEXT NULL,
      last_completed_at_utc TEXT NULL,
      updated_at TEXT NOT NULL,
      synced_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_completions (
      id TEXT PRIMARY KEY NOT NULL,
      trail_id TEXT NOT NULL,
      trail_category TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      completed_local_date TEXT NOT NULL,
      completed_at_utc TEXT NOT NULL,
      first_try_correct_count INTEGER NOT NULL,
      xp_earned INTEGER NOT NULL,
      is_first_completion INTEGER NOT NULL,
      synced_at TEXT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_completions_lesson
      ON lesson_completions (trail_id, lesson_id);

    CREATE TABLE IF NOT EXISTS streak_events (
      id TEXT PRIMARY KEY NOT NULL,
      event_date TEXT NOT NULL,
      event_type TEXT NOT NULL,
      source_trail_category TEXT NULL,
      created_at_utc TEXT NOT NULL,
      synced_at TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reading_bookmarks (
      lesson_id TEXT PRIMARY KEY NOT NULL,
      scroll_y REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cached_trails (
      id TEXT PRIMARY KEY NOT NULL,
      version INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      fetched_at_utc TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_storage (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  // Migrações incrementais para instalações existentes
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(user_profile)');
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('display_name')) {
    await db.execAsync('ALTER TABLE user_profile ADD COLUMN display_name TEXT NULL');
  }
  if (!colNames.has('avatar_type')) {
    await db.execAsync(
      "ALTER TABLE user_profile ADD COLUMN avatar_type TEXT NOT NULL DEFAULT 'initials'"
    );
  }
  if (!colNames.has('avatar_value')) {
    await db.execAsync('ALTER TABLE user_profile ADD COLUMN avatar_value TEXT NULL');
  }
}
