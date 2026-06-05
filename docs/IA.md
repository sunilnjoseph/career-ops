# Information Architecture (Focused)

Purpose: Minimal UI showing only CVs, Reports, and Interview Stories.

Global
- Header: search, quick filters (All | CVs | Reports | Stories), Open folder, Generate PDF

CVs View
- Fields: name, TL;DR (first paragraph), top_skills[], years_experience, last_updated (mtime), pdf_available (bool), cv_path
- Actions: Preview (HTML), Download PDF, Generate PDF, Open `cv.md`

Reports View (list + detail)
- List columns: id/number, company, role, date (ISO), score (0-5), status, tldr
- List actions: sort, filter by status/score, open detail
- Detail: rendered Blocks A–G, show URL and Legitimacy, links: report file, linked app row (`data/applications.md`), CV, PDF; notes saved to `output/notes.json`
- Layout: 2-column (content + context)

Stories View
- Fields: id, title, tags[], company?, summary
- Actions: open full story, copy snippet, filter by tag/company

UX rules
- 3 main tabs only (CVs, Reports, Stories)
- No analytics/dashboard unless requested
- Local-only notes; search via client-side substring initially
