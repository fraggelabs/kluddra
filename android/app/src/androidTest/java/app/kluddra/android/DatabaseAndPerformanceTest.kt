package app.kluddra.android

import android.content.Context
import androidx.lifecycle.ViewModelStore
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.kluddra.android.data.local.KluddraDatabase
import app.kluddra.android.data.local.NoteEntity
import app.kluddra.android.data.prefs.KeystoreCryptoManager
import app.kluddra.android.data.prefs.KluddraPreferences
import app.kluddra.android.data.repo.NoteRepository
import app.kluddra.android.sync.SyncScheduler
import app.kluddra.android.ui.notes.NoteEditorViewModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Verifies the performance & persistence invariants introduced by the Android performance audit:
 * - C1: Lightweight NoteListItem projections cap body transfer at 1024 chars while keeping full body in DB
 * - B3: SQLite EXPLAIN QUERY PLAN uses composite indexes for active & trashed note queries
 * - A4: NoteEditorViewModel.onCleared() persists unsaved edits via applicationScope even after viewModelScope cancels
 */
@RunWith(AndroidJUnit4::class)
class DatabaseAndPerformanceTest {

    private lateinit var context: Context
    private lateinit var db: KluddraDatabase

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, KluddraDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun lightweightProjection_truncatesLargeBodyTo1024AndSetsHasMoreBody() = runBlocking {
        val largeBody = "A".repeat(50_000)
        val shortBody = "Short note"
        val now = System.currentTimeMillis()
        db.noteDao().upsertAll(
            listOf(
                NoteEntity(
                    id = "large-1",
                    title = "Large",
                    body = largeBody,
                    createdAt = now,
                    updatedAt = now
                ),
                NoteEntity(
                    id = "short-1",
                    title = "Short",
                    body = shortBody,
                    createdAt = now - 1000,
                    updatedAt = now - 1000
                )
            )
        )

        val listItems = db.noteDao().observeActiveNotes().first()
        assertEquals(2, listItems.size)
        val largeItem = listItems.first { it.id == "large-1" }
        val shortItem = listItems.first { it.id == "short-1" }

        assertEquals(1024, largeItem.bodyPreview.length)
        assertTrue(largeItem.hasMoreBody)
        assertEquals(shortBody, shortItem.bodyPreview)
        assertFalse(shortItem.hasMoreBody)

        // Full body remains intact when opening in editor
        val fullEntity = db.noteDao().getNoteById("large-1")
        assertNotNull(fullEntity)
        assertEquals(50_000, fullEntity!!.body.length)
    }

    @Test
    fun explainQueryPlan_usesIndexesForActiveAndTrashedNoteQueries() {
        val sqliteDb = db.openHelper.readableDatabase

        fun explain(sql: String): String {
            val sb = StringBuilder()
            sqliteDb.query("EXPLAIN QUERY PLAN $sql").use { cursor ->
                while (cursor.moveToNext()) {
                    sb.appendLine(cursor.getString(cursor.columnCount - 1))
                }
            }
            return sb.toString()
        }

        val activePlan = explain(
            """
            SELECT id, title, SUBSTR(body, 1, 1024) AS body_preview,
                   (LENGTH(body) > 1024) AS has_more_body,
                   color, is_pinned, is_read_only, version,
                   conflict_of_note_id, created_at, updated_at, trashed_at
            FROM notes
            WHERE trashed_at IS NULL AND purged_at IS NULL
            ORDER BY is_pinned DESC, updated_at DESC
            """.trimIndent()
        )
        assertTrue("Expected index usage for active notes, got:\n$activePlan", activePlan.contains("USING INDEX"))

        val trashPlan = explain(
            """
            SELECT id, title, SUBSTR(body, 1, 1024) AS body_preview,
                   (LENGTH(body) > 1024) AS has_more_body,
                   color, is_pinned, is_read_only, version,
                   conflict_of_note_id, created_at, updated_at, trashed_at
            FROM notes
            WHERE purged_at IS NULL AND trashed_at IS NOT NULL
            ORDER BY trashed_at DESC
            """.trimIndent()
        )
        assertTrue("Expected index usage for trashed notes, got:\n$trashPlan", trashPlan.contains("USING INDEX"))
    }

    @Test
    fun editorViewModel_onCleared_flushesUnsavedEditEvenAfterViewModelScopeCancellation() = runBlocking {
        val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        try {
            val prefs = KluddraPreferences(context, KeystoreCryptoManager())
            val repo = NoteRepository(db, SyncScheduler(context), prefs)
            val store = ViewModelStore()
            val provider = androidx.lifecycle.ViewModelProvider(
                store,
                NoteEditorViewModel.factory(repo, appScope)
            )
            val vm = provider[NoteEditorViewModel::class.java]
            vm.openNote(null)
            val noteId = vm.uiState.value.noteId
            vm.onTitleChange("Saved on clear")
            vm.onBlockTextChange(0, "Must survive ViewModel destruction inside 450ms debounce")

            // Immediately destroy ViewModel BEFORE the 450ms autosave debounce fires!
            store.clear()

            // Wait briefly for applicationScope IO write to commit
            var persisted: NoteEntity? = null
            repeat(30) {
                persisted = db.noteDao().getNoteById(noteId)
                if (persisted != null) return@repeat
                delay(50L)
            }

            val saved = persisted
            assertNotNull("Expected unsaved edit to survive onCleared()", saved)
            assertEquals("Saved on clear", saved!!.title)
            assertEquals("Must survive ViewModel destruction inside 450ms debounce", saved.body)
        } finally {
            appScope.cancel()
        }
    }
}
