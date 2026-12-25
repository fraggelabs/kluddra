-- Track content-only version and last editing device so metadata-only changes
-- (color, pin, lock) and same-device sequential edits never produce false conflict copies.

ALTER TABLE notes ADD COLUMN content_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE notes ADD COLUMN last_edited_device TEXT NOT NULL DEFAULT '';

UPDATE notes SET content_version = version WHERE content_version = 1 AND version > 1;
