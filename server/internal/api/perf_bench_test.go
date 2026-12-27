package api_test

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/fraggelabs/kluddra/server/internal/api"
	"github.com/fraggelabs/kluddra/server/internal/auth"
	"github.com/fraggelabs/kluddra/server/internal/config"
	"github.com/fraggelabs/kluddra/server/internal/db"
	"github.com/fraggelabs/kluddra/server/internal/export"
	"github.com/fraggelabs/kluddra/server/internal/model"
	kluddrasync "github.com/fraggelabs/kluddra/server/internal/sync"
)

func setupPerfEnv(tb testing.TB, noteCount int) (*db.Store, *auth.Service, *kluddrasync.Service, *httptest.Server, model.User, model.AuthTokensResponse, int64) {
	tb.Helper()
	ctx := context.Background()
	dir := tb.TempDir()
	cfg := config.Config{
		DataDir:           dir,
		AccessTokenTTL:    15 * time.Minute,
		RefreshTokenTTL:   24 * time.Hour,
		Argon2MemoryKB:    32768,
		Argon2Time:        2,
		Argon2Parallelism: 1,
		MaxSyncBodyBytes:  4 << 20,
		MaxNoteBodyBytes:  256 << 10,
		MaxNoteTitleLen:   300,
		MaxItemTextLen:    300,
	}

	store, err := db.Open(ctx, dir, nil)
	if err != nil {
		tb.Fatalf("open db: %v", err)
	}
	tb.Cleanup(func() { _ = store.CheckpointAndClose() })

	authSvc, err := auth.NewService(ctx, store, cfg)
	if err != nil {
		tb.Fatalf("auth init: %v", err)
	}
	syncSvc := kluddrasync.NewService(store, cfg)
	user, err := authSvc.CreateUser(ctx, "benchuser", "BenchStrong123!", true)
	if err != nil {
		tb.Fatalf("create user: %v", err)
	}
	tokens, err := authSvc.Login(ctx, "benchuser", "BenchStrong123!", "BenchDevice")
	if err != nil {
		tb.Fatalf("login: %v", err)
	}

	bodyTemplate := strings.Repeat("- [ ] **Viktig punkt** med vanlig text och anteckningar för Kluddra prestandatest.\n", 25)
	var lastSeq int64
	for i := 0; i < noteCount; i++ {
		n, err := syncSvc.CreateNote(ctx, user.ID, "", fmt.Sprintf("Anteckning %d", i), bodyTemplate, "lavender", i < 4, false)
		if err != nil {
			tb.Fatalf("create note %d: %v", i, err)
		}
		lastSeq = n.ServerSeq
	}
	for i := 0; i < 40; i++ {
		it, err := syncSvc.UpsertShoppingItem(ctx, user.ID, "", fmt.Sprintf("Inköpsvara %d", i), i%3 == 0, "")
		if err != nil {
			tb.Fatalf("create shopping %d: %v", i, err)
		}
		lastSeq = it.ServerSeq
	}

	srv := api.NewServer(cfg, store, authSvc, syncSvc, slog.New(slog.NewTextHandler(io.Discard, nil)))
	ts := httptest.NewServer(srv.Handler())
	tb.Cleanup(ts.Close)
	return store, authSvc, syncSvc, ts, user, tokens, lastSeq
}

func TestSyncPullPaginationNeverSkipsNotesWhenShoppingHasHigherSeq(t *testing.T) {
	_, _, syncSvc, _, user, _, _ := setupPerfEnv(t, 25)
	ctx := context.Background()

	seenNotes := make(map[string]bool)
	seenItems := make(map[string]bool)
	var sinceSeq int64
	for page := 0; page < 20; page++ {
		resp, err := syncSvc.Pull(ctx, user.ID, sinceSeq, 10)
		if err != nil {
			t.Fatalf("pull page %d failed: %v", page, err)
		}
		maxSeq := sinceSeq
		for _, n := range resp.Notes {
			seenNotes[n.ID] = true
			if n.ServerSeq > maxSeq {
				maxSeq = n.ServerSeq
			}
		}
		for _, it := range resp.ShoppingItems {
			seenItems[it.ID] = true
			if it.ServerSeq > maxSeq {
				maxSeq = it.ServerSeq
			}
		}
		if !resp.HasMore {
			break
		}
		if maxSeq <= sinceSeq {
			t.Fatalf("pagination did not advance at page %d (since=%d)", page, sinceSeq)
		}
		sinceSeq = maxSeq
	}

	if len(seenNotes) != 25 {
		t.Fatalf("expected all 25 notes across paginated sync, got %d (skipped notes!)", len(seenNotes))
	}
	if len(seenItems) != 40 {
		t.Fatalf("expected all 40 shopping items across paginated sync, got %d", len(seenItems))
	}
}

