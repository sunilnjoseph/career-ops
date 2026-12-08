package main

import (
    "encoding/json"
    "io/ioutil"
    "log"
    "net/http"
    "os"
    "path/filepath"
    "strconv"
    "strings"
    "time"
)

func writeJSON(w http.ResponseWriter, v interface{}) {
    w.Header().Set("Content-Type", "application/json")
    // allow local dev CORS
    w.Header().Set("Access-Control-Allow-Origin", "*")
    json.NewEncoder(w).Encode(v)
}

func fileModTime(path string) string {
    if fi, err := os.Stat(path); err == nil {
        return fi.ModTime().UTC().Format(time.RFC3339)
    }
    return ""
}

func extractFirstLine(s string) string {
    s = strings.TrimSpace(s)
    if s == "" {
        return ""
    }
    lines := strings.Split(s, "\n")
    for _, l := range lines {
        l = strings.TrimSpace(l)
        if l != "" {
            return l
        }
    }
    return ""
}

func getRepoRoot() string {
    wd, err := os.Getwd()
    if err != nil {
        return "."
    }
    // assume this file runs from dashboard/api or repo root; try walking up to find cv.md
    // traverse up to 3 levels
    cur := wd
    for i := 0; i < 4; i++ {
        if _, err := os.Stat(filepath.Join(cur, "cv.md")); err == nil {
            return cur
        }
        cur = filepath.Join(cur, "..")
    }
    // fallback to cwd
    return wd
}

func getCV(w http.ResponseWriter, r *http.Request) {
    repo := getRepoRoot()
    path := filepath.Join(repo, "cv.md")
    data, err := ioutil.ReadFile(path)
    if err != nil {
        http.Error(w, "cv.md not found", http.StatusInternalServerError)
        return
    }
    text := string(data)
    parts := strings.SplitN(text, "\n\n", 2)
    summary := ""
    if len(parts) > 0 {
        summary = extractFirstLine(parts[0])
    }
    resp := map[string]interface{}{
        "name":            "",
        "summary":         summary,
        "top_skills":      []string{},
        "years_experience": 0,
        "last_updated":    fileModTime(path),
        "pdf_available":   false,
        "cv_path":         "cv.md",
    }
    writeJSON(w, resp)
}

func listReports(w http.ResponseWriter, r *http.Request) {
    repo := getRepoRoot()
    dir := filepath.Join(repo, "reports")
    ents, err := ioutil.ReadDir(dir)
    if err != nil {
        writeJSON(w, []interface{}{})
        return
    }
    out := []map[string]interface{}{}
    for _, e := range ents {
        if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
            continue
        }
        name := e.Name()
        id := strings.TrimSuffix(name, ".md")
        content, _ := ioutil.ReadFile(filepath.Join(dir, name))
        tldr := extractFirstLine(string(content))
        out = append(out, map[string]interface{}{
            "id":          id,
            "number":      id,
            "company":     id,
            "role":        "",
            "date":        fileModTime(filepath.Join(dir, name)),
            "score":       nil,
            "status":      "",
            "tldr":        tldr,
            "report_path": filepath.Join("reports", name),
        })
    }
    writeJSON(w, out)
}

func getReport(w http.ResponseWriter, r *http.Request) {
    parts := strings.Split(r.URL.Path, "/")
    if len(parts) < 4 {
        http.Error(w, "bad request", http.StatusBadRequest)
        return
    }
    id := parts[3]
    repo := getRepoRoot()
    path := filepath.Join(repo, "reports", id+".md")
    data, err := ioutil.ReadFile(path)
    if err != nil {
        http.Error(w, "report not found", http.StatusNotFound)
        return
    }
    content := string(data)
    resp := map[string]interface{}{
        "id":           id,
        "full_markdown": content,
        "report_path":  filepath.Join("reports", id+".md"),
    }
    writeJSON(w, resp)
}

func listStories(w http.ResponseWriter, r *http.Request) {
    repo := getRepoRoot()
    path := filepath.Join(repo, "interview-prep", "story-bank.md")
    data, err := ioutil.ReadFile(path)
    if err != nil {
        writeJSON(w, []interface{}{})
        return
    }
    text := string(data)
    parts := strings.Split(text, "\n## ")
    out := []map[string]interface{}{}
    for i, p := range parts {
        title := ""
        body := p
        if i == 0 {
            if strings.TrimSpace(p) == "" {
                continue
            }
        } else {
            lines := strings.SplitN(p, "\n", 2)
            title = strings.TrimSpace(lines[0])
            if len(lines) > 1 {
                body = lines[1]
            }
        }
        id := "story-" + strconv.Itoa(i)
        out = append(out, map[string]interface{}{
            "id":         id,
            "title":      title,
            "summary":    extractFirstLine(body),
            "story_path": filepath.Join("interview-prep", "story-bank.md"),
        })
    }
    writeJSON(w, out)
}

