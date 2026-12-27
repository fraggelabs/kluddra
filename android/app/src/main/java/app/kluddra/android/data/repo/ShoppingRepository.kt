package app.kluddra.android.data.repo

import androidx.room.withTransaction
import app.kluddra.android.data.local.KluddraDatabase
import app.kluddra.android.data.local.PendingMutationEntity
import app.kluddra.android.data.local.ShoppingItemEntity
import app.kluddra.android.data.prefs.KluddraPreferences
import app.kluddra.android.data.remote.ShoppingUpsertPayloadDto
import app.kluddra.android.data.util.FractionalOrder
import app.kluddra.android.data.util.UuidV7
import app.kluddra.android.sync.SyncScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

class ShoppingRepository(
    private val db: KluddraDatabase,
    private val syncScheduler: SyncScheduler,
    private val preferences: KluddraPreferences
) {
    private val shoppingDao = db.shoppingDao()
    private val syncDao = db.syncDao()
    private val json = Json { encodeDefaults = true }

    /**
     * Enqueues all locally created or modified shopping items when upgrading from Local-only mode
     * to a self-hosted Kluddra server.
     */
    suspend fun enqueueAllLocalForSync() = withContext(Dispatchers.IO) {
        val localItems = shoppingDao.getActiveItemsOnce().filter { it.isDirty || it.version == 0L }
        if (localItems.isEmpty()) return@withContext
        val now = System.currentTimeMillis()
        db.withTransaction {
            for (item in localItems) {
                enqueueUpsertTx(item, now)
            }
        }
    }

    /**
     * Marks kept local shopping items dirty when signing out to Local-only mode so they will
     * cleanly sync if the user connects to a server later.
     */
    suspend fun markAllLocalDirty() = withContext(Dispatchers.IO) {
        val kept = shoppingDao.getActiveItemsOnce().filter { !it.isDirty }
        if (kept.isEmpty()) return@withContext
        db.withTransaction {
            shoppingDao.upsertAll(kept.map { it.copy(isDirty = true) })
        }
    }

    fun observeItems(): Flow<List<ShoppingItemEntity>> = shoppingDao.observeActiveItems()

    suspend fun addItem(rawText: String): ShoppingItemEntity? = withContext(Dispatchers.IO) {
        val text = rawText.trim()
        if (text.isEmpty()) return@withContext null

        val now = System.currentTimeMillis()
        val signedIn = preferences.isSignedInOnce()
        val entity = db.withTransaction {
            val firstSortOrder = shoppingDao.getFirstActiveSortOrder()
            val sortOrder = FractionalOrder.before(firstSortOrder)
            val created = ShoppingItemEntity(
                id = UuidV7.generate(),
                text = text,
                isChecked = false,
                sortOrder = sortOrder,
                version = 0L,
                serverSeq = 0L,
                createdAt = now,
                updatedAt = now,
                deletedAt = null,
                isDirty = true
            )
            shoppingDao.upsert(created)
            if (signedIn) {
                enqueueUpsertTx(created, now)
            }
            created
        }
        if (signedIn) {
            syncScheduler.enqueueImmediateSync(delayMs = 400L)
        }
        entity
    }

    suspend fun toggleChecked(id: String) = withContext(Dispatchers.IO) {
        val signedIn = preferences.isSignedInOnce()
        var didMutate = false
        db.withTransaction {
            val existing = shoppingDao.getById(id) ?: return@withTransaction
            val now = System.currentTimeMillis()
            val updated = existing.copy(
                isChecked = !existing.isChecked,
                updatedAt = now,
                isDirty = true
            )
            shoppingDao.upsert(updated)
            if (signedIn) enqueueUpsertTx(updated, now)
            didMutate = true
        }
        if (didMutate && signedIn) syncScheduler.enqueueImmediateSync(delayMs = 400L)
    }

    suspend fun updateText(id: String, rawText: String) = withContext(Dispatchers.IO) {
        val text = rawText.trim()
        if (text.isEmpty()) return@withContext
        val signedIn = preferences.isSignedInOnce()
        var didMutate = false
        db.withTransaction {
            val existing = shoppingDao.getById(id) ?: return@withTransaction
            if (existing.text == text) return@withTransaction
            val now = System.currentTimeMillis()
            val updated = existing.copy(
                text = text,
                updatedAt = now,
                isDirty = true
            )
            shoppingDao.upsert(updated)
            if (signedIn) enqueueUpsertTx(updated, now)
            didMutate = true
        }
        if (didMutate && signedIn) syncScheduler.enqueueImmediateSync(delayMs = 400L)
    }

    suspend fun moveItemBetween(id: String, beforeSortOrder: String?, afterSortOrder: String?) = withContext(Dispatchers.IO) {
        val signedIn = preferences.isSignedInOnce()
        var didMutate = false
        db.withTransaction {
            val existing = shoppingDao.getById(id) ?: return@withTransaction
            val now = System.currentTimeMillis()
            val newOrder = FractionalOrder.between(beforeSortOrder, afterSortOrder)
            val updated = existing.copy(
                sortOrder = newOrder,
                updatedAt = now,
                isDirty = true
            )
            shoppingDao.upsert(updated)
            if (signedIn) enqueueUpsertTx(updated, now)
            didMutate = true
        }
        if (didMutate && signedIn) syncScheduler.enqueueImmediateSync(delayMs = 400L)
    }

    suspend fun deleteItem(id: String): ShoppingItemEntity? = withContext(Dispatchers.IO) {
        val existing = shoppingDao.getById(id) ?: return@withContext null
        deleteItems(listOf(existing))
        existing
    }

    suspend fun clearChecked(): List<ShoppingItemEntity> = withContext(Dispatchers.IO) {
        val checked = shoppingDao.getActiveItemsOnce().filter { it.isChecked }
        if (checked.isNotEmpty()) {
            deleteItems(checked)
        }
        checked
    }

    suspend fun clearAll(): List<ShoppingItemEntity> = withContext(Dispatchers.IO) {
        val all = shoppingDao.getActiveItemsOnce()
        if (all.isNotEmpty()) {
            deleteItems(all)
        }
        all
    }

    suspend fun restoreItems(items: List<ShoppingItemEntity>) = withContext(Dispatchers.IO) {
        if (items.isEmpty()) return@withContext
        val now = System.currentTimeMillis()
        val signedIn = preferences.isSignedInOnce()
        db.withTransaction {
            for (item in items) {
                val restored = item.copy(deletedAt = null, updatedAt = now, isDirty = true)
                shoppingDao.upsert(restored)
                if (signedIn) {
                    // Cancel any unsent delete mutation for this item so it cannot race with restoration;
                    // if delete was already pushed, the new upsert revives the item on the server (deleted_at = NULL).
                    syncDao.deleteSuperseded("shopping_item", item.id, "delete")
                    enqueueUpsertTx(restored, now)
                }
            }
        }
        if (signedIn) {
            syncScheduler.enqueueImmediateSync(delayMs = 400L)
        }
    }

    private suspend fun deleteItems(items: List<ShoppingItemEntity>) {
        val now = System.currentTimeMillis()
        val signedIn = preferences.isSignedInOnce()
        db.withTransaction {
            for (item in items) {
                shoppingDao.upsert(item.copy(deletedAt = now, updatedAt = now, isDirty = true))
                if (signedIn) {
                    syncDao.enqueue(
                        PendingMutationEntity(
                            mutationId = UuidV7.generate(),
                            entityType = "shopping_item",
                            op = "delete",
                            entityId = item.id,
                            baseVersion = item.version,
                            payloadJson = "{}",
                            createdAt = now
                        )
                    )
                }
            }
        }
        if (signedIn) {
            syncScheduler.enqueueImmediateSync(delayMs = 400L)
        }
    }

    private suspend fun enqueueUpsertTx(entity: ShoppingItemEntity, now: Long) {
        val payload = json.encodeToString(
            ShoppingUpsertPayloadDto(
                text = entity.text,
                isChecked = entity.isChecked,
                sortOrder = entity.sortOrder,
                createdAt = entity.createdAt,
                updatedAt = entity.updatedAt
            )
        )
        syncDao.deleteSuperseded("shopping_item", entity.id, "upsert")
        syncDao.enqueue(
            PendingMutationEntity(
                mutationId = UuidV7.generate(),
                entityType = "shopping_item",
                op = "upsert",
                entityId = entity.id,
                baseVersion = entity.version,
                payloadJson = payload,
                createdAt = now
            )
        )
    }
}
