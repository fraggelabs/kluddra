package sync_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/fraggelabs/kluddra/server/internal/auth"
	"github.com/fraggelabs/kluddra/server/internal/config"
	"github.com/fraggelabs/kluddra/server/internal/db"
	"github.com/fraggelabs/kluddra/server/internal/id"
	"github.com/fraggelabs/kluddra/server/internal/model"
	kluddrasync "github.com/fraggelabs/kluddra/server/internal/sync"
)

func setupSyncEnv(t *testing.T) (*db.Store, *kluddrasync.Service, model.User) {
	t.Helper()
	ctx := context.Background()
	dir := t.TempDir()
	cfg := config.Config{
		DataDir:           dir,
		AccessTokenTTL:    15 * time.Minute,
		RefreshTokenTTL:   24 * time.Hour,
		Argon2MemoryKB:    32768,
		Argon2Time:        2,
		Argon2Parallelism: 1,
		MaxNoteBodyBytes:  256 << 10,
		MaxNoteTitleLen:   300,
		MaxItemTextLen:    300,
	}
	store, err := db.Open(ctx, dir, nil)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = store.CheckpointAndClose() })

	authSvc, err := auth.NewService(ctx, store, cfg)
	if err != nil {
		t.Fatalf("auth init: %v", err)
	}
	user, err := authSvc.CreateUser(ctx, "tester", "password123", true)
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	return store, kluddrasync.NewService(store, cfg), user
}

func mustRaw(t *testing.T, v any) json.RawMessage {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return b
}

func TestOfflineConflictCreatesConflictCopyZeroDataLoss(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	noteID := id.NewUUIDv7()
	// Device A creates note v1
	res1, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Pixel 9",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 0,
			Payload:     mustRaw(t, map[string]any{"title": "Resa", "body": "Pass, biljett"}),
		}},
	})
	if err != nil || res1.Results[0].Status != "applied" {
		t.Fatalf("initial create failed: %+v err=%v", res1, err)
	}

	// Device A edits offline and pushes first -> v2
	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Pixel 9",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Resa", "body": "Pass, biljett, laddare"}),
		}},
	})
	if err != nil {
		t.Fatalf("device A update failed: %v", err)
	}

	// Device B edited from base_version=1 offline and pushes later -> conflict copy created!
	resB, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy Tab",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Resa", "body": "Pass, biljett, solglasögon"}),
		}},
	})
	if err != nil {
		t.Fatalf("device B push failed: %v", err)
	}
	if resB.Results[0].Status != "conflict_copy_created" || resB.Results[0].ConflictCopy == nil {
		t.Fatalf("expected conflict_copy_created, got %+v", resB.Results[0])
	}

	notes, err := svc.ListNotes(ctx, user.ID, false)
	if err != nil || len(notes) != 2 {
		t.Fatalf("expected 2 preserved notes, got %d (err=%v)", len(notes), err)
	}
}

func TestReadOnlyProtectionEnforcedOnAPIAndOfflineSync(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	note, err := svc.CreateNote(ctx, user.ID, "", "Wi-Fi", "Lösenord: 1234", "pistachio", true, true)
	if err != nil {
		t.Fatalf("create locked note: %v", err)
	}

	// Direct CRUD edit must be blocked with ErrNoteReadOnly.
	newBody := "hacked"
	if _, err := svc.UpdateNote(ctx, user.ID, note.ID, nil, &newBody, nil, nil); !errors.Is(err, kluddrasync.ErrNoteReadOnly) {
		t.Fatalf("expected ErrNoteReadOnly, got %v", err)
	}

	// Offline edit against locked note keeps locked original intact and creates conflict copy.
	res, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Old Phone",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    note.ID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Wi-Fi", "body": "Ny text offline"}),
		}},
	})
	if err != nil || res.Results[0].Status != "conflict_copy_created" {
		t.Fatalf("expected conflict copy when editing locked note offline, got %+v err=%v", res, err)
	}

	orig, _ := svc.GetNote(ctx, user.ID, note.ID)
	if orig.Body != "Lösenord: 1234" || !orig.IsReadOnly {
		t.Fatalf("locked original was modified: %+v", orig)
	}
}