func TestGzipCompressionOnSyncAndNotOnZipExport(t *testing.T) {
	_, _, _, ts, _, tokens, _ := setupPerfEnv(t, 30)
	rawClient := &http.Client{Transport: &http.Transport{DisableCompression: true}}

	// 1. JSON sync pull with Accept-Encoding: gzip must be gzipped and shrink substantially.
	req, _ := http.NewRequest(http.MethodGet, ts.URL+"/api/v1/sync?since=0&limit=200", nil)
	req.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	req.Header.Set("Accept-Encoding", "gzip")
	resp, err := rawClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	wireBytes, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if resp.Header.Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected Content-Encoding: gzip, got %q", resp.Header.Get("Content-Encoding"))
	}
	if !strings.Contains(resp.Header.Get("Vary"), "Accept-Encoding") {
		t.Fatalf("expected Vary: Accept-Encoding, got %q", resp.Header.Get("Vary"))
	}
	gr, err := gzip.NewReader(strings.NewReader(string(wireBytes)))
	if err != nil {
		t.Fatalf("invalid gzip body: %v", err)
	}
	plainBytes, err := io.ReadAll(gr)
	_ = gr.Close()
	if err != nil {
		t.Fatalf("decompress failed: %v", err)
	}
	if len(wireBytes) >= len(plainBytes)/2 {
		t.Fatalf("expected >50%% gzip reduction: wire=%d plain=%d", len(wireBytes), len(plainBytes))
	}

	// 2. Markdown ZIP export must NOT be double-compressed with gzip.
	zreq, _ := http.NewRequest(http.MethodGet, ts.URL+"/api/v1/export?format=markdown", nil)
	zreq.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	zreq.Header.Set("Accept-Encoding", "gzip")
	zresp, err := rawClient.Do(zreq)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, zresp.Body)
	_ = zresp.Body.Close()
	if zresp.Header.Get("Content-Encoding") != "" {
		t.Fatalf("ZIP export should not be double-gzipped, got Content-Encoding=%q", zresp.Header.Get("Content-Encoding"))
	}
}

func TestSyncPullETag304AndLegacySinceSeqParam(t *testing.T) {
	_, _, syncSvc, ts, user, tokens, lastSeq := setupPerfEnv(t, 5)
	rawClient := &http.Client{Transport: &http.Transport{DisableCompression: true}}

	// Legacy ?since_seq= param must work identically to ?since= (0 notes returned when caught up).
	req, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since_seq=%d&limit=200", ts.URL, lastSeq), nil)
	req.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	resp, err := rawClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	etag := resp.Header.Get("ETag")
	var firstPull model.SyncPullResponse
	_ = json.NewDecoder(resp.Body).Decode(&firstPull)
	_ = resp.Body.Close()
	if etag == "" {
		t.Fatal("expected ETag header on caught-up sync pull")
	}
	if len(firstPull.Notes) != 0 || len(firstPull.ShoppingItems) != 0 {
		t.Fatalf("expected empty delta for caught-up since_seq=%d, got %d notes, %d items", lastSeq, len(firstPull.Notes), len(firstPull.ShoppingItems))
	}

	// Matching If-None-Match must return 304 Not Modified with 0 bytes body.
	req304, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since=%d&limit=200", ts.URL, lastSeq), nil)
	req304.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	req304.Header.Set("If-None-Match", etag)
	resp304, err := rawClient.Do(req304)
	if err != nil {
		t.Fatal(err)
	}
	body304, _ := io.ReadAll(resp304.Body)
	_ = resp304.Body.Close()
	if resp304.StatusCode != http.StatusNotModified || len(body304) != 0 {
		t.Fatalf("expected 304 with 0 bytes, got status=%d bytes=%d", resp304.StatusCode, len(body304))
	}

	// Upgrading server version must invalidate the old ETag even when sync_seq is unchanged!
	prevVer := config.Version
	config.Version = "v9.9.9-upgrade-test"
	defer func() { config.Version = prevVer }()
	reqUpgrade, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since=%d&limit=200", ts.URL, lastSeq), nil)
	reqUpgrade.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	reqUpgrade.Header.Set("If-None-Match", etag)
	respUpgrade, err := rawClient.Do(reqUpgrade)
	if err != nil {
		t.Fatal(err)
	}
	var upgradePull model.SyncPullResponse
	_ = json.NewDecoder(respUpgrade.Body).Decode(&upgradePull)
	_ = respUpgrade.Body.Close()
	if respUpgrade.StatusCode != http.StatusOK || upgradePull.ServerVersion != "v9.9.9-upgrade-test" {
		t.Fatalf("expected 200 with upgraded server_version, got status=%d ver=%q", respUpgrade.StatusCode, upgradePull.ServerVersion)
	}
	config.Version = prevVer

	// After a new edit, the old ETag must return 200 OK with the new note.
	if _, err := syncSvc.CreateNote(context.Background(), user.ID, "", "Ny", "Efter ETag", "mint", false, false); err != nil {
		t.Fatal(err)
	}
	req200, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since=%d&limit=200", ts.URL, lastSeq), nil)
	req200.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	req200.Header.Set("If-None-Match", etag)
	resp200, err := rawClient.Do(req200)
	if err != nil {
		t.Fatal(err)
	}
	var updatedPull model.SyncPullResponse
	_ = json.NewDecoder(resp200.Body).Decode(&updatedPull)
	_ = resp200.Body.Close()
	if resp200.StatusCode != http.StatusOK || len(updatedPull.Notes) != 1 {
		t.Fatalf("expected 200 with 1 new note after mutation, got status=%d notes=%d", resp200.StatusCode, len(updatedPull.Notes))
	}
}

