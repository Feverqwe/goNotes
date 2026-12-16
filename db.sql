-- Основная таблица сообщений
CREATE TABLE IF NOT EXISTS messages (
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

-- Таблица вложений (привязана к сообщению)
CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    thumbnail_path TEXT DEFAULT '',
    file_type TEXT, -- image, video, pdf и т.д.
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- Таблицы тегов (остаются без изменений)
CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS message_tags (
    message_id INTEGER,
    tag_id INTEGER,
    PRIMARY KEY (message_id, tag_id),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);

-- Ускорение загрузки вложений
CREATE INDEX IF NOT EXISTS idx_attachments_message_id ON attachments(message_id);

-- Ускорение фильтрации по тегам
CREATE INDEX IF NOT EXISTS idx_message_tags_tag_id ON message_tags(tag_id);

-- Оптимизация сортировки по дате
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at DESC);

-- И индекс для быстрой фильтрации
CREATE INDEX IF NOT EXISTS idx_messages_is_archived ON messages(is_archived);

-- Ускорение выборки корзины
CREATE INDEX IF NOT EXISTS idx_messages_is_deleted ON messages(is_deleted);

-- Индекс для быстрой выборки по порядку
CREATE INDEX IF NOT EXISTS idx_messages_sort_order ON messages(sort_order DESC, id DESC);

-- Создаем индекс для мгновенного поиска
CREATE INDEX IF NOT EXISTS idx_messages_content_lower_fast ON messages(content_lower);

-- Ускорение сортировки тегов в меню
CREATE INDEX IF NOT EXISTS idx_tags_sort_order ON tags(sort_order DESC);

-- Версия меняется вместе с заметкой и её тегами.
CREATE TRIGGER IF NOT EXISTS notes_sync_version_insert AFTER INSERT ON messages
WHEN NEW.sync_version = ''
BEGIN
    UPDATE messages SET sync_version = lower(hex(randomblob(16))) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS notes_sync_version_update AFTER UPDATE ON messages
WHEN NEW.sync_version = OLD.sync_version
BEGIN
    UPDATE messages SET sync_version = lower(hex(randomblob(16))) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS notes_sync_version_tag_insert AFTER INSERT ON message_tags
BEGIN
    UPDATE messages SET sync_version = lower(hex(randomblob(16))) WHERE id = NEW.message_id;
END;

CREATE TRIGGER IF NOT EXISTS notes_sync_version_tag_delete AFTER DELETE ON message_tags
BEGIN
    UPDATE messages SET sync_version = lower(hex(randomblob(16))) WHERE id = OLD.message_id;
END;
