package app.kluddra.android.data.local

import androidx.compose.runtime.Immutable
import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Immutable
data class NoteListItem(
    val id: String,
    val title: String,
    @ColumnInfo(name = "body_preview")
    val bodyPreview: String,
    @ColumnInfo(name = "has_more_body")
    val hasMoreBody: Boolean,
    val color: String,
    @ColumnInfo(name = "is_pinned")
    val isPinned: Boolean,
    @ColumnInfo(name = "is_read_only")
    val isReadOnly: Boolean,
    val version: Long,
    @ColumnInfo(name = "conflict_of_note_id")
    val conflictOfNoteId: String?,
    @ColumnInfo(name = "created_at")
    val createdAt: Long,
    @ColumnInfo(name = "updated_at")
    val updatedAt: Long,
    @ColumnInfo(name = "trashed_at")
    val trashedAt: Long?
)

data class NoteColorSlot(
    val id: String,
    val color: String,
    @ColumnInfo(name = "is_pinned")
    val isPinned: Boolean
)

@Dao
interface NoteDao {
    @Query(
        """
        SELECT id, title, SUBSTR(body, 1, 1024) AS body_preview,
               (LENGTH(body) > 1024) AS has_more_body,
               color, is_pinned, is_read_only, version,
               conflict_of_note_id, created_at, updated_at, trashed_at
        FROM notes
        WHERE trashed_at IS NULL AND purged_at IS NULL
        ORDER BY is_pinned DESC, updated_at DESC
        """
    )
    fun observeActiveNotes(): Flow<List<NoteListItem>>

    @Query(
        """
        SELECT notes.id, notes.title, SUBSTR(notes.body, 1, 1024) AS body_preview,
               (LENGTH(notes.body) > 1024) AS has_more_body,
               notes.color, notes.is_pinned, notes.is_read_only, notes.version,
               notes.conflict_of_note_id, notes.created_at, notes.updated_at, notes.trashed_at
        FROM notes
        JOIN notes_fts ON notes.rowid = notes_fts.rowid
        WHERE notes.trashed_at IS NULL
          AND notes.purged_at IS NULL
          AND notes_fts MATCH :ftsQuery
        ORDER BY notes.is_pinned DESC, notes.updated_at DESC
        """
    )
    fun searchActiveNotesFts(ftsQuery: String): Flow<List<NoteListItem>>

    @Query(
        """
        SELECT id, title, SUBSTR(body, 1, 1024) AS body_preview,
               (LENGTH(body) > 1024) AS has_more_body,
               color, is_pinned, is_read_only, version,
               conflict_of_note_id, created_at, updated_at, trashed_at
        FROM notes
        WHERE trashed_at IS NULL AND purged_at IS NULL
          AND (title LIKE '%' || :query || '%' OR body LIKE '%' || :query || '%')
        ORDER BY is_pinned DESC, updated_at DESC
        """
    )
    fun searchActiveNotesLike(query: String): Flow<List<NoteListItem>>

    @Query(
        """
        SELECT id, title, SUBSTR(body, 1, 1024) AS body_preview,
               (LENGTH(body) > 1024) AS has_more_body,
               color, is_pinned, is_read_only, version,
               conflict_of_note_id, created_at, updated_at, trashed_at
        FROM notes
        WHERE purged_at IS NULL AND trashed_at IS NOT NULL
        ORDER BY trashed_at DESC
        """
    )
    fun observeTrashedNotes(): Flow<List<NoteListItem>>

    @Query("SELECT COUNT(*) FROM notes WHERE purged_at IS NULL AND trashed_at IS NOT NULL")
    fun observeTrashedCount(): Flow<Int>

    @Query("SELECT * FROM notes WHERE id = :id LIMIT 1")
    fun observeNoteById(id: String): Flow<NoteEntity?>

    @Query("SELECT * FROM notes WHERE id = :id LIMIT 1")
    suspend fun getNoteById(id: String): NoteEntity?

    @Query("SELECT * FROM notes WHERE purged_at IS NULL ORDER BY is_pinned DESC, updated_at DESC")
    suspend fun getAllNonPurgedNotes(): List<NoteEntity>

