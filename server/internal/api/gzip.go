package api

import (
	"compress/gzip"
	"io"
	"net/http"
	"strings"
	"sync"
)

const gzipMinBytes = 512

var gzipWriterPool = sync.Pool{
	New: func() any {
		w, _ := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
		return w
	},
}

// withGzip transparently compresses JSON API payloads and embedded Web App assets (JS/CSS/HTML/SVG)
// when the client advertises gzip support. Skips tiny payloads (<512 B), 204/304/HEAD responses,
// and already compressed media types (ZIP, PNG, JPEG, WebP, WOFF2).
func (s *Server) withGzip(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodHead || !acceptsGzip(r.Header.Get("Accept-Encoding")) {
			next.ServeHTTP(w, r)
			return
		}

		// Always signal content negotiation to proxies/browsers.
		w.Header().Add("Vary", "Accept-Encoding")
		gw := &gzipResponseWriter{
			ResponseWriter: w,
			status:         http.StatusOK,
		}
		defer gw.Close()
		next.ServeHTTP(gw, r)
	})
}

func acceptsGzip(header string) bool {
	if header == "" {
		return false
	}
	for _, part := range strings.Split(header, ",") {
		part = strings.TrimSpace(strings.ToLower(part))
		if part == "gzip" || strings.HasPrefix(part, "gzip;") {
			if strings.Contains(part, "q=0") && !strings.Contains(part, "q=0.") {
				return false
			}
			return true
		}
	}
	return false
}

func isAlreadyCompressedContentType(ct string) bool {
	ct = strings.ToLower(strings.TrimSpace(ct))
	if idx := strings.IndexByte(ct, ';'); idx >= 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	switch ct {
	case "application/zip",
		"application/gzip",
		"application/octet-stream",
		"image/png",
		"image/jpeg",
		"image/webp",
		"image/avif",
		"image/gif",
		"font/woff",
		"font/woff2":
		return true
	default:
		return false
	}
}

type gzipResponseWriter struct {
	http.ResponseWriter
	status        int
	headerWritten bool
	decided       bool
	useGzip       bool
	buf           []byte
	gz            *gzip.Writer
}

func (g *gzipResponseWriter) WriteHeader(code int) {
	if g.headerWritten {
		return
	}
	g.status = code
	g.headerWritten = true

	if code == http.StatusNoContent || code == http.StatusNotModified || (code >= 100 && code < 200) {
		g.decided = true
		g.useGzip = false
		g.ResponseWriter.WriteHeader(code)
		return
	}
	if g.Header().Get("Content-Encoding") != "" || isAlreadyCompressedContentType(g.Header().Get("Content-Type")) {
		g.decided = true
		g.useGzip = false
		g.ResponseWriter.WriteHeader(code)
	}
}

func (g *gzipResponseWriter) Write(p []byte) (int, error) {
	if !g.headerWritten {
		g.WriteHeader(http.StatusOK)
	}
	if g.decided {
		if g.useGzip {
			return g.gz.Write(p)
		}
		return g.ResponseWriter.Write(p)
	}

	// Buffer up to gzipMinBytes before deciding whether compression pays off.
	g.buf = append(g.buf, p...)
	if len(g.buf) < gzipMinBytes {
		return len(p), nil
	}

	if err := g.startGzip(); err != nil {
		return 0, err
	}
	return len(p), nil
}

func (g *gzipResponseWriter) startGzip() error {
	g.decided = true
	if g.Header().Get("Content-Encoding") != "" || isAlreadyCompressedContentType(g.Header().Get("Content-Type")) {
		g.useGzip = false
		g.ResponseWriter.WriteHeader(g.status)
		if len(g.buf) > 0 {
			_, err := g.ResponseWriter.Write(g.buf)
			g.buf = nil
			return err
		}
		return nil
	}

	g.useGzip = true
	if g.Header().Get("Content-Type") == "" && len(g.buf) > 0 {
		g.Header().Set("Content-Type", http.DetectContentType(g.buf))
	}
	g.Header().Del("Content-Length")
	g.Header().Set("Content-Encoding", "gzip")
	g.ResponseWriter.WriteHeader(g.status)

	gz := gzipWriterPool.Get().(*gzip.Writer)
	gz.Reset(g.ResponseWriter)
	g.gz = gz
	if len(g.buf) > 0 {
		_, err := g.gz.Write(g.buf)
		g.buf = nil
		return err
	}
	return nil
}

func (g *gzipResponseWriter) Close() {
	if g.gz != nil {
		_ = g.gz.Close()
		g.gz.Reset(io.Discard)
		gzipWriterPool.Put(g.gz)
		g.gz = nil
		return
	}
	if !g.decided && g.headerWritten {
		g.decided = true
		g.ResponseWriter.WriteHeader(g.status)
		if len(g.buf) > 0 {
			_, _ = g.ResponseWriter.Write(g.buf)
			g.buf = nil
		}
	}
}
