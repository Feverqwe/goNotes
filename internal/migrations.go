package internal

import (
	"database/sql"
	"fmt"
	"log"
	"strings"
)

func MigrateDB(db *sql.DB, schemaSQL string) error {
	var existing bool
	if err := db.QueryRow(`
		SELECT EXISTS (
			SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name IN ('messages', 'tags')
		)`).Scan(&existing); err != nil {
		return fmt.Errorf("inspect database schema: %w", err)
	}

	// The base schema creates indexes that require the current note columns.
	if existing {
		if err := migrateLegacyDB(db); err != nil {
			return err
		}
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(schemaSQL); err != nil {
		return fmt.Errorf("base schema: %w", err)
	}
	return tx.Commit()
}

func migrateLegacyDB(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	migrations := []string{
		"ALTER TABLE messages ADD COLUMN is_archived INTEGER DEFAULT 0;",
		"ALTER TABLE messages ADD COLUMN sort_order INTEGER DEFAULT 0; UPDATE messages SET sort_order = id WHERE sort_order = 0;",
		"ALTER TABLE messages ADD COLUMN content_lower TEXT; UPDATE messages SET content_lower = LOWER(content) WHERE content_lower IS NULL; DROP INDEX IF EXISTS idx_messages_content_lower;",
		"ALTER TABLE tags ADD COLUMN sort_order INTEGER DEFAULT 0; UPDATE tags SET sort_order = id WHERE sort_order = 0;",
		"ALTER TABLE messages ADD COLUMN color TEXT DEFAULT '';",
		"ALTER TABLE messages ADD COLUMN used_at DATETIME DEFAULT 0;",
		"ALTER TABLE messages ADD COLUMN is_deleted INTEGER DEFAULT 0; CREATE INDEX IF NOT EXISTS idx_messages_is_deleted ON messages(is_deleted);",
		"ALTER TABLE messages ADD COLUMN sync_version TEXT NOT NULL DEFAULT ''; UPDATE messages SET sync_version = lower(hex(randomblob(16)));",
	}
	for _, migration := range migrations {
		if _, err := tx.Exec(migration); err != nil {
			if strings.Contains(err.Error(), "duplicate column") || strings.Contains(err.Error(), "no such table:") {
				continue
			}
			return fmt.Errorf("migrate existing columns: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}

	var dfltValue sql.NullString
	err = db.QueryRow("SELECT dflt_value FROM pragma_table_info('messages') WHERE name = 'used_at'").Scan(&dfltValue)

	if err == nil && dfltValue.Valid && (dfltValue.String == "0" || dfltValue.String == "'0'") {
		log.Println("Detected old default '0' for used_at. Recreating messages table...")

		migrationSQL := `
	PRAGMA foreign_keys=OFF;
	BEGIN TRANSACTION;

	CREATE TABLE messages_new (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		content TEXT,
		content_lower TEXT,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		used_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		is_archived INTEGER DEFAULT 0,
		is_deleted INTEGER DEFAULT 0,
		color TEXT DEFAULT '',
		sort_order INTEGER DEFAULT 0,
		sync_version TEXT NOT NULL DEFAULT ''
	);

	-- Переносим данные, исправляя 0 на текущее время
	INSERT INTO messages_new (id, content, content_lower, updated_at, created_at, used_at, is_archived, is_deleted, color, sort_order, sync_version)
	SELECT id, content, content_lower, updated_at, created_at, 
	       (CASE WHEN used_at = 0 OR used_at = '0' THEN CURRENT_TIMESTAMP ELSE used_at END), 
	       is_archived, is_deleted, color, sort_order, sync_version
	FROM messages;

	DROP TABLE messages;
	ALTER TABLE messages_new RENAME TO messages;

	-- Восстанавливаем индексы, так как они удалились вместе с таблицей
	CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at DESC);
	CREATE INDEX IF NOT EXISTS idx_messages_is_archived ON messages(is_archived);
	CREATE INDEX IF NOT EXISTS idx_messages_is_deleted ON messages(is_deleted);
	CREATE INDEX IF NOT EXISTS idx_messages_sort_order ON messages(sort_order DESC, id DESC);
	CREATE INDEX IF NOT EXISTS idx_messages_content_lower_fast ON messages(content_lower);

	COMMIT;
	PRAGMA foreign_keys=ON;`
		if _, err := db.Exec(migrationSQL); err != nil {
			return fmt.Errorf("recreate messages: %w", err)
		}
		log.Println("Messages table successfully recreated with CURRENT_TIMESTAMP default.")
	}

	var expandedColumnCount int
	if err := db.QueryRow("SELECT COUNT(*) FROM pragma_table_info('messages') WHERE name = 'is_expanded'").Scan(&expandedColumnCount); err != nil {
		log.Printf("Failed to inspect is_expanded column: %v", err)
	} else if expandedColumnCount > 0 {
		if _, err := db.Exec("ALTER TABLE messages DROP COLUMN is_expanded"); err != nil {
			log.Printf("Failed to remove obsolete is_expanded column: %v", err)
		} else {
			log.Println("Obsolete is_expanded column removed.")
		}
	}
	return nil
}
