package webui

import (
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
)

//go:embed all:dist
var embeddedFS embed.FS

// Handler serves the embedded Kluddra Web App / PWA with SPA fallback for client routes
// and explicit Cache-Control headers for fingerprinted assets vs. index.html / sw.js.
func Handler() http.Handler {
	sub, err := fs.Sub(embeddedFS, "dist")
	if err != nil {
		panic("webui: failed to open embedded dist filesystem: " + err.Error())
	}
	fileServer := http.FileServer(http.FS(sub))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}

		cleanPath := path.Clean("/" + r.URL.Path)
		relPath := strings.TrimPrefix(cleanPath, "/")

		// Serve an exact embedded static file if present and not a directory.
		if relPath != "" {
			if info, err := fs.Stat(sub, relPath); err == nil && !info.IsDir() {
				applyStaticCacheHeaders(w, cleanPath)
				fileServer.ServeHTTP(w, r)
				return
			}
			// Do not return index.html for missing static assets under /assets/ or /icons/ or known file extensions.
			if strings.HasPrefix(cleanPath, "/assets/") ||
				strings.HasPrefix(cleanPath, "/icons/") ||
				strings.Contains(path.Base(cleanPath), ".") {
				http.NotFound(w, r)
				return
			}
		}

		// SPA fallback: serve index.html for all client-side routes.
		data, err := fs.ReadFile(sub, "index.html")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		w.WriteHeader(http.StatusOK)
		if r.Method != http.MethodHead {
			_, _ = w.Write(data)
		}
	})
}

func applyStaticCacheHeaders(w http.ResponseWriter, cleanPath string) {
	switch {
	case strings.HasPrefix(cleanPath, "/assets/"):
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	case cleanPath == "/sw.js" || cleanPath == "/manifest.webmanifest" || cleanPath == "/index.html":
		w.Header().Set("Cache-Control", "no-cache")
	default:
		w.Header().Set("Cache-Control", "public, max-age=86400")
	}
}
