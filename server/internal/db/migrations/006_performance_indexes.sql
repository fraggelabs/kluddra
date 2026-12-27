-- Performance indexes for background trash/session cleanup and active session listing.

CREATE INDEX IF NOT EXISTS idx_notes_trash_cleanup
    ON notes(purged_at, trashed_at)
    WHERE trashed_at IS NOT NULL AND purged_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_expires
    ON sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_sessions_user_active
    ON sessions(user_id, revoked_at, last_used_at DESC);
