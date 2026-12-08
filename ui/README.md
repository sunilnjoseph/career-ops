# Local career-ops UI (Vite + Express)

This is the personal UI that lived in `web/` before the upstream merge. It was moved
to `ui/` so upstream's official Next.js UI can live in `web/` and both keep working.

## Run

```bash
cd ui
npm run dev:all        # API on :8081 + Vite on :5173 (proxies /api -> :8081)
# or separately:
npm run api            # PORT=8082 npm run api to use another port
npm run dev
```

Upstream's UI (separate): `npm run ui` from the repo root, or `cd web && npm start` -> http://localhost:3000.
Rebuild it after each update: `cd web && npm run build`.

## Notes

- `api/server.js` reads the career-ops files directly (`data/`, `reports/`, `output/`, `cv.md`, ...).
- The Scan "filtered" view reads `skipped_title` / `skipped_location` / `skipped_age` rows that
  upstream's `scan.mjs` writes to `data/scan-history.tsv`; no local scan.mjs patch is needed.
- `legacy/` keeps pre-merge material for reference: the Go dashboard customizations as a patch
  (`go-dashboard-customizations.patch`) and the old CV templates. The live CV template is the
  `sunil` pack in `data/templates/sunil/` (selected by `cv.template: sunil` in `config/profile.yml`).