func TestSessionCacheImmediateInvalidationOnLogoutAndRevokeOthers(t *testing.T) {
	_, authSvc, _, _, user, tok1, _ := setupPerfEnv(t, 1)
	ctx := context.Background()

	// Warm the in-memory session cache for tok1.
	if _, err := authSvc.VerifyAccessToken(ctx, tok1.AccessToken); err != nil {
		t.Fatalf("expected valid token: %v", err)
	}
	// Logout must invalidate cache immediately (0 ms delay).
	if err := authSvc.Logout(ctx, user.ID, tok1.SessionID); err != nil {
		t.Fatalf("logout failed: %v", err)
	}
	if _, err := authSvc.VerifyAccessToken(ctx, tok1.AccessToken); err == nil {
		t.Fatal("expected VerifyAccessToken to fail immediately after Logout despite session cache")
	}

	// Verify RevokeOtherSessions invalidates cached other session immediately while keeping current valid.
	tokA, err := authSvc.Login(ctx, "benchuser", "BenchStrong123!", "Device A")
	if err != nil {
		t.Fatal(err)
	}
	tokB, err := authSvc.Login(ctx, "benchuser", "BenchStrong123!", "Device B")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := authSvc.VerifyAccessToken(ctx, tokA.AccessToken); err != nil {
		t.Fatal(err)
	}
	if _, err := authSvc.VerifyAccessToken(ctx, tokB.AccessToken); err != nil {
		t.Fatal(err)
	}
	if _, err := authSvc.RevokeOtherSessions(ctx, user.ID, tokA.SessionID); err != nil {
		t.Fatal(err)
	}
	if _, err := authSvc.VerifyAccessToken(ctx, tokB.AccessToken); err == nil {
		t.Fatal("expected revoked device B token to be rejected immediately")
	}
	if _, err := authSvc.VerifyAccessToken(ctx, tokA.AccessToken); err != nil {
		t.Fatalf("expected current device A token to remain valid: %v", err)
	}
}

