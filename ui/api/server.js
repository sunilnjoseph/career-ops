import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const port = Number(process.env.PORT) || 8081

app.use(express.json())
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  next()
})

// ── Pipeline job runner ───────────────────────────────────────────────────────

const jobs = new Map() // jobId → { lines, done, exitCode, proc, startedAt }

// Purge completed jobs older than 30 minutes
setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000
  for (const [id, job] of jobs) {
    if (job.done && job.startedAt < cutoff) jobs.delete(id)
  }
}, 5 * 60 * 1000)

async function getRepoRoot() {
  let cur = path.resolve(__dirname)
  for (let i = 0; i < 4; i += 1) {
    const candidate = path.join(cur, 'cv.md')
    try {
      await fs.access(candidate)
      return cur
    } catch {
      cur = path.join(cur, '..')
    }
  }
  return path.resolve(__dirname, '..', '..')
}

// Parse the markdown table in applications.md into structured objects.
function parseApplicationsTable(raw) {
  const lines = raw.split('\n')
  let headerFound = false
  let separatorFound = false
  const apps = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue

    if (!headerFound) {
      headerFound = true
      continue
    }
    if (!separatorFound) {
      separatorFound = true
      continue
    }

    const cells = trimmed
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map(c => c.trim())

    if (cells.length < 8) continue

    const [num, date, company, role, score, status, pdf, report, ...notesParts] = cells
    const notes = notesParts.join('|').trim()

    const scoreMatch = score.match(/(\d+\.?\d*)\/5/)
    const scoreNum = scoreMatch ? parseFloat(scoreMatch[1]) : null

    const reportLinkMatch = report.match(/\[([^\]]+)\]\(([^)]+)\)/)
    const rawPath = reportLinkMatch ? reportLinkMatch[2] : null
    const reportPath = rawPath ? rawPath.replace(/^\.\.\//, '') : null
    const reportId = reportPath ? path.basename(reportPath, '.md') : null

    apps.push({
      number: parseInt(num) || null,
      date: date || '',
      company: company || '',
      role: role || '',
      score: scoreNum,
      score_raw: score || '',
      status: status || '',
      pdf: (pdf || '').includes('✅'),
      report_path: reportPath,
      report_id: reportId,
      notes: notes || '',
    })
  }

  return apps
}

// Pull key metadata fields out of a report markdown file.
function extractReportMeta(markdown) {
  const meta = { score: null, url: null, legitimacy: null, company: null, role: null, tldr: null, archetype: null, pdf: null }

  // H1: "# Evaluation: Company — Role"
  const titleMatch = markdown.match(/^#\s+Evaluation:\s+(.+?)\s+[—–-]+\s+(.+)$/m)
  if (titleMatch) {
    meta.company = titleMatch[1].trim()
    meta.role = titleMatch[2].trim()
  }

  // **Score:** 4.3/5
  const scoreMatch = markdown.match(/\*\*Score:\*\*\s*(\d+\.?\d*)/)
  if (scoreMatch) meta.score = parseFloat(scoreMatch[1])

  // **URL:** https://...
  const urlMatch = markdown.match(/\*\*URL:\*\*\s*(\S+)/)
  if (urlMatch) meta.url = urlMatch[1]

  // **Legitimacy:** Tier-1
  const legitMatch = markdown.match(/\*\*Legitimacy:\*\*\s*(.+)/)
  if (legitMatch) meta.legitimacy = legitMatch[1].trim()

  // **PDF:** output/cv-sunil-nakka-company-2026-01-01.pdf
  const pdfMatch = markdown.match(/\*\*PDF:\*\*\s*(\S+)/)
  if (pdfMatch) meta.pdf = pdfMatch[1].trim()

  // Machine Summary YAML block
  const machineMatch = markdown.match(/##\s+Machine Summary[\s\S]*?```ya?ml\s*([\s\S]*?)```/)
  if (machineMatch) {
    const yaml = machineMatch[1]
    const yamlScore = yaml.match(/score:\s*(\d+\.?\d*)/)
    if (yamlScore && !meta.score) meta.score = parseFloat(yamlScore[1])
    const tldrMatch = yaml.match(/tldr:\s*"?([^"\n]+)"?/)
    if (tldrMatch) meta.tldr = tldrMatch[1].trim()
    const archMatch = yaml.match(/archetype:\s*"?([^"\n]+)"?/)
    if (archMatch) meta.archetype = archMatch[1].trim()
  }

  return meta
}

// ── Applications ────────────────────────────────────────────────────────────

app.get('/api/applications', async (req, res) => {
  const repo = await getRepoRoot()
  const file = path.join(repo, 'data', 'applications.md')
  try {
    const raw = await fs.readFile(file, 'utf8')
    return res.json(parseApplicationsTable(raw))
  } catch {
    return res.json([])
  }
})

