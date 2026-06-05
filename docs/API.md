# API Contract (Minimal)

Base: read local repo files (no DB). Dates ISO 8601. Scores numeric (0-5). Paths repo-relative.

GET /api/cv
- 200: {
  name: string,
  summary: string,
  top_skills: string[],
  years_experience: number,
  last_updated: string,
  pdf_available: boolean,
  pdf_url?: string,
  cv_path: string
}

GET /api/reports
- Query: status?, min_score?, q?
- 200: [{ id, number, company, role, date, score, status, tldr, report_path }]

GET /api/reports/:id
- 200: {
  id, number, company, role, date, score, status, tldr,
  url, legitimacy,
  blocks: { A, B, C, D, E, F, G },
  report_path, linked_app_row?, pdf_url?
}

POST /api/reports/:id/notes
- Body: { note: string }
- 200: { ok: true, note_id: string, saved_at: string }
- Notes persisted to `output/notes.json` keyed by report id

GET /api/stories
- Query: tag?, company?, q?
- 200: [{ id, title, tags, company?, summary, story_path }]

GET /api/stories/:id
- 200: { id, title, tags, company?, full_markdown, story_path }

GET /api/metrics (optional)
- 200: {
  totals: { reports: number, with_pdf: number },
  score_distribution: { "0-1": n, "1-2": n, ... },
  by_status: { Evaluated: n, Applied: n, ... }
}

Notes
- `id` is filename-safe slug or report number
- API reads `cv.md`, `reports/`, `interview-prep/story-bank.md`, `data/applications.md`
