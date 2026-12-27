package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/fraggelabs/kluddra/server/internal/auth"
	"github.com/fraggelabs/kluddra/server/internal/config"
	"github.com/fraggelabs/kluddra/server/internal/db"
	"github.com/fraggelabs/kluddra/server/internal/export"
	"github.com/fraggelabs/kluddra/server/internal/id"
	"github.com/fraggelabs/kluddra/server/internal/model"
	kluddrasync "github.com/fraggelabs/kluddra/server/internal/sync"
	"github.com/fraggelabs/kluddra/server/internal/webui"
)

type claimsCtxKey struct{}
type clientIPCtxKey struct{}

// Server wires HTTP routes, middleware, auth, sync, and export services.
type Server struct {
	cfg                config.Config
	store              *db.Store
	authSvc            *auth.Service
	syncSvc            *kluddrasync.Service
	logger             *slog.Logger
	authIPLimiter      *RateLimiter
	authUserLimiter    *RateLimiter
	globalSetupLimiter *RateLimiter
	apiLimiter         *RateLimiter
	backupLimiter      *RateLimiter
}

func NewServer(cfg config.Config, store *db.Store, authSvc *auth.Service, syncSvc *kluddrasync.Service, logger *slog.Logger) *Server {
	return &Server{
		cfg:                cfg,
		store:              store,
		authSvc:            authSvc,
		syncSvc:            syncSvc,
		logger:             logger,
		authIPLimiter:      NewRateLimiter(12, 10),  // Per-IP auth attempts (before Argon2id)
		authUserLimiter:    NewRateLimiter(10, 8),   // Per-username (blocks distributed stuffing)
		globalSetupLimiter: NewRateLimiter(0.5, 5),  // Max 5 setup attempts burst globally
		apiLimiter:         NewRateLimiter(180, 90), // General per-IP API flood protection
		backupLimiter:      NewRateLimiter(1, 2),    // Admin backup disk-fill protection
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	// Public operational endpoints
	mux.HandleFunc("GET /api/v1/health", s.handleHealth)
	mux.HandleFunc("GET /api/v1/server-info", s.handleServerInfo)

	// Authentication (rate-limited)
	mux.HandleFunc("POST /api/v1/auth/setup", s.handleSetup)
	mux.HandleFunc("POST /api/v1/auth/login", s.handleLogin)
	mux.HandleFunc("POST /api/v1/auth/refresh", s.handleRefresh)
	mux.HandleFunc("POST /api/v1/auth/logout", s.requireAuth(s.handleLogout))
	mux.HandleFunc("GET /api/v1/auth/sessions", s.requireAuth(s.handleListSessions))
	mux.HandleFunc("POST /api/v1/auth/sessions/revoke-others", s.requireAuth(s.handleRevokeOtherSessions))
	mux.HandleFunc("DELETE /api/v1/auth/sessions/{id}", s.requireAuth(s.handleRevokeSession))

	// Offline-first Sync API
	mux.HandleFunc("GET /api/v1/sync", s.requireAuth(s.handleSyncPull))
	mux.HandleFunc("POST /api/v1/sync", s.requireAuth(s.handleSyncPush))

	// Standard REST CRUD for Notes (client-agnostic)
	mux.HandleFunc("GET /api/v1/notes", s.requireAuth(s.handleListNotes))
	mux.HandleFunc("POST /api/v1/notes", s.requireAuth(s.handleCreateNote))
	mux.HandleFunc("GET /api/v1/notes/{id}", s.requireAuth(s.handleGetNote))
	mux.HandleFunc("PATCH /api/v1/notes/{id}", s.requireAuth(s.handleUpdateNote))
	mux.HandleFunc("PUT /api/v1/notes/{id}/lock", s.requireAuth(s.handleSetNoteLock))
	mux.HandleFunc("DELETE /api/v1/notes/{id}", s.requireAuth(s.handleDeleteNote))

	// Standard REST CRUD for Shopping List
	mux.HandleFunc("GET /api/v1/shopping-items", s.requireAuth(s.handleListShoppingItems))
	mux.HandleFunc("POST /api/v1/shopping-items", s.requireAuth(s.handleCreateShoppingItem))
	mux.HandleFunc("PATCH /api/v1/shopping-items/{id}", s.requireAuth(s.handleUpdateShoppingItem))
	mux.HandleFunc("DELETE /api/v1/shopping-items/{id}", s.requireAuth(s.handleDeleteShoppingItem))

	// Data Portability & Admin Backup
	mux.HandleFunc("GET /api/v1/export", s.requireAuth(s.handleExport))
	mux.HandleFunc("POST /api/v1/admin/backup", s.requireAuth(s.handleAdminBackup))

	// Unknown API routes always return JSON 404 (never SPA index.html)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "NOT_FOUND", "endpoint not found")
	})

	// Embedded Kluddra Web App / Windows 11 PWA
	mux.Handle("/", webui.Handler())

	return s.withRecover(s.withClientIP(s.withSecurityHeaders(s.withSafeLogging(s.withGeneralRateLimit(s.withGzip(mux))))))
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if err := s.store.ReadDB.PingContext(r.Context()); err != nil {
		writeError(w, http.StatusServiceUnavailable, "DB_UNAVAILABLE", "database unavailable")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleServerInfo(w http.ResponseWriter, r *http.Request) {
	setupReq, err := s.authSvc.IsSetupRequired(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to read server status")
		return
	}
	writeJSON(w, http.StatusOK, model.ServerInfo{
		APIVersion:    config.APIVersion,
		ServerVersion: config.Version,
		InstanceID:    s.store.InstanceID,
		SetupRequired: setupReq,
	})
}

func (s *Server) handleSetup(w http.ResponseWriter, r *http.Request) {
	if !s.globalSetupLimiter.Allow("global_setup") || !s.allowAuthIPRate(r, "setup") {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many setup attempts, try again later")
		return
	}

	var req struct {
		SetupCode  string `json:"setup_code"`
		Username   string `json:"username"`
		Password   string `json:"password"`
		DeviceName string `json:"device_name"`
	}
	if err := decodeJSON(w, r, 16<<10, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	clientIP := s.requestClientIP(r)
	resp, err := s.authSvc.CompleteSetup(r.Context(), req.SetupCode, req.Username, req.Password, req.DeviceName)
	if err != nil {
		switch {
		case errors.Is(err, auth.ErrSetupNotAllowed):
			writeError(w, http.StatusForbidden, "SETUP_DISABLED", "initial setup has already been completed")
		case errors.Is(err, auth.ErrSetupLocked):
			s.logger.Warn("security_event", "event", "setup_locked", "client_ip", clientIP)
			writeError(w, http.StatusTooManyRequests, "SETUP_LOCKED", "initial setup locked after too many failed attempts")
		case errors.Is(err, auth.ErrInvalidSetupCode):
			s.logger.Warn("security_event", "event", "setup_failed", "client_ip", clientIP)
			writeError(w, http.StatusUnauthorized, "INVALID_SETUP_CODE", "invalid setup code")
		case errors.Is(err, auth.ErrValidation):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "SETUP_FAILED", "could not complete setup")
		}
		return
	}
	s.logger.Info("security_event", "event", "setup_completed", "client_ip", clientIP, "username", resp.User.Username)
	if wantsCookieAuth(r) {
		s.setRefreshCookie(w, r, resp.RefreshToken)
		resp.RefreshToken = ""
	}
	writeJSON(w, http.StatusCreated, resp)
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	clientIP := s.requestClientIP(r)

	// Per-IP rate limit BEFORE parsing JSON or burning Argon2id CPU/RAM.
	if !s.allowAuthIPRate(r, "login") {
		s.logger.Warn("security_event", "event", "login_rate_limited", "scope", "ip", "client_ip", clientIP)
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many login attempts, try again later")
		return
	}

	var req struct {
		Username   string `json:"username"`
		Password   string `json:"password"`
		DeviceName string `json:"device_name"`
	}
	if err := decodeJSON(w, r, 16<<10, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}

	// Secondary per-username limiter blocks distributed credential stuffing across many IPs.
	normUser := strings.ToLower(strings.TrimSpace(req.Username))
	if normUser != "" && !s.authUserLimiter.Allow("user:"+normUser) {
		s.logger.Warn("security_event", "event", "login_rate_limited", "scope", "user", "client_ip", clientIP, "username", normUser)
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many login attempts for this account, try again later")
		return
	}

	// Persistent progressive lockout check (survives container restarts) BEFORE Argon2id.
	if err := s.authSvc.CheckLoginLockout(r.Context(), clientIP, normUser); err != nil {
		var lockErr *auth.LockoutError
		if errors.As(err, &lockErr) {
			retrySec := max(1, int(lockErr.RetryAfter.Seconds()))
			s.logger.Warn("security_event", "event", "login_locked", "client_ip", clientIP, "username", normUser, "retry_after_sec", retrySec)
			w.Header().Set("Retry-After", strconv.Itoa(retrySec))
			writeError(w, http.StatusTooManyRequests, "ACCOUNT_LOCKED", lockErr.Error())
			return
		}
	}

	resp, err := s.authSvc.Login(r.Context(), req.Username, req.Password, req.DeviceName)
	if err != nil {
		if errors.Is(err, auth.ErrInvalidCredentials) {
			fails, lockDur := s.authSvc.RecordLoginFailure(r.Context(), clientIP, normUser)
			s.logger.Warn(
				"security_event",
				"event", "login_failed",
				"client_ip", clientIP,
				"username", normUser,
				"failed_count", fails,
				"lockout_sec", int(lockDur.Seconds()),
			)
			writeError(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "invalid username or password")
			return
		}
		writeError(w, http.StatusInternalServerError, "LOGIN_FAILED", "login failed")
		return
	}
	s.authSvc.ClearLoginFailures(r.Context(), clientIP, normUser)
	s.logger.Info("security_event", "event", "login_success", "client_ip", clientIP, "username", resp.User.Username, "session_id", resp.SessionID)
	if wantsCookieAuth(r) {
		s.setRefreshCookie(w, r, resp.RefreshToken)
		resp.RefreshToken = ""
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleRefresh(w http.ResponseWriter, r *http.Request) {
	clientIP := s.requestClientIP(r)
	if !s.allowAuthIPRate(r, "refresh") {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many token refresh attempts")
		return
	}

	var req struct {
		RefreshToken string `json:"refresh_token"`
		DeviceName   string `json:"device_name"`
	}
	cookieMode := wantsCookieAuth(r)
	if cookieMode {
		// Allow optional JSON body (e.g. device_name) while reading the HttpOnly refresh cookie.
		if r.Body != nil && r.ContentLength != 0 {
			if err := decodeJSON(w, r, 16<<10, &req); err != nil {
				writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
				return
			}
		}
		if req.RefreshToken == "" {
			if c, err := r.Cookie(refreshCookieName); err == nil {
				req.RefreshToken = strings.TrimSpace(c.Value)
			}
		}
		if req.RefreshToken == "" {
			writeError(w, http.StatusUnauthorized, "INVALID_REFRESH_TOKEN", "missing refresh cookie")
			return
		}
	} else {
		if err := decodeJSON(w, r, 16<<10, &req); err != nil {
			writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
			return
		}
	}

	resp, err := s.authSvc.Refresh(r.Context(), req.RefreshToken, req.DeviceName)
	if err != nil {
		if cookieMode {
			s.clearRefreshCookie(w, r)
		}
		if errors.Is(err, auth.ErrTokenReused) {
			s.logger.Warn("security_event", "event", "token_reuse_detected", "client_ip", clientIP)
			writeError(w, http.StatusUnauthorized, "TOKEN_REUSED", "session revoked due to token reuse")
			return
		}
		writeError(w, http.StatusUnauthorized, "INVALID_REFRESH_TOKEN", "invalid or expired refresh token")
		return
	}
	if cookieMode {
		s.setRefreshCookie(w, r, resp.RefreshToken)
		resp.RefreshToken = ""
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	if err := s.authSvc.Logout(r.Context(), claims.Sub, claims.SessionID); err != nil {
		writeError(w, http.StatusInternalServerError, "LOGOUT_FAILED", "failed to revoke session")
		return
	}
	s.clearRefreshCookie(w, r)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListSessions(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	sessions, err := s.authSvc.ListSessions(r.Context(), claims.Sub, claims.SessionID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to list sessions")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"sessions": sessions})
}

func (s *Server) handleRevokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	clientIP := s.requestClientIP(r)
	revoked, err := s.authSvc.RevokeOtherSessions(r.Context(), claims.Sub, claims.SessionID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to revoke other sessions")
		return
	}
	s.logger.Warn(
		"security_event",
		"event", "other_sessions_revoked",
		"client_ip", clientIP,
		"username", claims.Username,
		"revoked_count", revoked,
	)
	writeJSON(w, http.StatusOK, map[string]any{"revoked_count": revoked})
}

func (s *Server) handleRevokeSession(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	clientIP := s.requestClientIP(r)
	targetID := r.PathValue("id")
	if !id.IsValidUUID(targetID) {
		writeError(w, http.StatusBadRequest, "INVALID_ID", "invalid session id")
		return
	}
	if err := s.authSvc.Logout(r.Context(), claims.Sub, targetID); err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to revoke session")
		return
	}
	s.logger.Warn(
		"security_event",
		"event", "session_revoked",
		"client_ip", clientIP,
		"username", claims.Username,
		"target_session_id", targetID,
	)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleSyncPull(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	// Support both canonical `since` and legacy web `since_seq` parameter so older cached PWAs
	// immediately benefit from delta sync instead of pulling from 0.
	sinceRaw := r.URL.Query().Get("since")
	if sinceRaw == "" {
		sinceRaw = r.URL.Query().Get("since_seq")
	}
	sinceSeq, _ := strconv.ParseInt(sinceRaw, 10, 64)
	if sinceSeq < 0 {
		sinceSeq = 0
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))

	// Conditional ETag check for caught-up clients: avoids JSON serialization & body transfer (304 Not Modified).
	// Includes config.Version so server upgrades always invalidate the ETag and refresh server_version immediately.
	if inm := strings.TrimSpace(r.Header.Get("If-None-Match")); inm != "" && sinceSeq > 0 {
		currentSeq, err := s.syncSvc.CurrentSeq(r.Context(), claims.Sub)
		if err == nil && sinceSeq == currentSeq {
			etag := syncETag(s.store.InstanceID, config.Version, currentSeq)
			if etagMatches(inm, etag) {
				w.Header().Set("ETag", etag)
				w.WriteHeader(http.StatusNotModified)
				return
			}
		}
	}

	resp, err := s.syncSvc.Pull(r.Context(), claims.Sub, sinceSeq, limit)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "SYNC_PULL_FAILED", "failed to pull changes")
		return
	}
	if !resp.HasMore {
		w.Header().Set("ETag", syncETag(resp.InstanceID, resp.ServerVersion, resp.CurrentSeq))
	}
	writeJSON(w, http.StatusOK, resp)
}

func syncETag(instanceID, serverVersion string, seq int64) string {
	return fmt.Sprintf(`W/"%s:%s:%d"`, instanceID, serverVersion, seq)
}

func etagMatches(ifNoneMatch, etag string) bool {
	if ifNoneMatch == "*" {
		return true
	}
	for _, candidate := range strings.Split(ifNoneMatch, ",") {
		if strings.TrimSpace(candidate) == etag {
			return true
		}
	}
	return false
}

func (s *Server) handleSyncPush(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req model.SyncPushRequest
	if err := decodeJSON(w, r, s.cfg.MaxSyncBodyBytes, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	resp, err := s.syncSvc.Push(r.Context(), claims.Sub, req)
	if err != nil {
		if errors.Is(err, kluddrasync.ErrInvalidInput) {
			writeError(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "SYNC_PUSH_FAILED", "failed to push changes")
		return
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleListNotes(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	includeTrashed := r.URL.Query().Get("include_trashed") == "true"
	notes, err := s.syncSvc.ListNotes(r.Context(), claims.Sub, includeTrashed)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to list notes")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"notes": notes})
}

func (s *Server) handleCreateNote(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req struct {
		ID         string `json:"id"`
		Title      string `json:"title"`
		Body       string `json:"body"`
		Color      string `json:"color"`
		IsPinned   bool   `json:"is_pinned"`
		IsReadOnly bool   `json:"is_read_only"`
	}
	if err := decodeJSON(w, r, int64(s.cfg.MaxNoteBodyBytes+4096), &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	note, err := s.syncSvc.CreateNote(r.Context(), claims.Sub, req.ID, req.Title, req.Body, req.Color, req.IsPinned, req.IsReadOnly)
	if err != nil {
		if errors.Is(err, kluddrasync.ErrInvalidInput) {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to create note")
		return
	}
	writeJSON(w, http.StatusCreated, note)
}

func (s *Server) handleGetNote(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	note, err := s.syncSvc.GetNote(r.Context(), claims.Sub, r.PathValue("id"))
	if err != nil {
		if errors.Is(err, kluddrasync.ErrNotFound) {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "note not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to fetch note")
		return
	}
	writeJSON(w, http.StatusOK, note)
}

func (s *Server) handleUpdateNote(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req struct {
		Title    *string `json:"title"`
		Body     *string `json:"body"`
		Color    *string `json:"color"`
		IsPinned *bool   `json:"is_pinned"`
	}
	if err := decodeJSON(w, r, int64(s.cfg.MaxNoteBodyBytes+4096), &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	note, err := s.syncSvc.UpdateNote(r.Context(), claims.Sub, r.PathValue("id"), req.Title, req.Body, req.Color, req.IsPinned)
	if err != nil {
		switch {
		case errors.Is(err, kluddrasync.ErrNotFound):
			writeError(w, http.StatusNotFound, "NOT_FOUND", "note not found")
		case errors.Is(err, kluddrasync.ErrNoteReadOnly):
			writeError(w, http.StatusLocked, "NOTE_READ_ONLY", "note is write-protected; unlock before editing")
		case errors.Is(err, kluddrasync.ErrInvalidInput):
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update note")
		}
		return
	}
	writeJSON(w, http.StatusOK, note)
}

func (s *Server) handleSetNoteLock(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req struct {
		IsReadOnly bool `json:"is_read_only"`
	}
	if err := decodeJSON(w, r, 4096, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	note, err := s.syncSvc.SetNoteReadOnly(r.Context(), claims.Sub, r.PathValue("id"), req.IsReadOnly)
	if err != nil {
		if errors.Is(err, kluddrasync.ErrNotFound) {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "note not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update lock state")
		return
	}
	writeJSON(w, http.StatusOK, note)
}

func (s *Server) handleDeleteNote(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	permanent := r.URL.Query().Get("permanent") == "true"
	if err := s.syncSvc.DeleteNote(r.Context(), claims.Sub, r.PathValue("id"), permanent); err != nil {
		if errors.Is(err, kluddrasync.ErrNotFound) {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "note not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to delete note")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListShoppingItems(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	items, err := s.syncSvc.ListShoppingItems(r.Context(), claims.Sub)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to list shopping items")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleCreateShoppingItem(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req struct {
		ID        string `json:"id"`
		Text      string `json:"text"`
		IsChecked bool   `json:"is_checked"`
		SortOrder string `json:"sort_order"`
	}
	if err := decodeJSON(w, r, 8192, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	item, err := s.syncSvc.UpsertShoppingItem(r.Context(), claims.Sub, req.ID, req.Text, req.IsChecked, req.SortOrder)
	if err != nil {
		if errors.Is(err, kluddrasync.ErrInvalidInput) {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to create shopping item")
		return
	}
	writeJSON(w, http.StatusCreated, item)
}

func (s *Server) handleUpdateShoppingItem(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	var req struct {
		Text      string `json:"text"`
		IsChecked bool   `json:"is_checked"`
		SortOrder string `json:"sort_order"`
	}
	if err := decodeJSON(w, r, 8192, &req); err != nil {
		writeError(w, http.StatusBadRequest, "INVALID_JSON", err.Error())
		return
	}
	item, err := s.syncSvc.UpsertShoppingItem(r.Context(), claims.Sub, r.PathValue("id"), req.Text, req.IsChecked, req.SortOrder)
	if err != nil {
		if errors.Is(err, kluddrasync.ErrInvalidInput) {
			writeError(w, http.StatusBadRequest, "VALIDATION_ERROR", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update shopping item")
		return
	}
	writeJSON(w, http.StatusOK, item)
}

func (s *Server) handleDeleteShoppingItem(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	if err := s.syncSvc.DeleteShoppingItem(r.Context(), claims.Sub, r.PathValue("id")); err != nil {
		if errors.Is(err, kluddrasync.ErrNotFound) {
			writeError(w, http.StatusNotFound, "NOT_FOUND", "shopping item not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to delete shopping item")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	if format == "" {
		format = "json"
	}

	notes, err := s.syncSvc.ListNotes(r.Context(), claims.Sub, true)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "EXPORT_FAILED", "failed to load notes for export")
		return
	}
	items, err := s.syncSvc.ListShoppingItems(r.Context(), claims.Sub)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "EXPORT_FAILED", "failed to load shopping items for export")
		return
	}

	stamp := time.Now().UTC().Format("20060102")
	switch format {
	case "json":
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="kluddra-export-%s.json"`, stamp))
		w.WriteHeader(http.StatusOK)
		if err := export.WriteJSON(w, claims.Username, notes, items); err != nil {
			s.logger.Error("json export stream failed", "err", err)
		}

	case "markdown", "md", "zip":
		w.Header().Set("Content-Type", "application/zip")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="kluddra-notes-%s.zip"`, stamp))
		w.WriteHeader(http.StatusOK)
		if err := export.WriteMarkdownZIP(w, notes, items); err != nil {
			s.logger.Error("markdown zip export stream failed", "err", err)
		}

	default:
		writeError(w, http.StatusBadRequest, "UNSUPPORTED_FORMAT", "format must be 'json' or 'markdown'")
	}
}

func (s *Server) handleAdminBackup(w http.ResponseWriter, r *http.Request) {
	claims := getClaims(r.Context())
	if !claims.IsAdmin {
		writeError(w, http.StatusForbidden, "FORBIDDEN", "administrator privileges required")
		return
	}
	if !s.backupLimiter.Allow("admin_backup") {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "backup rate limit exceeded")
		return
	}
	backupDir := filepath.Join(s.cfg.DataDir, "backups")
	path, err := s.store.Backup(r.Context(), backupDir)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "BACKUP_FAILED", "failed to create database backup")
		return
	}
	_ = db.PruneBackups(backupDir, s.cfg.BackupRetainDays)
	writeJSON(w, http.StatusOK, map[string]string{
		"status": "ok",
		"file":   filepath.Base(path),
	})
}

func (s *Server) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if !strings.HasPrefix(authHeader, "Bearer ") {
			writeError(w, http.StatusUnauthorized, "MISSING_TOKEN", "bearer token required")
			return
		}
		token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		claims, err := s.authSvc.VerifyAccessToken(r.Context(), token)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "INVALID_TOKEN", "invalid or expired access token")
			return
		}
		ctx := context.WithValue(r.Context(), claimsCtxKey{}, claims)
		next(w, r.WithContext(ctx))
	}
}

func getClaims(ctx context.Context) auth.Claims {
	c, _ := ctx.Value(claimsCtxKey{}).(auth.Claims)
	return c
}

func (s *Server) withClientIP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := ClientIP(r, s.cfg.TrustedProxies)
		ctx := context.WithValue(r.Context(), clientIPCtxKey{}, ip)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (s *Server) requestClientIP(r *http.Request) string {
	if ip, ok := r.Context().Value(clientIPCtxKey{}).(string); ok && ip != "" {
		return ip
	}
	return ClientIP(r, s.cfg.TrustedProxies)
}

func (s *Server) allowAuthIPRate(r *http.Request, scope string) bool {
	ip := s.requestClientIP(r)
	return s.authIPLimiter.Allow(ip + "|" + scope)
}

func (s *Server) withGeneralRateLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/v1/health" || !strings.HasPrefix(r.URL.Path, "/api/") {
			next.ServeHTTP(w, r)
			return
		}
		ip := s.requestClientIP(r)
		if !s.apiLimiter.Allow(ip) {
			w.Header().Set("Retry-After", "60")
			writeError(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many requests")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				s.logger.Error("http_panic_recovered", "method", r.Method, "path", r.URL.Path)
				writeError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

const (
	refreshCookieName = "kluddra_refresh"
	webAppCSP         = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)

func wantsCookieAuth(r *http.Request) bool {
	return strings.EqualFold(strings.TrimSpace(r.Header.Get("X-Kluddra-Auth-Mode")), "cookie")
}

func isHTTPSRequest(r *http.Request) bool {
	if r.TLS != nil {
		return true
	}
	proto := strings.TrimSpace(r.Header.Get("X-Forwarded-Proto"))
	if idx := strings.IndexByte(proto, ','); idx >= 0 {
		proto = strings.TrimSpace(proto[:idx])
	}
	return strings.EqualFold(proto, "https")
}

func (s *Server) setRefreshCookie(w http.ResponseWriter, r *http.Request, token string) {
	maxAge := int(s.cfg.RefreshTokenTTL.Seconds())
	if maxAge <= 0 {
		maxAge = 30 * 24 * 3600
	}
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    token,
		Path:     "/api/v1/auth",
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteStrictMode,
		MaxAge:   maxAge,
	})
}

func (s *Server) clearRefreshCookie(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookieName,
		Value:    "",
		Path:     "/api/v1/auth",
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteStrictMode,
		MaxAge:   -1,
	})
}

func (s *Server) withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Permissions-Policy", "interest-cohort=()")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			w.Header().Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
		} else {
			w.Header().Set("Content-Security-Policy", webAppCSP)
			if isHTTPSRequest(r) {
				w.Header().Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
			}
		}
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (sr *statusRecorder) WriteHeader(code int) {
	sr.status = code
	sr.ResponseWriter.WriteHeader(code)
}

func (s *Server) withSafeLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		if r.URL.Path == "/api/v1/health" {
			return
		}
		// Never log Authorization headers, request bodies, passwords, or note contents.
		s.logger.Info("http_request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.status,
			"duration_ms", time.Since(start).Milliseconds(),
			"client_ip", s.requestClientIP(r),
		)
	})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, maxBytes int64, dst any) error {
	ct := strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Type")))
	if ct != "" && !strings.HasPrefix(ct, "application/json") {
		return errors.New("Content-Type must be application/json")
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return errors.New("invalid JSON request body")
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("request body must contain a single JSON object")
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, model.APIError{Code: code, Message: message})
}