app.patch('/api/applications/:number', async (req, res) => {
  const num = parseInt(req.params.number)
  const { status, notes } = req.body
  if (!status) return res.status(400).json({ error: 'status required' })

  const repo = await getRepoRoot()
  const file = path.join(repo, 'data', 'applications.md')
  try {
    const raw = await fs.readFile(file, 'utf8')
    const lines = raw.split('\n')
    let updated = false
    const newLines = lines.map(line => {
      const trimmed = line.trim()
      if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return line
      const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
      if (cells.length < 8) return line
      const rowNum = parseInt(cells[0])
      if (rowNum !== num) return line
      // cells: [num, date, company, role, score, status, pdf, report, ...notes]
      cells[5] = status
      if (notes !== undefined) {
        // notes is everything after column 8
        cells.splice(8, cells.length - 8, notes)
      }
      updated = true
      return '| ' + cells.join(' | ') + ' |'
    })
    if (!updated) return res.status(404).json({ error: `application #${num} not found` })
    await fs.writeFile(file, newLines.join('\n'), 'utf8')
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// ── Reports ─────────────────────────────────────────────────────────────────

app.get('/api/reports', async (req, res) => {
  const repo = await getRepoRoot()
  const folder = path.join(repo, 'reports')

  // Load applications for enrichment
  let appsByReportId = {}
  try {
    const appsRaw = await fs.readFile(path.join(repo, 'data', 'applications.md'), 'utf8')
    for (const a of parseApplicationsTable(appsRaw)) {
      if (a.report_id) appsByReportId[a.report_id] = a
    }
  } catch { /* ignore */ }

  try {
    const entries = await fs.readdir(folder, { withFileTypes: true })
    const reports = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue
      const id = entry.name.replace(/\.md$/, '')
      const filePath = path.join(folder, entry.name)
      const raw = await fs.readFile(filePath, 'utf8')
      const meta = extractReportMeta(raw)
      const app = appsByReportId[id] || {}
      reports.push({
        id,
        company: meta.company || app.company || id,
        role: meta.role || app.role || '',
        date: app.date || (await fs.stat(filePath)).mtime.toISOString(),
        score: meta.score || app.score || null,
        status: app.status || '',
        legitimacy: meta.legitimacy,
        tldr: meta.tldr || '',
        archetype: meta.archetype || '',
        url: meta.url,
        report_path: path.join('reports', entry.name),
        pdf: app.pdf || false,
        notes: app.notes || '',
      })
    }
    reports.sort((a, b) => (b.date > a.date ? 1 : -1))

    // Prepend in-progress evaluations as placeholder entries
    for (const [jobId, job] of jobs) {
      if (job.done) continue
      const preview = job.input || ''
      const urlMatch = preview.match(/https?:\/\/\S+/)
      reports.unshift({
        id: jobId,
        company: 'Evaluating…',
        role: urlMatch ? urlMatch[0] : preview.slice(0, 80),
        date: new Date(job.startedAt).toISOString(),
        score: null,
        status: 'evaluating',
        evaluating: true,
        jobId,
      })
    }

    return res.json(reports)
  } catch {
    return res.json([])
  }
})

app.get('/api/reports/:id', async (req, res) => {
  const repo = await getRepoRoot()
  const id = req.params.id
  const file = path.join(repo, 'reports', `${id}.md`)
  try {
    const raw = await fs.readFile(file, 'utf8')
    const meta = extractReportMeta(raw)

    let appData = {}
    try {
      const appsRaw = await fs.readFile(path.join(repo, 'data', 'applications.md'), 'utf8')
      const apps = parseApplicationsTable(appsRaw)
      appData = apps.find(a => a.report_id === id) || {}
    } catch { /* ignore */ }

    return res.json({
      id,
      full_markdown: raw,
      report_path: path.join('reports', `${id}.md`),
      company: meta.company || appData.company || id,
      role: meta.role || appData.role || '',
      score: meta.score || appData.score || null,
      status: appData.status || '',
      url: meta.url,
      legitimacy: meta.legitimacy,
      tldr: meta.tldr,
      date: appData.date || (await fs.stat(file)).mtime.toISOString(),
    })
  } catch {
    return res.status(404).json({ error: 'report not found' })
  }
})

// ── CV ───────────────────────────────────────────────────────────────────────

app.get('/api/cv', async (req, res) => {
  const repo = await getRepoRoot()
  const file = path.join(repo, 'cv.md')
  try {
    const raw = await fs.readFile(file, 'utf8')
    const stat = await fs.stat(file)
    return res.json({
      full_markdown: raw,
      last_updated: stat.mtime.toISOString(),
      cv_path: 'cv.md',
    })
  } catch {
    return res.status(500).json({ error: 'cv.md not found' })
  }
})

// ── Profile ──────────────────────────────────────────────────────────────────

app.get('/api/profile', async (req, res) => {
  const repo = await getRepoRoot()
  const file = path.join(repo, 'modes', '_profile.md')
  try {
    const raw = await fs.readFile(file, 'utf8')
    return res.json({ markdown: raw })
  } catch {
    return res.status(404).json({ error: 'Profile not found' })
  }
})

// ── Resumes ───────────────────────────────────────────────────────────────────

app.get('/api/resumes', async (req, res) => {
  const repo = await getRepoRoot()
  const folder = path.join(repo, 'output')

  let apps = []
  try {
    const appsRaw = await fs.readFile(path.join(repo, 'data', 'applications.md'), 'utf8')
    apps = parseApplicationsTable(appsRaw)
  } catch { /* ignore */ }

  // Primary match: each report's own **PDF:** header names its resume file
  // explicitly, so read every report and index its declared filename (in all
  // extensions) → report id. This is authoritative and survives cases where
  // the applications.md company name (e.g. a redacted "Confidential (Recruiter)")
  // diverges from the slug baked into the resume filename.
  const filenameToReportId = {}
  const reportIdToCompany = {}
  try {
    const reportFiles = await fs.readdir(path.join(repo, 'reports'))
    for (const rf of reportFiles) {
      if (!rf.endsWith('.md')) continue
      const rid = rf.replace(/\.md$/, '')
      try {
        const rraw = await fs.readFile(path.join(repo, 'reports', rf), 'utf8')
        const rmeta = extractReportMeta(rraw)
        if (rmeta.company) reportIdToCompany[rid] = rmeta.company
        if (rmeta.pdf) {
          const base = path.basename(rmeta.pdf).toLowerCase()
          const stem = base.replace(/\.[^.]+$/, '')
          for (const ext of ['.pdf', '.html', '.tex']) {
            filenameToReportId[`${stem}${ext}`] = rid
          }
        }
      } catch { /* skip unreadable report */ }
    }
  } catch { /* ignore */ }

  try {
    const entries = await fs.readdir(folder, { withFileTypes: true })
    const resumes = []
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue
      const ext = path.extname(entry.name).toLowerCase()
      if (!['.pdf', '.html', '.tex'].includes(ext)) continue
      const filePath = path.join(folder, entry.name)
      const stat = await fs.stat(filePath)
      const nameLower = entry.name.toLowerCase()

      let reportId = filenameToReportId[nameLower] || null
      let company = reportId ? (reportIdToCompany[reportId] || null) : null

      // Fallback: match resume to an application by company slug in filename
      if (!reportId) {
        for (const app of apps) {
          const slug = app.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
          if (slug && nameLower.includes(slug)) {
            reportId = app.report_id || null
            company = app.company || null
            break
          }
        }
      }

      resumes.push({
        id: entry.name,
        name: entry.name,
        ext: ext.slice(1).toUpperCase(),
        size: stat.size,
        modified: stat.mtime.toISOString(),
        company,
        report_id: reportId,
      })
    }
    resumes.sort((a, b) => (b.modified > a.modified ? 1 : -1))
    return res.json(resumes)
  } catch {
    return res.json([])
  }
})

// Serve output files (for PDF download/open)
app.get('/api/output/:filename', async (req, res) => {
  const repo = await getRepoRoot()
  const filename = path.basename(req.params.filename) // strip any path traversal
  const filePath = path.join(repo, 'output', filename)
  try {
    await fs.access(filePath)
    res.download(filePath)
  } catch {
    res.status(404).json({ error: 'File not found' })
  }
})

// Serve output files inline (for in-browser preview)
app.get('/api/preview/:filename', async (req, res) => {
  const repo = await getRepoRoot()
  const filename = path.basename(req.params.filename)
  const filePath = path.join(repo, 'output', filename)
  try {
    await fs.access(filePath)
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
    res.sendFile(filePath)
  } catch {
    res.status(404).json({ error: 'File not found' })
  }
})

// ── Resume editing ────────────────────────────────────────────────────────────

app.get('/api/resumes/:filename/content', async (req, res) => {
  const repo = await getRepoRoot()
  const filename = path.basename(req.params.filename)
  if (!filename.endsWith('.html')) return res.status(400).json({ error: 'only .html files are editable' })
  const filePath = path.join(repo, 'output', filename)
  try {
    const content = await fs.readFile(filePath, 'utf8')
    const stat = await fs.stat(filePath)
    return res.json({ content, filename, size: stat.size, modified: stat.mtime.toISOString() })
  } catch {
    return res.status(404).json({ error: 'File not found' })
  }
})

app.put('/api/resumes/:filename/content', async (req, res) => {
  const repo = await getRepoRoot()
  const filename = path.basename(req.params.filename)
  if (!filename.endsWith('.html')) return res.status(400).json({ error: 'only .html files are editable' })
  const { content } = req.body
  if (typeof content !== 'string') return res.status(400).json({ error: 'content required' })
  const filePath = path.join(repo, 'output', filename)
  try { await fs.access(filePath) } catch { return res.status(404).json({ error: 'File not found' }) }
  try {
    await fs.writeFile(filePath, content, 'utf8')
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

app.post('/api/resumes/:filename/export-pdf', async (req, res) => {
  const repo = await getRepoRoot()
  const filename = path.basename(req.params.filename)
  if (!filename.endsWith('.html')) return res.status(400).json({ error: 'only .html files are exportable' })
  const htmlPath = path.join(repo, 'output', filename)
  const pdfFilename = filename.replace(/\.html$/, '.pdf')
  try { await fs.access(htmlPath) } catch { return res.status(404).json({ error: 'HTML file not found' }) }

  const jobId = randomUUID()
  const lines = []
  const proc = spawn('node', ['generate-pdf.mjs', `output/${filename}`, `output/${pdfFilename}`], {
    cwd: repo,
    env: { ...process.env },
  })
  const job = { lines, done: false, exitCode: null, proc, startedAt: Date.now(), usageData: null }
  jobs.set(jobId, job)
  proc.stdout.on('data', chunk => lines.push({ type: 'out', text: chunk.toString() }))
  proc.stderr.on('data', chunk => lines.push({ type: 'err', text: chunk.toString() }))
  proc.on('close', code => {
    job.done = true
    job.exitCode = code
    lines.push({ type: 'done', exitCode: code, pdfFile: pdfFilename })
  })
  proc.on('error', err => {
    job.done = true
    job.exitCode = 1
    lines.push({ type: 'err', text: `Failed: ${err.message}\n` })
    lines.push({ type: 'done', exitCode: 1 })
  })
  return res.json({ jobId, pdfFile: pdfFilename })
})

// ── CV save ──────────────────────────────────────────────────────────────────

app.put('/api/cv', async (req, res) => {
  const repo = await getRepoRoot()
  const { content } = req.body
  if (typeof content !== 'string') return res.status(400).json({ error: 'content required' })
  try {
    await fs.writeFile(path.join(repo, 'cv.md'), content, 'utf8')
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// ── Profile save ──────────────────────────────────────────────────────────────

app.put('/api/profile', async (req, res) => {
  const repo = await getRepoRoot()
  const { content } = req.body
  if (typeof content !== 'string') return res.status(400).json({ error: 'content required' })
  try {
    await fs.writeFile(path.join(repo, 'modes', '_profile.md'), content, 'utf8')
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// ── Pipeline runner ───────────────────────────────────────────────────────────

async function appendUsageRecord(repo, record) {
  const usagePath = path.join(repo, 'data', 'usage.json')
  let records = []
  try { records = JSON.parse(await fs.readFile(usagePath, 'utf8')) } catch {}
  records.push(record)
  await fs.writeFile(usagePath, JSON.stringify(records, null, 2), 'utf8')
}

app.post('/api/pipeline/start', async (req, res) => {
  const { input } = req.body
  if (!input?.trim()) return res.status(400).json({ error: 'input required' })

  const repo = await getRepoRoot()
  const jobId = randomUUID()
  const lines = []

  const proc = spawn('claude', ['-p', input.trim(), '--output-format', 'stream-json', '--verbose', '--dangerously-skip-permissions'], {
    cwd: repo,
    env: { ...process.env },
  })

  const job = { lines, done: false, exitCode: null, proc, startedAt: Date.now(), usageData: null, input: input.trim() }
  jobs.set(jobId, job)

  let stdoutBuf = ''
  proc.stdout.on('data', chunk => {
    stdoutBuf += chunk.toString()
    const parts = stdoutBuf.split('\n')
    stdoutBuf = parts.pop()
    for (const raw of parts) {
      if (!raw.trim()) continue
      try {
        const obj = JSON.parse(raw)
        if (obj.type === 'assistant') {
          const blocks = obj.message?.content || []
          const text = blocks.map(b => {
            if (b.type === 'text') return b.text
            if (b.type === 'tool_use') return `\n[${b.name}]\n`
            return ''
          }).join('')
          if (text.trim()) lines.push({ type: 'out', text })
        } else if (obj.type === 'result') {
          const u = obj.usage || {}
          const usageData = {
            cost_usd: obj.cost_usd ?? obj.total_cost_usd ?? null,
            input_tokens: u.input_tokens ?? null,
            output_tokens: u.output_tokens ?? null,
            duration_ms: obj.duration_ms ?? null,
          }
          job.usageData = usageData
          lines.push({ type: 'usage', ...usageData })
        }
        // skip system / user / tool_result events from log
      } catch {
        lines.push({ type: 'out', text: raw + '\n' })
      }
    }
  })

  proc.stderr.on('data', chunk => lines.push({ type: 'err', text: chunk.toString() }))

  proc.on('close', code => {
    job.done = true
    job.exitCode = code
    lines.push({ type: 'done', exitCode: code })
    if (job.usageData) {
      const record = {
        id: jobId,
        date: new Date().toISOString(),
        input_preview: input.trim().slice(0, 120),
        ...job.usageData,
        exit_code: code,
      }
      appendUsageRecord(repo, record).catch(() => {})
    }
  })

  proc.on('error', err => {
    job.done = true
    job.exitCode = 1
    lines.push({ type: 'err', text: `Failed to start claude: ${err.message}\nMake sure the claude CLI is installed and in your PATH.\n` })
    lines.push({ type: 'done', exitCode: 1 })
  })

  return res.json({ jobId })
})

app.get('/api/pipeline/:jobId/stream', (req, res) => {
  const job = jobs.get(req.params.jobId)
  if (!job) return res.status(404).json({ error: 'job not found' })

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  let sent = 0

  const flush = () => {
    while (sent < job.lines.length) {
      const line = job.lines[sent++]
      res.write(`data: ${JSON.stringify(line)}\n\n`)
      if (line.type === 'done') {
        clearInterval(timer)
        res.end()
        return
      }
    }
  }

  const timer = setInterval(flush, 150)
  flush()
  req.on('close', () => clearInterval(timer))
})

app.delete('/api/pipeline/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId)
  if (!job) return res.status(404).json({ error: 'not found' })
  if (!job.done) {
    try { job.proc.kill('SIGTERM') } catch {}
    job.done = true
    job.exitCode = -1
    job.lines.push({ type: 'err', text: 'Stopped by user.\n' })
    job.lines.push({ type: 'done', exitCode: -1 })
  }
  return res.json({ ok: true })
})

// ── CV generation from report ────────────────────────────────────────────────

app.post('/api/reports/:id/generate-cv', async (req, res) => {
  const repo = await getRepoRoot()
  const id = req.params.id
  const file = path.join(repo, 'reports', `${id}.md`)

  let meta = { company: id, role: '', url: '' }
  try {
    const raw = await fs.readFile(file, 'utf8')
    meta = { ...meta, ...extractReportMeta(raw) }
  } catch {
    return res.status(404).json({ error: 'report not found' })
  }

  // Below the 4.0/5 ethical-use threshold (CLAUDE.md), generation only proceeds
  // with an explicit, stated override reason from the user — this headless job
  // has no stdin, so it cannot ask and wait the way an interactive session can.
  const overrideReason = typeof req.body?.overrideReason === 'string' ? req.body.overrideReason.trim() : ''
  if (meta.score != null && meta.score < 4.0 && !overrideReason) {
    return res.status(400).json({ error: 'Score is below 4.0/5 — an override reason is required to generate a CV for this report.' })
  }

  const promptLines = [
    `Generate a tailored PDF resume. Follow these steps in order:`,
    ``,
    `1. Read modes/pdf.md — these are your full generation instructions`,
    `2. Read cv.md — candidate experience source of truth`,
    `3. Read config/profile.yml — candidate name, email, phone, LinkedIn, portfolio`,
    `4. Read reports/${id}.md — role requirements and keyword targets`,
    `5. Read templates/cv-template.html — the EXACT HTML template to fill in`,
    ``,
    `Role context: ${meta.company} — ${meta.role}`,
    meta.url ? `Job URL: ${meta.url}` : null,
    overrideReason
      ? `\nThis report scored ${meta.score}/5, below the 4.0 ethical-use threshold. The user has already reviewed the report and explicitly authorized generation anyway. Stated reason: "${overrideReason}". Proceed directly with generation — do not ask for confirmation again, and do not re-litigate the override decision.`
      : null,
    ``,
    `CRITICAL: Do NOT generate HTML from scratch. You MUST read templates/cv-template.html and fill its {{PLACEHOLDER}} tokens. The output must use Georgia serif font and the clean black-and-white style defined in that template.`,
  ].filter(l => l !== null).join('\n')

  const jobId = randomUUID()
  const lines = []

  const proc = spawn('claude', ['-p', promptLines, '--output-format', 'stream-json', '--verbose', '--dangerously-skip-permissions'], {
    cwd: repo,
    env: { ...process.env },
  })

  const job = { lines, done: false, exitCode: null, proc, startedAt: Date.now(), usageData: null }
  jobs.set(jobId, job)

  let stdoutBuf = ''
  proc.stdout.on('data', chunk => {
    stdoutBuf += chunk.toString()
    const parts = stdoutBuf.split('\n')
    stdoutBuf = parts.pop()
    for (const raw of parts) {
      if (!raw.trim()) continue
      try {
        const obj = JSON.parse(raw)
        if (obj.type === 'assistant') {
          const text = (obj.message?.content || []).map(b => {
            if (b.type === 'text') return b.text
            if (b.type === 'tool_use') return `\n[${b.name}]\n`
            return ''
          }).join('')
          if (text.trim()) lines.push({ type: 'out', text })
        } else if (obj.type === 'result') {
          const u = obj.usage || {}
          const usageData = {
            cost_usd: obj.cost_usd ?? obj.total_cost_usd ?? null,
            input_tokens: u.input_tokens ?? null,
            output_tokens: u.output_tokens ?? null,
            duration_ms: obj.duration_ms ?? null,
          }
          job.usageData = usageData
          lines.push({ type: 'usage', ...usageData })
        }
      } catch {
        lines.push({ type: 'out', text: raw + '\n' })
      }
    }
  })

  proc.stderr.on('data', chunk => lines.push({ type: 'err', text: chunk.toString() }))

  proc.on('close', code => {
    job.done = true
    job.exitCode = code
    lines.push({ type: 'done', exitCode: code })
    if (job.usageData) {
      const record = {
        id: jobId,
        date: new Date().toISOString(),
        input_preview: `CV: ${meta.company} – ${meta.role}`.slice(0, 120),
        ...job.usageData,
        exit_code: code,
      }
      appendUsageRecord(repo, record).catch(() => {})
    }
  })

  proc.on('error', err => {
    job.done = true
    job.exitCode = 1
    lines.push({ type: 'err', text: `Failed to start claude: ${err.message}\n` })
    lines.push({ type: 'done', exitCode: 1 })
  })

  return res.json({ jobId })
})

// ── Pipeline inbox (data/pipeline.md) ────────────────────────────────────────

app.get('/api/pipeline/inbox', async (req, res) => {
  const repo = await getRepoRoot()
  const pipelinePath = path.join(repo, 'data', 'pipeline.md')
  try {
    // Build URL→location index from scan-history.tsv
    const locationByUrl = {}
    try {
      const histRaw = await fs.readFile(path.join(repo, 'data', 'scan-history.tsv'), 'utf8')
      for (const line of histRaw.trim().split('\n').slice(1)) {
        const [url, , , , , , location] = line.split('\t')
        if (url && location) locationByUrl[url.trim()] = location.trim()
      }
    } catch { /* scan-history.tsv may not exist yet */ }

    const raw = await fs.readFile(pipelinePath, 'utf8')
    const pending = []
    const done = []
    for (const line of raw.split('\n')) {
      const m = line.match(/^- \[([ x])\] (https?:\/\/\S+)\s*(?:\|\s*(.+?)\s*(?:\|\s*(.+?)\s*)?)?$/)
      if (!m) continue
      const url = m[2]
      const item = { url, company: m[3] || '', title: m[4] || '', checked: m[1] === 'x', location: locationByUrl[url] || '' }
      if (item.checked) done.push(item)
      else pending.push(item)
    }
    return res.json({ pending, done })
  } catch (err) {
    if (err.code === 'ENOENT') return res.json({ pending: [], done: [] })
    return res.status(500).json({ error: err.message })
  }
})

app.patch('/api/pipeline/inbox/:idx', async (req, res) => {
  const repo = await getRepoRoot()
  const pipelinePath = path.join(repo, 'data', 'pipeline.md')
  const { checked } = req.body
  try {
    let raw = await fs.readFile(pipelinePath, 'utf8')
    const lines = raw.split('\n')
    let pendingIdx = 0
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^- \[ \] (https?:\/\/.+)$/)
      if (!m) continue
      if (pendingIdx === Number(req.params.idx)) {
        lines[i] = lines[i].replace('- [ ] ', checked ? '- [x] ' : '- [ ] ')
        await fs.writeFile(pipelinePath, lines.join('\n'), 'utf8')
        return res.json({ ok: true })
      }
      pendingIdx++
    }
    return res.status(404).json({ error: 'item not found' })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// ── Portals (portals.yml) ────────────────────────────────────────────────────

function parsePortalsYml(raw) {
  const lines = raw.split('\n')
  const result = {
    titleFilter: { positive: [], negative: [], seniorityBoost: [] },
    companies: [],
    queries: [],
    locationFilter: null,
  }

  let section = null
  let subsection = null
  let currentObj = null

  const flushObj = () => {
    if (!currentObj) return
    if (section === 'companies') result.companies.push(currentObj)
    if (section === 'queries') result.queries.push(currentObj)
    currentObj = null
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    // Top-level section transitions
    if (line === 'title_filter:') { flushObj(); section = 'title'; subsection = null; continue }
    if (line === 'tracked_companies:') { flushObj(); section = 'companies'; subsection = null; continue }
    if (line === 'search_queries:') { flushObj(); section = 'queries'; subsection = null; continue }
    if (line === 'location_filter:') {
      flushObj(); section = 'location'
      result.locationFilter = { alwaysAllow: [], allow: [], block: [] }
      subsection = null; continue
    }
    // Unknown top-level key
    if (line.length > 0 && line[0] !== ' ' && !trimmed.startsWith('-')) {
      flushObj(); section = null; continue
    }

    if (section === 'title') {
      if (line.startsWith('  positive:')) { subsection = 'positive'; continue }
      if (line.startsWith('  negative:')) { subsection = 'negative'; continue }
      if (line.startsWith('  seniority_boost:')) { subsection = 'seniority_boost'; continue }
      if (trimmed.startsWith('- ') && subsection) {
        const val = trimmed.slice(2).trim().replace(/^["']|["']$/g, '')
        if (subsection === 'positive') result.titleFilter.positive.push(val)
        else if (subsection === 'negative') result.titleFilter.negative.push(val)
        else if (subsection === 'seniority_boost') result.titleFilter.seniorityBoost.push(val)
      }
    }

    if (section === 'companies') {
      if (trimmed.startsWith('- name:')) {
        flushObj()
        currentObj = {
          name: trimmed.slice(7).trim().replace(/^["']|["']$/g, ''),
          careersUrl: '', api: '', scanMethod: '', notes: '', enabled: false,
        }
        continue
      }
      if (currentObj) {
        if (trimmed.startsWith('careers_url:')) currentObj.careersUrl = trimmed.slice(12).trim()
        else if (trimmed.startsWith('api:')) currentObj.api = trimmed.slice(4).trim()
        else if (trimmed.startsWith('scan_method:')) currentObj.scanMethod = trimmed.slice(12).trim().replace(/^["']|["']$/g, '')
        else if (trimmed.startsWith('notes:')) currentObj.notes = trimmed.slice(6).trim().replace(/^["']|["']$/g, '')
        else if (/^enabled:\s+true/.test(trimmed)) currentObj.enabled = true
        else if (/^enabled:\s+false/.test(trimmed)) currentObj.enabled = false
      }
    }

    if (section === 'queries') {
      if (trimmed.startsWith('- name:')) {
        flushObj()
        currentObj = { name: trimmed.slice(7).trim().replace(/^["']|["']$/g, ''), query: '', enabled: false }
        continue
      }
      if (currentObj) {
        if (trimmed.startsWith('query:')) currentObj.query = trimmed.slice(6).trim().replace(/^['"]|['"]$/g, '')
        else if (/^enabled:\s+true/.test(trimmed)) currentObj.enabled = true
        else if (/^enabled:\s+false/.test(trimmed)) currentObj.enabled = false
      }
    }

    if (section === 'location' && result.locationFilter) {
      if (line.startsWith('  always_allow:')) { subsection = 'always_allow'; continue }
      if (line.startsWith('  allow:')) { subsection = 'allow'; continue }
      if (line.startsWith('  block:')) { subsection = 'block'; continue }
      if (trimmed.startsWith('- ') && subsection) {
        const val = trimmed.slice(2).trim().replace(/^["']|["']$/g, '')
        if (subsection === 'always_allow') result.locationFilter.alwaysAllow.push(val)
        else if (subsection === 'allow') result.locationFilter.allow.push(val)
        else if (subsection === 'block') result.locationFilter.block.push(val)
      }
    }
  }

  flushObj()
  return result
}

async function toggleEnabled(portalsPath, blockName) {
  const raw = await fs.readFile(portalsPath, 'utf8')
  const lines = raw.split('\n')
  const nameMarker = '  - name: ' + blockName
  let inBlock = false

  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].replace(/\s+$/, '')
    if (stripped === nameMarker) { inBlock = true; continue }
    if (!inBlock) continue
    // New list item at same indent level ends the block
    if (lines[i].startsWith('  - ')) break
    // Non-indented non-comment line = new section
    if (lines[i].length > 0 && lines[i][0] !== ' ' && lines[i][0] !== '#') break

    const trimmed = lines[i].trim()
    if (/^enabled:\s+(true|false)/.test(trimmed)) {
      const indent = lines[i].length - lines[i].trimStart().length
      const prefix = ' '.repeat(indent)
      const isTrue = /^enabled:\s+true/.test(trimmed)
      lines[i] = prefix + (isTrue ? 'enabled: false' : 'enabled: true')
      await fs.writeFile(portalsPath, lines.join('\n'), 'utf8')
      return true
    }
  }
  return false
}

app.get('/api/portals', async (req, res) => {
  const repo = await getRepoRoot()
  const portalsPath = path.join(repo, 'portals.yml')
  try {
    const raw = await fs.readFile(portalsPath, 'utf8')
    return res.json(parsePortalsYml(raw))
  } catch (err) {
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'portals.yml not found — copy templates/portals.example.yml to portals.yml to get started' })
    return res.status(500).json({ error: err.message })
  }
})

app.put('/api/portals/toggle', async (req, res) => {
  const { name } = req.body
  if (!name) return res.status(400).json({ error: 'name required' })
  const repo = await getRepoRoot()
  const portalsPath = path.join(repo, 'portals.yml')
  try {
    const found = await toggleEnabled(portalsPath, name)
    if (!found) return res.status(404).json({ error: `entry "${name}" not found in portals.yml` })
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

app.put('/api/portals/save', async (req, res) => {
  const { content } = req.body
  if (typeof content !== 'string') return res.status(400).json({ error: 'content required' })
  const repo = await getRepoRoot()
  try {
    await fs.writeFile(path.join(repo, 'portals.yml'), content, 'utf8')
    return res.json({ ok: true })
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
})

// ── Scan history (data/scan-history.tsv) ─────────────────────────────────────

app.get('/api/scan/history', async (req, res) => {
  const repo = await getRepoRoot()
  const histPath = path.join(repo, 'data', 'scan-history.tsv')
  try {
    const raw = await fs.readFile(histPath, 'utf8')
    const lines = raw.trim().split('\n')
    if (lines.length < 2) return res.json([])
    // header: url first_seen portal title company status location
    const rows = lines.slice(1).map(line => {
      const [url, first_seen, portal, title, company, status, location] = line.split('\t')
      return { url, first_seen, portal, title, company, status, location: location || '' }
    }).filter(r => r.url)
    // newest first
    rows.reverse()
    return res.json(rows)
  } catch (err) {
    if (err.code === 'ENOENT') return res.json([])
    return res.status(500).json({ error: err.message })
  }
})

// ── Scan filtered (rows the scanner rejected, from data/scan-history.tsv) ─────
// Upstream scan.mjs records title/location/age rejections in scan-history.tsv
// with status skipped_title / skipped_location / skipped_age, so no local
// scan.mjs patch is needed.

const FILTERED_STATUSES = new Set(['skipped_title', 'skipped_location', 'skipped_age'])

app.get('/api/scan/filtered', async (req, res) => {
  const repo = await getRepoRoot()
  const historyPath = path.join(repo, 'data', 'scan-history.tsv')
  try {
    const raw = await fs.readFile(historyPath, 'utf8')
    const lines = raw.trim().split('\n')
    if (lines.length < 2) return res.json([])
    const header = lines[0].split('\t')
    const col = name => header.indexOf(name)
    const rows = lines.slice(1).map(line => {
      const f = line.split('\t')
      return {
        url: f[col('url')],
        first_seen: f[col('first_seen')],
        portal: f[col('portal')],
        title: f[col('title')],
        company: f[col('company')],
        status: f[col('status')],
        location: (col('location') >= 0 && f[col('location')]) || '',
      }
    }).filter(r => r.url && FILTERED_STATUSES.has(r.status))
    rows.reverse()
    return res.json(rows)
  } catch (err) {
    if (err.code === 'ENOENT') return res.json([])
    return res.status(500).json({ error: err.message })
  }
})

// ── Scan runner ───────────────────────────────────────────────────────────────

const scans = new Map()

setInterval(() => {
  const cutoff = Date.now() - 30 * 60 * 1000
  for (const [id, job] of scans) {
    if (job.done && job.startedAt < cutoff) scans.delete(id)
  }
}, 5 * 60 * 1000)

app.post('/api/scan/start', async (req, res) => {
  const { mode } = req.body  // 'zero-token' | 'ai' | 'dry-run'
  const repo = await getRepoRoot()
  const jobId = randomUUID()

  let cmd, args
  if (mode === 'zero-token') {
    cmd = 'node'; args = ['scan.mjs']
  } else if (mode === 'dry-run') {
    cmd = 'node'; args = ['scan.mjs', '--dry-run']
  } else if (mode === 'ai') {
    cmd = 'claude'; args = ['-p', '/career-ops scan', '--output-format', 'stream-json', '--verbose', '--dangerously-skip-permissions']
  } else {
    return res.status(400).json({ error: 'mode must be zero-token, ai, or dry-run' })
  }

  const lines = []
  const proc = spawn(cmd, args, { cwd: repo, env: { ...process.env } })
  const job = { lines, done: false, exitCode: null, proc, startedAt: Date.now(), usageData: null }
  scans.set(jobId, job)

  if (mode === 'ai') {
    // stream-json mode: parse structured events from Claude
    let buf = ''
    proc.stdout.on('data', chunk => {
      buf += chunk.toString()
      const parts = buf.split('\n')
      buf = parts.pop()
      for (const part of parts) {
        if (!part.trim()) continue
        let obj
        try { obj = JSON.parse(part) } catch { lines.push({ type: 'out', text: part + '\n' }); continue }
        if (obj.type === 'assistant' && obj.message?.content) {
          for (const block of obj.message.content) {
            if (block.type === 'text' && block.text) lines.push({ type: 'out', text: block.text })
          }
        } else if (obj.type === 'result') {
          const u = obj.usage || {}
          const usageData = {
            cost_usd: obj.cost_usd ?? obj.total_cost_usd ?? null,
            input_tokens: u.input_tokens ?? null,
            output_tokens: u.output_tokens ?? null,
          }
          job.usageData = usageData
          lines.push({ type: 'usage', ...usageData })
        }
      }
    })
  } else {
    proc.stdout.on('data', chunk => lines.push({ type: 'out', text: chunk.toString() }))
  }

  proc.stderr.on('data', chunk => lines.push({ type: 'err', text: chunk.toString() }))
  proc.on('close', async code => {
    job.done = true
    job.exitCode = code
    if (job.usageData) {
      try {
        const repo2 = await getRepoRoot()
        const usagePath = path.join(repo2, 'data', 'usage.json')
        let records = []
        try { records = JSON.parse(await fs.readFile(usagePath, 'utf8')) } catch {}
        records.push({ date: new Date().toISOString(), input_preview: 'AI Scan', ...job.usageData })
        await fs.writeFile(usagePath, JSON.stringify(records, null, 2), 'utf8')
      } catch {}
    }
    lines.push({ type: 'done', exitCode: code })
  })
  proc.on('error', err => {
    job.done = true
    job.exitCode = 1
    lines.push({ type: 'err', text: `Failed to start: ${err.message}\n` })
    lines.push({ type: 'done', exitCode: 1 })
  })

  return res.json({ jobId })
})

app.get('/api/scan/:jobId/stream', (req, res) => {
  const job = scans.get(req.params.jobId)
  if (!job) return res.status(404).json({ error: 'scan job not found' })

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  let sent = 0
  const flush = () => {
    while (sent < job.lines.length) {
      const line = job.lines[sent++]
      res.write(`data: ${JSON.stringify(line)}\n\n`)
      if (line.type === 'done') { clearInterval(timer); res.end(); return }
    }
  }
  const timer = setInterval(flush, 150)
  flush()
  req.on('close', () => clearInterval(timer))
})

app.delete('/api/scan/:jobId', (req, res) => {
  const job = scans.get(req.params.jobId)
  if (!job) return res.status(404).json({ error: 'not found' })
  if (!job.done) {
    try { job.proc.kill('SIGTERM') } catch {}
    job.done = true
    job.exitCode = -1
    job.lines.push({ type: 'err', text: 'Stopped by user.\n' })
    job.lines.push({ type: 'done', exitCode: -1 })
  }
  return res.json({ ok: true })
})

// ── Stories ───────────────────────────────────────────────────────────────────

app.get('/api/stories', async (req, res) => {
  const repo = await getRepoRoot()
  const file = path.join(repo, 'interview-prep', 'story-bank.md')
  try {
    const raw = await fs.readFile(file, 'utf8')
    const parts = raw.split('\n## ')
    const stories = []
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i]
      if (i === 0 && part.trim() === '') continue
      const [titleLine, ...rest] = part.split('\n')
      const title = i === 0
        ? (part.split('\n')[0] || '').trim().replace(/^#+\s*/, '')
        : titleLine.trim()
      const body = rest.join('\n')
      const summary = body.split('\n').map(l => l.trim()).find(l => l.length > 0) || ''
      stories.push({
        id: `story-${i}`,
        title,
        summary,
        story_path: path.join('interview-prep', 'story-bank.md'),
      })
    }
    return res.json(stories)
  } catch {
    return res.json([])
  }
})

app.post('/api/reports/:id/notes', async (req, res) => {
  const repo = await getRepoRoot()
  const id = req.params.id
  const note = req.body.note || ''
  const notesPath = path.join(repo, 'output', 'notes.json')
  const notes = {}
  try {
    const raw = await fs.readFile(notesPath, 'utf8')
    Object.assign(notes, JSON.parse(raw))
  } catch { /* ignore */ }
  notes[id] = notes[id] || []
  notes[id].push({ note, saved_at: new Date().toISOString() })
  await fs.mkdir(path.dirname(notesPath), { recursive: true })
  await fs.writeFile(notesPath, JSON.stringify(notes, null, 2), 'utf8')
  return res.json({ ok: true, note_id: `${Date.now()}`, saved_at: new Date().toISOString() })
})

// ── Usage ─────────────────────────────────────────────────────────────────────

app.get('/api/usage', async (req, res) => {
  const repo = await getRepoRoot()
  const usagePath = path.join(repo, 'data', 'usage.json')
  try {
    const raw = await fs.readFile(usagePath, 'utf8')
    const records = JSON.parse(raw)
    return res.json([...records].reverse())
  } catch {
    return res.json([])
  }
})

app.listen(port, () => {
  console.log(`API server listening on http://localhost:${port}`)
})
