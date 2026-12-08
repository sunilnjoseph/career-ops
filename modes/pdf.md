# Mode: pdf — ATS-Optimized PDF Generation

## Full pipeline

1. Read `cv.md` as the source of truth
2. Ask the user for the JD if it is not in context (text or URL)
3. Extract 15-20 keywords from the JD
4. Detect JD language → CV language (EN default)
5. Detect company location → paper format:
   - US/Canada → `letter`
   - Rest of the world → `a4`
6. Detect role archetype → adapt framing
7. Rewrite Professional Summary — **HARD LIMIT: 2 sentences max, never more than 3 printed lines.** Inject JD keywords + exit narrative bridge ("Built and sold a business. Now applying systems thinking to [JD domain].") Keep it tight — cut ruthlessly.
8. Select top 3-4 most relevant projects for the job
9. Reorder experience bullets by JD relevance
10. Build competency grid from JD requirements (6-8 keyword phrases)
11. Inject keywords naturally into existing achievements (NEVER invent)
12. Read `templates/cv-template.html`, fill all `{{PLACEHOLDER}}` tokens with personalized content (see Template section below)
13. Read `name` from `config/profile.yml` → normalize to kebab-case lowercase (e.g. "John Doe" → "john-doe") → `{candidate}`
14. Write filled HTML to `output/cv-{candidate}-{company}-{YYYY-MM-DD}.html`
15. Execute: `node generate-pdf.mjs output/cv-{candidate}-{company}-{YYYY-MM-DD}.html output/cv-{candidate}-{company}-{YYYY-MM-DD}.pdf --format={letter|a4}`
16. Report: PDF path, number of pages, keyword coverage %

## Template

Read `templates/cv-template.html` and fill every `{{PLACEHOLDER}}` with the personalized content from the steps above. Write the result to `output/cv-{candidate}-{company}-{YYYY-MM-DD}.html`.

- Page width and margins are controlled by `generate-pdf.mjs` via the `--format` flag (A4 default, letter for US/Canada). Do not set inline width on `.page`.
- `{{PHONE}}` — if `config/profile.yml` has a non-empty `phone`, expand to `<span class="contact-sep">·</span><a href="tel:{phone}">{phone}</a>`; otherwise empty string. **No SVG icons.**
- `{{LOCATION}}` — always empty string. Do not render location in the header.
- `{{PROJECTS_SECTION}}` — full `<section>` HTML block for top 3-4 relevant projects; empty string if no projects
- `{{CERTIFICATIONS_SECTION}}` — full `<section>` HTML block for certifications; empty string if none

## ATS Rules (clean parsing)

- Single-column layout (no sidebars, no parallel columns)
- Standard headers: "Summary", "Core Competencies", "Work Experience", "Education", "Skills", "Certifications", "Projects"
- No text in images/SVGs
- No critical info in PDF headers/footers (ATS ignores them)
- UTF-8, selectable text (not rasterized)
- No nested tables
- Distributed JD keywords: Summary (top 5), first bullet of each role, Skills section

## Section order (optimized "6-second recruiter scan")

1. Header (name, contact line)
2. Professional Summary (2 sentences, keyword-dense)
3. Core Competencies (6-8 keyword phrases)
4. Work Experience (reverse chronological)
5. Projects (top 3-4 most relevant)
6. Education & Certifications
7. Skills (languages + technical)

## Keyword injection strategy (ethical, truth-based)

Examples of legitimate reformulation:
- JD says "RAG pipelines" and CV says "LLM workflows with retrieval" → change to "RAG pipeline design and LLM orchestration workflows"
- JD says "MLOps" and CV says "observability, evals, error handling" → change to "MLOps and observability: evals, error handling, cost monitoring"
- JD says "stakeholder management" and CV says "collaborated with team" → change to "stakeholder management across engineering, operations, and business"

**NEVER add skills that the candidate does not have. Only reword real experience using the exact JD vocabulary.**

## Template HTML placeholders

| Placeholder | Content |
|-------------|-----------|
| `{{LANG}}` | `en` or `es` |
| `{{NAME}}` | Full name (from profile.yml) |
| `{{EMAIL}}` | Email (from profile.yml) |
| `{{PHONE}}` | Full phone block with separator, or empty string — see Template section |
| `{{LINKEDIN_URL}}` | LinkedIn URL (from profile.yml) |
| `{{LINKEDIN_DISPLAY}}` | LinkedIn display text (from profile.yml) |
| `{{PORTFOLIO_URL}}` | Portfolio URL (from profile.yml, append `/es` for Spanish) |
| `{{PORTFOLIO_DISPLAY}}` | Portfolio display text (from profile.yml) |
| `{{LOCATION}}` | Location block with separator, or empty string — see Template section |
| `{{SECTION_SUMMARY}}` | `Summary` |
| `{{SUMMARY_TEXT}}` | Personalized summary — **HARD LIMIT: 2 sentences. 3 printed lines maximum. No exceptions.** |
| `{{SECTION_COMPETENCIES}}` | `Core Competencies` |
| `{{COMPETENCIES}}` | Dot-separated plain text: `Keyword One · Keyword Two · Keyword Three` (6-8 terms, no HTML tags) |
| `{{SECTION_EXPERIENCE}}` | `Work Experience` |
| `{{EXPERIENCE}}` | HTML for each job — **ALWAYS use this exact two-row structure, no exceptions:** `<div class="two-col"><div class="left designation">{Title}</div><div class="right">{Date}</div></div><div class="gap-sm"></div><div class="two-col"><div class="left company"><a href="{CompanyURL}" target="_blank">{Company}</a></div><div class="right">{Location}</div></div><div class="gap-md"></div><ul class="highlights">...</ul><div class="gap-lg"></div>` |
| `{{PROJECTS_SECTION}}` | Full `<section>` block for top 3-4 projects, or empty string |
| `{{SECTION_EDUCATION}}` | `Education` |
| `{{EDUCATION}}` | Education HTML |
| `{{CERTIFICATIONS_SECTION}}` | Full `<section>` block for certifications, or empty string |
| `{{SECTION_SKILLS}}` | `Skills` |
| `{{SKILLS}}` | Skills HTML |

