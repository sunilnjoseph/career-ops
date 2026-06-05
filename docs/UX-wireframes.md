# UX Wireframes & Geist Mapping

Design system: Vercel Geist (use @geist-ui/react)

Layout
- Navbar: Geist `Navbar` with tabs, central `Input` search, right-side action `Button`s.

Routes
- /cvs
  - Components: `Card` (meta), `Frame` or sanitized HTML preview, `Button`s Generate/Download/Open
- /reports
  - Components: filters (`Select`, `Input`), `Table` list with badges for score/status
- /reports/:id
  - 2-column Grid (2:1)
    - Left: rendered markdown (Blocks A–G), `Badge` for Legitimacy and URL
    - Right: context cards (CV link, PDF, app-row link + status `Select`, small `Textarea` for notes)
- /stories
  - Tag filters (`Tag` toggle), list (`List` / `Table`), detail in `Modal` or page with Copy button

Interactions
- Search: client-side substring for initial iteration
- Markdown rendering: sanitize on server, return HTML
- Status update: POST to /api/reports/:id/status or /api/reports/:id (notes endpoint for annotations)
- Open-in-editor: backend runs `open <path>` on macOS (opt-in)

Assets
- Reuse fonts in `fonts/` and CV template in `templates/cv-template.html`