func TestSQLiteIndexesAndConcurrentReadWrite(t *testing.T) {
	store, _, syncSvc, _, user, _, _ := setupPerfEnv(t, 10)
	ctx := context.Background()

	explain := func(sqlQuery string) string {
		rows, err := store.ReadDB.QueryContext(ctx, "EXPLAIN QUERY PLAN "+sqlQuery)
		if err != nil {
			t.Fatalf("explain failed: %v", err)
		}
		defer rows.Close()
		var sb strings.Builder
		for rows.Next() {
			var id, parent, notused int
			var detail string
			if err := rows.Scan(&id, &parent, &notused, &detail); err != nil {
				t.Fatal(err)
			}
			sb.WriteString(detail)
			sb.WriteByte('\n')
		}
		return sb.String()
	}

	trashPlan := explain(`SELECT DISTINCT user_id FROM notes WHERE purged_at IS NULL AND trashed_at IS NOT NULL AND trashed_at < 1000`)
	if !strings.Contains(trashPlan, "idx_notes_trash_cleanup") {
		t.Fatalf("expected idx_notes_trash_cleanup in plan, got:\n%s", trashPlan)
	}

	sessionsPlan := explain(`SELECT id FROM sessions WHERE user_id = 'u' AND revoked_at IS NULL AND expires_at > 1000 ORDER BY last_used_at DESC`)
	if !strings.Contains(sessionsPlan, "idx_sessions_user_active") {
		t.Fatalf("expected idx_sessions_user_active in plan, got:\n%s", sessionsPlan)
	}

	// Concurrent readers (ReadDB) alongside writers (WithWriteTx) must produce zero SQLITE_BUSY errors.
	var wg sync.WaitGroup
	errCh := make(chan error, 64)
	for r := 0; r < 6; r++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 15; i++ {
				if _, err := syncSvc.Pull(ctx, user.ID, 0, 50); err != nil {
					errCh <- err
					return
				}
			}
		}()
	}
	wg.Add(1)
	go func() {
		defer wg.Done()
		for i := 0; i < 15; i++ {
			if _, err := syncSvc.CreateNote(ctx, user.ID, "", fmt.Sprintf("Concurrent %d", i), "Body", "sky", false, false); err != nil {
				errCh <- err
				return
			}
		}
	}()
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Fatalf("concurrent read/write error: %v", err)
	}
}

func BenchmarkSyncPullInitial(b *testing.B) {
	_, _, _, ts, _, tokens, _ := setupPerfEnv(b, 150)
	client := &http.Client{Transport: &http.Transport{DisableCompression: true}}

	var wireBytes int64
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req, _ := http.NewRequest(http.MethodGet, ts.URL+"/api/v1/sync?since=0&limit=200", nil)
		req.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
		req.Header.Set("Accept-Encoding", "gzip")
		resp, err := client.Do(req)
		if err != nil {
			b.Fatal(err)
		}
		n, _ := io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			b.Fatalf("unexpected status %d", resp.StatusCode)
		}
		wireBytes = n
	}
	b.ReportMetric(float64(wireBytes)/1024.0, "wire_KB")
}

func BenchmarkSyncPullIdle(b *testing.B) {
	_, _, _, ts, _, tokens, lastSeq := setupPerfEnv(b, 150)
	client := &http.Client{Transport: &http.Transport{DisableCompression: true}}

	probeReq, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since=%d&limit=200", ts.URL, lastSeq), nil)
	probeReq.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
	probeResp, err := client.Do(probeReq)
	if err != nil {
		b.Fatal(err)
	}
	etag := probeResp.Header.Get("ETag")
	_, _ = io.Copy(io.Discard, probeResp.Body)
	_ = probeResp.Body.Close()

	var wireBytes int64
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		req, _ := http.NewRequest(http.MethodGet, fmt.Sprintf("%s/api/v1/sync?since=%d&limit=200", ts.URL, lastSeq), nil)
		req.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
		req.Header.Set("Accept-Encoding", "gzip")
		if etag != "" {
			req.Header.Set("If-None-Match", etag)
		}
		resp, err := client.Do(req)
		if err != nil {
			b.Fatal(err)
		}
		n, _ := io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNotModified {
			b.Fatalf("unexpected status %d", resp.StatusCode)
		}
		wireBytes = n
	}
	b.ReportMetric(float64(wireBytes), "wire_B")
}

func BenchmarkExportJSON(b *testing.B) {
	_, _, syncSvc, _, user, _, _ := setupPerfEnv(b, 200)
	notes, _ := syncSvc.ListNotes(context.Background(), user.ID, true)
	items, _ := syncSvc.ListShoppingItems(context.Background(), user.ID)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := export.WriteJSON(io.Discard, "benchuser", notes, items); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkExportMarkdownZIP(b *testing.B) {
	_, _, syncSvc, _, user, _, _ := setupPerfEnv(b, 200)
	notes, _ := syncSvc.ListNotes(context.Background(), user.ID, true)
	items, _ := syncSvc.ListShoppingItems(context.Background(), user.ID)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if err := export.WriteMarkdownZIP(io.Discard, notes, items); err != nil {
			b.Fatal(err)
		}
	}
}