## Canva CV Generation (optional)

If `config/profile.yml` has `cv.canva_resume_design_id` set, offer the user a choice before generating:
- **"HTML/PDF (fast, ATS-optimized)"** — existing flow above
- **"Canva CV (visual, design-preserving)"** — new flow below

If the user has no `cv.canva_resume_design_id`, skip this prompt and use the HTML/PDF flow.

### Canva workflow

#### Step 1 — Duplicate the base design

a. `export-design` the base design (using `cv.canva_resume_design_id`) as PDF → get download URL
b. `import-design-from-url` using that download URL → creates a new editable design (the duplicate)
c. Note the new `design_id` for the duplicate

#### Step 2 — Read the design structure

a. `get-design-content` on the new design → returns all text elements (richtexts) with their content
b. Map text elements to CV sections by content matching:
   - Look for the candidate's name → header section
   - Look for "Summary" or "Professional Summary" → summary section
   - Look for company names from cv.md → experience sections
   - Look for degree/school names → education section
   - Look for skill keywords → skills section
c. If mapping fails, show the user what was found and ask for guidance

#### Step 3 — Generate tailored content

Same content generation as the HTML flow (Steps 1-11 above):
- Rewrite Professional Summary with JD keywords + exit narrative
- Reorder experience bullets by JD relevance
- Select top competencies from JD requirements
- Inject keywords naturally (NEVER invent)

**IMPORTANT — Character budget rule:** Each replacement text MUST be approximately the same length as the original text it replaces (within ±15% character count). If tailored content is longer, condense it. The Canva design has fixed-size text boxes — longer text causes overlapping with adjacent elements. Count the characters in each original element from Step 2 and enforce this budget when generating replacements.

#### Step 4 — Apply edits

a. `start-editing-transaction` on the duplicate design
b. `perform-editing-operations` with `find_and_replace_text` for each section:
   - Replace summary text with tailored summary
   - Replace each experience bullet with reordered/rewritten bullets
   - Replace competency/skills text with JD-matched terms
   - Replace project descriptions with top relevant projects
c. **Reflow layout after text replacement:**
   After applying all text replacements, the text boxes auto-resize but neighboring elements stay in place. This causes uneven spacing between work experience sections. Fix this:
   1. Read the updated element positions and dimensions from the `perform-editing-operations` response
   2. For each work experience section (top to bottom), calculate where the bullets text box ends: `end_y = top + height`
   3. The next section's header should start at `end_y + consistent_gap` (use the original gap from the template, typically ~30px)
   4. Use `position_element` to move the next section's date, company name, role title, and bullets elements to maintain even spacing
   5. Repeat for all work experience sections
d. **Verify layout before commit:**
   - `get-design-thumbnail` with the transaction_id and page_index=1
   - Visually inspect the thumbnail for: text overlapping, uneven spacing, text cut off, text too small
   - If issues remain, adjust with `position_element`, `resize_element`, or `format_text`
   - Repeat until layout is clean
e. Show the user the final preview and ask for approval
f. `commit-editing-transaction` to save (ONLY after user approval)

#### Step 5 — Export and download PDF

a. `export-design` the duplicate as PDF (format: a4 or letter based on JD location)
b. **IMMEDIATELY** download the PDF using Bash:
   ```bash
   curl -sL -o "output/cv-{candidate}-{company}-canva-{YYYY-MM-DD}.pdf" "{download_url}"
   ```
   The export URL is a pre-signed S3 link that expires in ~2 hours. Download it right away.
c. Verify the download:
   ```bash
   file output/cv-{candidate}-{company}-canva-{YYYY-MM-DD}.pdf
   ```
   Must show "PDF document". If it shows XML or HTML, the URL expired — re-export and retry.
d. Report: PDF path, file size, Canva design URL (for manual tweaking)

#### Error handling

- If `import-design-from-url` fails → fall back to HTML/PDF pipeline with message
- If text elements can't be mapped → warn user, show what was found, ask for manual mapping
- If `find_and_replace_text` finds no matches → try broader substring matching
- Always provide the Canva design URL so the user can edit manually if auto-edit fails

## Post-generation

Update tracker if the job is already registered: change PDF from ❌ to ✅.
