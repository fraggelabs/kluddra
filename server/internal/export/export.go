package export

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"strings"
	"time"
	"unicode"

	"github.com/fraggelabs/kluddra/server/internal/config"
	"github.com/fraggelabs/kluddra/server/internal/model"
)

// WriteJSON streams the user's complete notes and shopping list directly to dst as indented JSON
// without buffering the entire serialized bundle in memory.
func WriteJSON(dst io.Writer, username string, notes []model.Note, items []model.ShoppingItem) error {
	bundle := model.ExportBundle{
		FormatVersion: 1,
		ExportedAt:    time.Now().UTC().UnixMilli(),
		ServerVersion: config.Version,
		Username:      username,
		Notes:         notes,
		ShoppingItems: items,
	}
	enc := json.NewEncoder(dst)
	enc.SetIndent("", "  ")
	return enc.Encode(bundle)
}

// BuildJSON serializes the user's complete notes and shopping list into an open JSON bundle.
func BuildJSON(username string, notes []model.Note, items []model.ShoppingItem) ([]byte, error) {
	var buf bytes.Buffer
	if err := WriteJSON(&buf, username, notes, items); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// WriteMarkdownZIP streams all notes as Markdown files plus shopping-list.md directly to dst,
// reusing a single scratch buffer instead of holding the entire archive in RAM.
func WriteMarkdownZIP(dst io.Writer, notes []model.Note, items []model.ShoppingItem) error {
	zw := zip.NewWriter(dst)

	usedNames := make(map[string]int, len(notes))
	var entryBuf bytes.Buffer
	for _, n := range notes {
		folder := "notes"
		if n.TrashedAt != nil {
			folder = "trash"
		}
		base := slugify(n.Title)
		if base == "" {
			suffix := n.ID
			if len(suffix) > 8 {
				suffix = suffix[:8]
			}
			base = "note-" + suffix
		}
		key := folder + "/" + base
		usedNames[key]++
		filename := fmt.Sprintf("%s/%s.md", folder, base)
		if usedNames[key] > 1 {
			filename = fmt.Sprintf("%s/%s-%d.md", folder, base, usedNames[key])
		}

		w, err := zw.Create(filename)
		if err != nil {
			_ = zw.Close()
			return err
		}

		entryBuf.Reset()
		entryBuf.WriteString("---\n")
		entryBuf.WriteString("id: ")
		entryBuf.WriteString(n.ID)
		entryBuf.WriteString("\ncreated_at: ")
		entryBuf.WriteString(time.UnixMilli(n.CreatedAt).UTC().Format(time.RFC3339))
		entryBuf.WriteString("\nupdated_at: ")
		entryBuf.WriteString(time.UnixMilli(n.UpdatedAt).UTC().Format(time.RFC3339))
		entryBuf.WriteString(fmt.Sprintf("\npinned: %t\nread_only: %t\n---\n\n", n.IsPinned, n.IsReadOnly))
		if strings.TrimSpace(n.Title) != "" {
			entryBuf.WriteString("# ")
			entryBuf.WriteString(n.Title)
			entryBuf.WriteString("\n\n")
		}
		entryBuf.WriteString(n.Body)
		if !strings.HasSuffix(n.Body, "\n") {
			entryBuf.WriteByte('\n')
		}
		if _, err := w.Write(entryBuf.Bytes()); err != nil {
			_ = zw.Close()
			return err
		}
	}

	// Dedicated shopping list file
	sw, err := zw.Create("shopping-list.md")
	if err != nil {
		_ = zw.Close()
		return err
	}
	entryBuf.Reset()
	entryBuf.WriteString("# Inköpslista / Shopping List\n\n")
	for _, item := range items {
		if item.IsChecked {
			entryBuf.WriteString("- [x] ")
		} else {
			entryBuf.WriteString("- [ ] ")
		}
		entryBuf.WriteString(item.Text)
		entryBuf.WriteByte('\n')
	}
	if _, err := sw.Write(entryBuf.Bytes()); err != nil {
		_ = zw.Close()
		return err
	}

	return zw.Close()
}

// BuildMarkdownZIP packages all notes as human-readable Markdown files plus shopping-list.md.
func BuildMarkdownZIP(notes []model.Note, items []model.ShoppingItem) ([]byte, error) {
	var buf bytes.Buffer
	if err := WriteMarkdownZIP(&buf, notes, items); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func slugify(s string) string {
	s = strings.TrimSpace(strings.ToLower(s))
	if s == "" {
		return ""
	}
	var b strings.Builder
	lastDash := false
	for _, r := range s {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			lastDash = false
		case !lastDash && b.Len() > 0:
			b.WriteByte('-')
			lastDash = true
		}
		if b.Len() >= 48 {
			break
		}
	}
	return strings.Trim(b.String(), "-")
}