func saveNote(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodPost {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    parts := strings.Split(r.URL.Path, "/")
    if len(parts) < 5 {
        http.Error(w, "bad request", http.StatusBadRequest)
        return
    }
    id := parts[3]
    body, err := ioutil.ReadAll(r.Body)
    if err != nil {
        http.Error(w, "bad body", http.StatusBadRequest)
        return
    }
    var payload map[string]string
    if err := json.Unmarshal(body, &payload); err != nil {
        http.Error(w, "bad json", http.StatusBadRequest)
        return
    }
    note := payload["note"]
    repo := getRepoRoot()
    notesPath := filepath.Join(repo, "output", "notes.json")
    notes := map[string][]map[string]string{}
    if b, err := ioutil.ReadFile(notesPath); err == nil {
        _ = json.Unmarshal(b, &notes)
    }
    entry := map[string]string{"note": note, "saved_at": time.Now().UTC().Format(time.RFC3339)}
    notes[id] = append(notes[id], entry)
    if nb, err := json.MarshalIndent(notes, "", "  "); err == nil {
        _ = ioutil.WriteFile(notesPath, nb, 0644)
    }
    resp := map[string]interface{}{"ok": true, "note_id": strconv.FormatInt(time.Now().Unix(), 10), "saved_at": time.Now().UTC().Format(time.RFC3339)}
    writeJSON(w, resp)
}

func main() {
    http.HandleFunc("/api/cv", getCV)
    http.HandleFunc("/api/reports", func(w http.ResponseWriter, r *http.Request) {
        // /api/reports or /api/reports/<id>
        if r.Method == http.MethodGet && r.URL.Path == "/api/reports" {
            listReports(w, r)
            return
        }
        if r.Method == http.MethodPost && strings.HasSuffix(r.URL.Path, "/notes") {
            saveNote(w, r)
            return
        }
        // otherwise GET /api/reports/<id>
        getReport(w, r)
    })
    http.HandleFunc("/api/stories", listStories)

    addr := ":8081"
    log.Printf("API server listening on %s", addr)
    if err := http.ListenAndServe(addr, nil); err != nil {
        log.Fatalf("server error: %v", err)
    }
}
package main

import (
    "encoding/json"
    "io/ioutil"
    "net/http"
    "os"
    "path/filepath"
    "strings"
)

func writeJSON(w http.ResponseWriter, v interface{}) {
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(v)
}

func getCV(w http.ResponseWriter, r *http.Request) {
    data, err := ioutil.ReadFile("../../cv.md")
    if err != nil {
        http.Error(w, "cv.md not found", 500)
        return
    }
    text := string(data)
    lines := strings.SplitN(text, "\n\n", 2)
    summary := ""
    if len(lines) > 0 {
        // first paragraph as summary
        summary = strings.TrimSpace(lines[0])
    }
    resp := map[string]interface{}{
        "name":          "", // optional: parse from top of cv.md if present
        "summary":       summary,
        "top_skills":    []string{},
        "years_experience": 0,
        "last_updated":  fileModTime("../../cv.md"),
        "pdf_available": false,
        "cv_path":       "cv.md",
    }
    writeJSON(w, resp)
}

func fileModTime(path string) string {
    if fi, err := os.Stat(path); err == nil {
        return fi.ModTime().UTC().Format("2006-01-02T15:04:05Z")
    }
    return ""
}

func listReports(w http.ResponseWriter, r *http.Request) {
    dir := "../../reports"
    ents, err := ioutil.ReadDir(dir)
    if err != nil {
        writeJSON(w, []interface{}{})
        return
    }
    out := []map[string]interface{}{}
    for _, e := range ents {
        if e.IsDir() || !strings.HasSuffix(e.Name(), ".md") {
            continue
        }
        name := e.Name()
        id := strings.TrimSuffix(name, ".md")
        content, _ := ioutil.ReadFile(filepath.Join(dir, name))
        tldr := extractFirstLine(string(content))
        out = append(out, map[string]interface{}{
            "id":          id,
            "number":      id,
            "company":     id, // lightweight: user may update to parse properly
            "role":        "",
            "date":        fileModTime(filepath.Join(dir, name)),
            "score":       nil,
            "status":      "",
            "tldr":        tldr,
            "report_path": filepath.Join("reports", name),
        })
    }
    writeJSON(w, out)
}

func extractFirstLine(s string) string {
    s = strings.TrimSpace(s)
    if s == "" {
        return ""
    }
    lines := strings.Split(s, "\n")
    for _, l := range lines {
        l = strings.TrimSpace(l)
        if l != "" {
            return l
        }
    }
    return ""
}

func getReport(w http.ResponseWriter, r *http.Request) {
    // path like /api/reports/<id>
    parts := strings.Split(r.URL.Path, "/")
    if len(parts) < 4 {
        http.Error(w, "bad request", 400)
        return
    }
    id := parts[3]
    path := filepath.Join("../../reports", id+".md")
    data, err := ioutil.ReadFile(path)
    if err != nil {
        http.Error(w, "report not found", 404)
        return
    }
    content := string(data)
    resp := map[string]interface{}{
        "id":          id,
        "full_markdown": content,
        "report_path": path,
    }
    writeJSON(w, resp)
}

func listStories(w http.ResponseWriter, r *http.Request) {
    path := "../../interview-prep/story-bank.md"
    data, err := ioutil.ReadFile(path)
    if err != nil {
        writeJSON(w, []interface{}{})
        return
    }
    text := string(data)
    // naive split on headings "## "
    parts := strings.Split(text, "\n## ")
    out := []map[string]interface{}{}
    for i, p := range parts {
        title := ""
        body := p
        if i == 0 {
            // possibly front-matter or intro; skip if short
            if strings.TrimSpace(p) == "" {
                continue
            }
        } else {
            lines := strings.SplitN(p, "\n", 2)
            title = strings.TrimSpace(lines[0])
            if len(lines) > 1 {
                body = lines[1]
            }
        }
        id := "story-" + strconv.Itoa(i)
        out = append(out, map[string]interface{}{
            "id":        id,
            "title":     title,
            "summary":   extractFirstLine(body),
            "story_path": path,
        })
    }
    writeJSON(w, out)
}

func main() {
    http.HandleFunc("/api/cv", getCV)
    http.HandleFunc("/api/reports", func(w http.ResponseWriter, r *http.Request) {
        if r.Method == http.MethodGet && r.URL.Path == "/api/reports" {
            listReports(w, r); return
        }
        // otherwise /api/reports/<id>
        getReport(w, r)
    })
    http.HandleFunc("/api/stories", listStories)
    http.ListenAndServe(":8081", nil)
}