func TestEditWinsOverTrashAndIdempotentRetry(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	note, err := svc.CreateNote(ctx, user.ID, "", "Idé", "Start", "lavender", false, false)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if err := svc.DeleteNote(ctx, user.ID, note.ID, false); err != nil {
		t.Fatalf("trash: %v", err)
	}

	mutID := id.NewUUIDv7()
	req := model.SyncPushRequest{
		ClientDevice: "Pixel",
		Mutations: []model.SyncMutation{{
			MutationID:  mutID,
			Entity:      "note",
			Op:          "upsert",
			EntityID:    note.ID,
			BaseVersion: 2,
			Payload:     mustRaw(t, map[string]any{"title": "Idé", "body": "Viktig uppdatering"}),
		}},
	}
	r1, err := svc.Push(ctx, user.ID, req)
	if err != nil || r1.Results[0].Note == nil || r1.Results[0].Note.TrashedAt != nil {
		t.Fatalf("expected edit to restore trashed note, got %+v err=%v", r1, err)
	}

	// Retry same mutation_id -> duplicate, no version bump.
	r2, err := svc.Push(ctx, user.ID, req)
	if err != nil || r2.Results[0].Status != "duplicate" {
		t.Fatalf("expected duplicate on idempotent retry, got %+v err=%v", r2, err)
	}
}

func TestShoppingListClearAllDoesNotDeleteOfflineNewItem(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	itemA, err := svc.UpsertShoppingItem(ctx, user.ID, "", "Äpplen", true, "a0")
	if err != nil {
		t.Fatalf("create itemA: %v", err)
	}

	// Device B adds Mjölk offline, Device A clears only known itemA.
	itemB := id.NewUUIDv7()
	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone B",
		Mutations: []model.SyncMutation{{
			MutationID: id.NewUUIDv7(),
			Entity:     "shopping_item",
			Op:         "upsert",
			EntityID:   itemB,
			Payload:    mustRaw(t, map[string]any{"text": "Mjölk", "is_checked": false, "sort_order": "a1"}),
		}},
	})
	if err != nil {
		t.Fatalf("push itemB: %v", err)
	}

	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone A",
		Mutations: []model.SyncMutation{{
			MutationID: id.NewUUIDv7(),
			Entity:     "shopping_item",
			Op:         "delete",
			EntityID:   itemA.ID,
		}},
	})
	if err != nil {
		t.Fatalf("delete itemA: %v", err)
	}

	items, err := svc.ListShoppingItems(ctx, user.ID)
	if err != nil || len(items) != 1 || items[0].Text != "Mjölk" {
		t.Fatalf("expected only Mjölk to remain, got %+v err=%v", items, err)
	}
}

func TestNoteColorWhitelistAcceptsAllFifteenColors(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	allowed := []string{
		"lavender", "lilac", "rose", "salmon", "peach",
		"butter", "lemon", "pistachio", "sage", "mint",
		"aqua", "sky", "periwinkle", "sand", "neutral",
	}
	for _, color := range allowed {
		noteID := id.NewUUIDv7()
		res, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
			ClientDevice: "TestDevice",
			Mutations: []model.SyncMutation{{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "upsert",
				EntityID:    noteID,
				BaseVersion: 0,
				Payload:     mustRaw(t, map[string]any{"title": "Color " + color, "body": "Body", "color": color}),
			}},
		})
		if err != nil || len(res.Results) != 1 || res.Results[0].Note == nil {
			t.Fatalf("push color %q failed: %+v err=%v", color, res, err)
		}
		if res.Results[0].Note.Color != color {
			t.Fatalf("expected color %q to be preserved, got %q", color, res.Results[0].Note.Color)
		}
	}

	// Unknown color should normalize cleanly to ""
	badID := id.NewUUIDv7()
	res, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "TestDevice",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    badID,
			BaseVersion: 0,
			Payload:     mustRaw(t, map[string]any{"title": "Invalid", "body": "Body", "color": "neon_rainbow"}),
		}},
	})
	if err != nil || res.Results[0].Note == nil || res.Results[0].Note.Color != "" {
		t.Fatalf("expected unknown color to normalize to empty string, got %+v err=%v", res, err)
	}
}