    @Query(
        """
        SELECT id, color, is_pinned FROM notes
        WHERE trashed_at IS NULL AND purged_at IS NULL
        ORDER BY is_pinned ASC, updated_at DESC
        LIMIT :limit
        """
    )
    suspend fun getRecentActiveColorSlots(limit: Int = 8): List<NoteColorSlot>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(note: NoteEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(notes: List<NoteEntity>)

    @Query("UPDATE notes SET version = :version, server_seq = :serverSeq WHERE id = :id")
    suspend fun updateSyncMetadataOnly(id: String, version: Long, serverSeq: Long)

    @Query(
        """
        UPDATE notes
        SET title = '', body = '', is_pinned = 0,
            trashed_at = COALESCE(trashed_at, :now),
            purged_at = :now, is_dirty = 1
        WHERE id = :id
        """
    )
    suspend fun purgeInPlace(id: String, now: Long)

    @Query("DELETE FROM notes WHERE id = :id")
    suspend fun hardDeleteById(id: String)

    @Query("DELETE FROM notes")
    suspend fun clearAll()
}

@Dao
interface ShoppingDao {
    @Query(
        """
        SELECT * FROM shopping_items
        WHERE deleted_at IS NULL
        ORDER BY is_checked ASC, sort_order ASC, id ASC
        """
    )
    fun observeActiveItems(): Flow<List<ShoppingItemEntity>>

    @Query(
        """
        SELECT * FROM shopping_items
        WHERE deleted_at IS NULL
        ORDER BY is_checked ASC, sort_order ASC, id ASC
        """
    )
    suspend fun getActiveItemsOnce(): List<ShoppingItemEntity>

    @Query("SELECT * FROM shopping_items WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): ShoppingItemEntity?

    @Query(
        """
        SELECT sort_order FROM shopping_items
        WHERE deleted_at IS NULL AND is_checked = 0
        ORDER BY sort_order ASC
        LIMIT 1
        """
    )
    suspend fun getFirstActiveSortOrder(): String?

    @Query(
        """
        SELECT sort_order FROM shopping_items
        WHERE deleted_at IS NULL AND is_checked = 0
        ORDER BY sort_order DESC
        LIMIT 1
        """
    )
    suspend fun getLastActiveSortOrder(): String?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: ShoppingItemEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<ShoppingItemEntity>)

    @Query("UPDATE shopping_items SET version = :version, server_seq = :serverSeq WHERE id = :id")
    suspend fun updateSyncMetadataOnly(id: String, version: Long, serverSeq: Long)

    @Query("DELETE FROM shopping_items")
    suspend fun clearAll()
}

@Dao
interface SyncDao {
    @Query("SELECT * FROM pending_mutations ORDER BY created_at ASC LIMIT :limit")
    suspend fun getPendingMutations(limit: Int = 100): List<PendingMutationEntity>

    @Query("SELECT COUNT(*) FROM pending_mutations")
    fun observePendingCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun enqueue(mutation: PendingMutationEntity)

    @Query("DELETE FROM pending_mutations WHERE mutation_id IN (:ids)")
    suspend fun deleteMutations(ids: List<String>)

    @Query("DELETE FROM pending_mutations WHERE entity_type = :entityType AND entity_id = :entityId AND op = :op")
    suspend fun deleteSuperseded(entityType: String, entityId: String, op: String)

    @Query("DELETE FROM pending_mutations WHERE entity_type = :entityType AND entity_id = :entityId")
    suspend fun deletePendingForEntity(entityType: String, entityId: String)

    @Query("SELECT COUNT(*) FROM pending_mutations WHERE entity_type = :entityType AND entity_id = :entityId")
    suspend fun countPendingForEntity(entityType: String, entityId: String): Int

    @Query("UPDATE pending_mutations SET base_version = :newVersion WHERE entity_type = :entityType AND entity_id = :entityId AND base_version < :newVersion")
    suspend fun advanceBaseVersion(entityType: String, entityId: String, newVersion: Long)

    @Query("SELECT DISTINCT entity_id FROM pending_mutations WHERE entity_type = :entityType")
    suspend fun getPendingEntityIds(entityType: String): List<String>

    @Query("UPDATE pending_mutations SET retry_count = retry_count + 1 WHERE mutation_id IN (:ids)")
    suspend fun incrementRetryCount(ids: List<String>)

    @Query("DELETE FROM pending_mutations")
    suspend fun clearOutbox()

    @Query("SELECT * FROM sync_metadata WHERE id = 1 LIMIT 1")
    suspend fun getMetadata(): SyncMetadataEntity?

    @Query("SELECT * FROM sync_metadata WHERE id = 1 LIMIT 1")
    fun observeMetadata(): Flow<SyncMetadataEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveMetadata(metadata: SyncMetadataEntity)

    @Query("DELETE FROM sync_metadata")
    suspend fun clearMetadata()
}