func TestSameBatchColorAndUpsertDoesNotCreateConflictCopy(t *testing.T) {
	_, svc, user := setupSyncEnv(t)
	ctx := context.Background()

	created, err := svc.CreateNote(ctx, user.ID, "", "Groceries", "Initial line", "lavender", false, false)
	if err != nil {
		t.Fatalf("create note: %v", err)
	}

	// Simulate a single client queuing set_color AND upsert with the same base_version in one batch.
	res, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy S25",
		Mutations: []model.SyncMutation{
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "set_color",
				EntityID:    created.ID,
				BaseVersion: created.Version,
				Payload:     mustRaw(t, map[string]any{"color": "mint"}),
			},
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "upsert",
				EntityID:    created.ID,
				BaseVersion: created.Version,
				Payload:     mustRaw(t, map[string]any{"title": "Groceries", "body": "Initial line\nSecond line", "color": "mint"}),
			},
		},
	})
	if err != nil {
		t.Fatalf("push batch: %v", err)
	}
	if len(res.Results) != 2 {
		t.Fatalf("expected 2 results, got %d", len(res.Results))
	}
	for i, r := range res.Results {
		if r.Status != "applied" || r.ConflictCopy != nil {
			t.Fatalf("mutation %d unexpectedly conflicted: status=%s conflict=%+v", i, r.Status, r.ConflictCopy)
		}
	}
	notes, err := svc.ListNotes(ctx, user.ID, false)
	if err != nil {
		t.Fatalf("list notes: %v", err)
	}
	if len(notes) != 1 || notes[0].Body != "Initial line\nSecond line" || notes[0].Color != "mint" {
		t.Fatalf("expected single updated note with no conflict copy, got %+v", notes)
	}
}

func TestMetadataBumpOnOtherDeviceDoesNotCauseContentConflict(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	created, err := svc.CreateNote(ctx, user.ID, "", "Packlista", "Pass", "lavender", false, false)
	if err != nil {
		t.Fatalf("create note: %v", err)
	}

	// Device A only changes pin + color (bumps version 1 -> 2 -> 3, but NOT content_version!).
	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Windows Edge",
		Mutations: []model.SyncMutation{
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "set_pin",
				EntityID:    created.ID,
				BaseVersion: 1,
				Payload:     mustRaw(t, map[string]any{"value": true}),
			},
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "set_color",
				EntityID:    created.ID,
				BaseVersion: 1,
				Payload:     mustRaw(t, map[string]any{"color": "sky"}),
			},
		},
	})
	if err != nil {
		t.Fatalf("device A metadata push: %v", err)
	}

	// Device B pushes body edit from base_version=1 -> must apply cleanly without conflict copy!
	resB, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy S25",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    created.ID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Packlista", "body": "Pass\nLaddare", "color": "sky", "is_pinned": true}),
		}},
	})
	if err != nil {
		t.Fatalf("device B push: %v", err)
	}
	if resB.Results[0].Status != "applied" || resB.Results[0].ConflictCopy != nil {
		t.Fatalf("expected clean apply after metadata-only bump, got %+v", resB.Results[0])
	}
	notes, _ := svc.ListNotes(ctx, user.ID, false)
	if len(notes) != 1 || notes[0].Body != "Pass\nLaddare" {
		t.Fatalf("expected single updated note, got %+v", notes)
	}
}

func TestSameDeviceSequentialEditNeverSelfConflicts(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	noteID := id.NewUUIDv7()
	_, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy S25",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 0,
			Payload:     mustRaw(t, map[string]any{"title": "Handla", "body": "Rad 1", "updated_at": 1000}),
		}},
	})
	if err != nil {
		t.Fatalf("initial push: %v", err)
	}

	// Push v1 -> v2 from Galaxy S25
	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy S25",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Handla", "body": "Rad 1\nRad 2", "updated_at": 2000}),
		}},
	})
	if err != nil {
		t.Fatalf("second push: %v", err)
	}

	// Same device sends a stale base_version=1 revision (e.g. race during typing) -> NEVER self-conflict!
	res3, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Galaxy S25",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Handla", "body": "Rad 1\nRad 2\nRad 3", "updated_at": 3000}),
		}},
	})
	if err != nil {
		t.Fatalf("third push: %v", err)
	}
	if res3.Results[0].Status != "applied" || res3.Results[0].ConflictCopy != nil {
		t.Fatalf("expected same-device sequential push to apply cleanly, got %+v", res3.Results[0])
	}
	notes, _ := svc.ListNotes(ctx, user.ID, false)
	if len(notes) != 1 || notes[0].Body != "Rad 1\nRad 2\nRad 3" {
		t.Fatalf("expected single note with latest text, got %+v", notes)
	}
}

func TestRealTwoDeviceConflictKeepsNewerEditInMainNote(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	noteID := id.NewUUIDv7()
	_, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 0,
			Payload:     mustRaw(t, map[string]any{"title": "Buggar", "body": "Bas", "updated_at": 1000}),
		}},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	// PC edits at t=2000 -> v2
	_, err = svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Windows Edge",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Buggar", "body": "PC text", "updated_at": 2000}),
		}},
	})
	if err != nil {
		t.Fatalf("pc push: %v", err)
	}

	// Phone edits offline LATER at t=5000 from stale base_version=1 -> main note keeps newer Phone text,
	// conflict copy preserves older PC text (zero data loss AND phone's new text stays in original note!).
	res, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 1,
			Payload:     mustRaw(t, map[string]any{"title": "Buggar", "body": "Ny telefon-text", "updated_at": 5000}),
		}},
	})
	if err != nil {
		t.Fatalf("phone push: %v", err)
	}
	if res.Results[0].Status != "conflict_copy_created" || res.Results[0].Note == nil || res.Results[0].ConflictCopy == nil {
		t.Fatalf("expected conflict_copy_created with both note and conflictCopy, got %+v", res.Results[0])
	}
	if res.Results[0].Note.Body != "Ny telefon-text" {
		t.Fatalf("expected main note to keep newer edit, got %q", res.Results[0].Note.Body)
	}
	if res.Results[0].ConflictCopy.Body != "PC text" {
		t.Fatalf("expected conflict copy to preserve older edit, got %q", res.Results[0].ConflictCopy.Body)
	}
}

func TestLockUnlockAndMetadataOnlyUpsertPreserveUpdatedAt(t *testing.T) {
	ctx := context.Background()
	_, svc, user := setupSyncEnv(t)

	noteID := id.NewUUIDv7()
	originalUpdatedAt := int64(1700000000000)
	_, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 0,
			Payload: mustRaw(t, map[string]any{
				"title":      "Static Note",
				"body":       "Original body",
				"color":      "lavender",
				"created_at": originalUpdatedAt,
				"updated_at": originalUpdatedAt,
			}),
		}},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}

	// Lock and unlock via set_lock must NOT change updated_at
	resLock, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone",
		Mutations: []model.SyncMutation{
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "set_lock",
				EntityID:    noteID,
				BaseVersion: 1,
				Payload:     mustRaw(t, map[string]any{"value": true}),
			},
			{
				MutationID:  id.NewUUIDv7(),
				Entity:      "note",
				Op:          "set_lock",
				EntityID:    noteID,
				BaseVersion: 2,
				Payload:     mustRaw(t, map[string]any{"value": false}),
			},
		},
	})
	if err != nil {
		t.Fatalf("lock/unlock: %v", err)
	}
	for i, r := range resLock.Results {
		if r.Status != "applied" || r.Note == nil {
			t.Fatalf("mutation %d failed: %+v", i, r)
		}
		if r.Note.UpdatedAt != originalUpdatedAt {
			t.Fatalf("mutation %d unexpectedly changed updated_at from %d to %d", i, originalUpdatedAt, r.Note.UpdatedAt)
		}
	}

	// Metadata-only upsert with identical title & body must also preserve updated_at
	resMeta, err := svc.Push(ctx, user.ID, model.SyncPushRequest{
		ClientDevice: "Phone",
		Mutations: []model.SyncMutation{{
			MutationID:  id.NewUUIDv7(),
			Entity:      "note",
			Op:          "upsert",
			EntityID:    noteID,
			BaseVersion: 3,
			Payload: mustRaw(t, map[string]any{
				"title":      "Static Note",
				"body":       "Original body",
				"color":      "sky",
				"is_pinned":  true,
				"updated_at": originalUpdatedAt + 999999,
			}),
		}},
	})
	if err != nil {
		t.Fatalf("metadata upsert: %v", err)
	}
	if resMeta.Results[0].Note.UpdatedAt != originalUpdatedAt {
		t.Fatalf("metadata-only upsert unexpectedly changed updated_at from %d to %d", originalUpdatedAt, resMeta.Results[0].Note.UpdatedAt)
	}
}
