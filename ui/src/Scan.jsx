import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Layout from './Layout'

const stripAnsi = str => str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')

// -- Shared styles --

const btnBase = {
  padding: '7px 14px',
  fontSize: '13px',
  fontWeight: 500,
  borderRadius: '6px',
  cursor: 'pointer',
  border: '1px solid #e5e7eb',
  background: '#fff',
  color: '#374151',
}

const btnPrimary = { ...btnBase, background: '#000', color: '#fff', border: '1px solid #000' }

// ── Sub-components ──────────────────────────────────────────────────────────

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      style={{
        width: '32px',
        height: '18px',
        borderRadius: '9px',
        border: 'none',
        background: checked ? '#000' : '#d1d5db',
        position: 'relative',
        cursor: disabled ? 'not-allowed' : 'pointer',
        padding: 0,
        flexShrink: 0,
        transition: 'background 0.15s',
      }}
    >
      <span style={{
        position: 'absolute',
        top: '2px',
        left: checked ? '14px' : '2px',
        width: '14px',
        height: '14px',
        borderRadius: '50%',
        background: '#fff',
        transition: 'left 0.15s',
      }} />
    </button>
  )
}

function ScanModeCard({ title, description, mode, onStart, disabled }) {
  return (
    <button
      onClick={() => onStart(mode)}
      disabled={disabled}
      style={{
        flex: '1 1 200px',
        minWidth: '180px',
        padding: '16px',
        border: '1px solid #eaeaea',
        borderRadius: '8px',
        background: disabled ? '#fafafa' : '#fff',
        textAlign: 'left',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'border-color 0.1s',
      }}
      onMouseEnter={e => { if (!disabled) e.currentTarget.style.borderColor = '#000' }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = '#eaeaea' }}
    >
      <div style={{ fontSize: '13px', fontWeight: 600, color: '#111', marginBottom: '4px' }}>{title}</div>
      <div style={{ fontSize: '12px', color: '#9ca3af' }}>{description}</div>
    </button>
  )
}

function ApiTypeBadge({ company }) {
  if (company.api) {
    const text = company.api.includes('greenhouse') ? 'gh-api'
      : company.api.includes('ashby') ? 'ashby'
      : company.api.includes('lever') ? 'lever'
      : 'api'
    return <span style={{ fontSize: '11px', padding: '1px 5px', borderRadius: '4px', background: '#eff6ff', color: '#1d4ed8', fontWeight: 500 }}>{text}</span>
  }
  if (company.scanMethod === 'websearch') {
    return <span style={{ fontSize: '11px', padding: '1px 5px', borderRadius: '4px', background: '#fef9c3', color: '#854d0e', fontWeight: 500 }}>web-search</span>
  }
  return null
}

// ── Run tab ──────────────────────────────────────────────────────────────────

function RunTab({ scanJob, onStart, onStop, onDismiss, logRef, navigate }) {
  const running = scanJob && !scanJob.done
  const done = scanJob?.done
  const ok = done && scanJob.exitCode === 0
  const stopped = done && scanJob.exitCode === -1
  const failed = done && scanJob.exitCode !== 0 && scanJob.exitCode !== -1
  const usage = scanJob?.usage

  const logText = (scanJob?.lines || [])
    .filter(l => l.type === 'out' || l.type === 'err')
    .map(l => stripAnsi(l.text || ''))
    .join('')

  return (
    <div>
      {/* Action cards */}
      {!running && (
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
          <ScanModeCard
            title="Zero-token scan"
            description="~30s · Greenhouse / Ashby / Lever APIs"
            mode="zero-token"
            onStart={onStart}
            disabled={running}
          />
          <ScanModeCard
            title="AI-powered scan"
            description="Uses Claude · any company format"
            mode="ai"
            onStart={onStart}
            disabled={running}
          />
          <ScanModeCard
            title="Dry run"
            description="Preview only — no pipeline writes"
            mode="dry-run"
            onStart={onStart}
            disabled={running}
          />
        </div>
      )}

      {/* Log panel */}
      {scanJob && (
        <div style={{ border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
          {/* Panel header */}
          <div style={{
            padding: '10px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #eaeaea',
            background: '#fafafa',
          }}>
            <span style={{
              fontSize: '13px',
              fontWeight: 600,
              color: running ? '#111' : ok ? '#047857' : stopped ? '#6b7280' : '#b91c1c',
            }}>
              {running && '● Running scan…'}
              {ok && '✓ Scan complete'}
              {stopped && '◼ Stopped'}
              {failed && '✗ Scan failed'}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {running && (
                <button onClick={onStop} style={btnBase}>Stop</button>
              )}
              {done && (
                <>
                  {ok && (
                    <button
                      onClick={() => navigate('/')}
                      style={{ ...btnPrimary, fontSize: '12px', padding: '5px 12px' }}
                    >
                      View in Pipeline →
                    </button>
                  )}
                  <button onClick={onDismiss} style={btnBase}>Dismiss</button>
                </>
              )}
            </div>
          </div>

          {/* Terminal */}
          <div
            ref={logRef}
            style={{
              background: '#0d1117',
              padding: '16px',
              maxHeight: '360px',
              overflowY: 'auto',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '12px',
              lineHeight: 1.6,
              color: '#e6edf3',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {logText || <span style={{ color: '#6e7681' }}>Waiting for output…</span>}
            {running && <span style={{ color: '#6e7681' }}>▋</span>}
          </div>
        </div>
      )}

      {done && usage && (
        <div style={{ display: 'flex', gap: '8px', marginTop: '10px', alignItems: 'center' }}>
          {usage.cost_usd != null && (
            <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '4px', background: '#f0fdf4', color: '#166534', fontWeight: 500 }}>
              ${usage.cost_usd.toFixed(4)}
            </span>
          )}
          {usage.input_tokens != null && (
            <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '4px', background: '#f3f4f6', color: '#6b7280' }}>
              {usage.input_tokens.toLocaleString()} in
            </span>
          )}
          {usage.output_tokens != null && (
            <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '4px', background: '#f3f4f6', color: '#6b7280' }}>
              {usage.output_tokens.toLocaleString()} out
            </span>
          )}
          <span style={{ fontSize: '11px', color: '#9ca3af' }}>AI scan usage · saved to Usage tab</span>
        </div>
      )}

      {!scanJob && (
        <p style={{ color: '#9ca3af', fontSize: '13px', marginTop: '8px' }}>
          Choose a scan mode above to discover new job openings. Results are written to <code style={{ fontSize: '12px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>data/pipeline.md</code>.
        </p>
      )}
    </div>
  )
}

// ── Config tab ───────────────────────────────────────────────────────────────

function CompaniesTab({ companies, onToggle }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all') // 'all' | 'enabled' | 'disabled'

  const visible = companies.filter(c => {
    const q = search.toLowerCase()
    const matchSearch = !q || c.name.toLowerCase().includes(q) || c.careersUrl.toLowerCase().includes(q)
    const matchFilter = filter === 'all' || (filter === 'enabled' ? c.enabled : !c.enabled)
    return matchSearch && matchFilter
  })

  const enabledCount = companies.filter(c => c.enabled).length

  return (
    <div>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Search companies…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1,
            padding: '7px 10px',
            fontSize: '13px',
            border: '1px solid #eaeaea',
            borderRadius: '6px',
            outline: 'none',
            background: '#fafafa',
            color: '#111',
          }}
        />
        {['all', 'enabled', 'disabled'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              ...btnBase,
              background: filter === f ? '#000' : '#fff',
              color: filter === f ? '#fff' : '#374151',
              border: filter === f ? '1px solid #000' : '1px solid #e5e7eb',
              fontSize: '12px',
              padding: '5px 10px',
            }}
          >
            {f === 'all' ? `All (${companies.length})` : f === 'enabled' ? `On (${enabledCount})` : `Off (${companies.length - enabledCount})`}
          </button>
        ))}
      </div>

      {/* List */}
      <div style={{ border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
        {visible.length === 0 ? (
          <p style={{ padding: '32px', textAlign: 'center', color: '#9ca3af', fontSize: '13px' }}>No companies match</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#fafafa', borderBottom: '1px solid #eaeaea' }}>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', width: '40px' }}>On</th>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Company</th>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>URL</th>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', width: '90px' }}>Method</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c, i) => (
                <tr
                  key={c.name}
                  style={{ borderBottom: i < visible.length - 1 ? '1px solid #f3f4f6' : 'none' }}
                >
                  <td style={{ padding: '10px 14px' }}>
                    <Toggle checked={c.enabled} onChange={() => onToggle(c.name, c.enabled)} />
                  </td>
                  <td style={{ padding: '10px 14px', fontWeight: 500, color: c.enabled ? '#111' : '#9ca3af' }}>
                    {c.name}
                    {c.notes && <span style={{ display: 'block', fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}>{c.notes}</span>}
                  </td>
                  <td style={{ padding: '10px 14px', color: '#6b7280', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <a href={c.careersUrl} target="_blank" rel="noreferrer" style={{ color: '#6b7280', textDecoration: 'none' }}
                      onMouseEnter={e => e.target.style.color = '#111'}
                      onMouseLeave={e => e.target.style.color = '#6b7280'}
                    >
                      {c.careersUrl}
                    </a>
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <ApiTypeBadge company={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function QueriesTab({ queries, onToggle }) {
  const [search, setSearch] = useState('')

  const visible = queries.filter(q => {
    const s = search.toLowerCase()
    return !s || q.name.toLowerCase().includes(s) || q.query.toLowerCase().includes(s)
  })

  const enabledCount = queries.filter(q => q.enabled).length

  return (
    <div>
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Search queries…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1,
            padding: '7px 10px',
            fontSize: '13px',
            border: '1px solid #eaeaea',
            borderRadius: '6px',
            outline: 'none',
            background: '#fafafa',
            color: '#111',
          }}
        />
        <span style={{ fontSize: '12px', color: '#9ca3af', whiteSpace: 'nowrap' }}>
          {enabledCount} of {queries.length} enabled
        </span>
      </div>

      <div style={{ border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
        {visible.length === 0 ? (
          <p style={{ padding: '32px', textAlign: 'center', color: '#9ca3af', fontSize: '13px' }}>No queries match</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#fafafa', borderBottom: '1px solid #eaeaea' }}>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', width: '40px' }}>On</th>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', width: '260px' }}>Name</th>
                <th style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Query</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((q, i) => (
                <tr key={q.name} style={{ borderBottom: i < visible.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                  <td style={{ padding: '10px 14px' }}>
                    <Toggle checked={q.enabled} onChange={() => onToggle(q.name, q.enabled)} />
                  </td>
                  <td style={{ padding: '10px 14px', fontWeight: 500, color: q.enabled ? '#111' : '#9ca3af' }}>
                    {q.name}
                  </td>
                  <td style={{ padding: '10px 14px', color: '#9ca3af', maxWidth: '500px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '11px' }}>
                    {q.query}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function KeywordGroup({ label, keywords, color = '#1d4ed8', bg = '#eff6ff' }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
        {label} <span style={{ fontWeight: 400 }}>({keywords.length})</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {keywords.length === 0
          ? <span style={{ color: '#d1d5db', fontSize: '13px' }}>None</span>
          : keywords.map(k => (
              <span key={k} style={{ padding: '3px 9px', borderRadius: '99px', fontSize: '12px', fontWeight: 500, color, background: bg }}>
                {k}
              </span>
            ))
        }
      </div>
    </div>
  )
}

function TitleFilterTab({ titleFilter }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '24px' }}>
      <KeywordGroup
        label="Positive — at least one must match"
        keywords={titleFilter.positive}
        color="#047857"
        bg="#d1fae5"
      />
      <KeywordGroup
        label="Negative — any match = reject"
        keywords={titleFilter.negative}
        color="#b91c1c"
        bg="#fee2e2"
      />
      <KeywordGroup
        label="Seniority boost — elevate, don't filter"
        keywords={titleFilter.seniorityBoost}
        color="#1d4ed8"
        bg="#eff6ff"
      />
      <p style={{ color: '#9ca3af', fontSize: '12px', marginTop: '8px' }}>
        Edit keywords directly in <code style={{ fontSize: '11px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>portals.yml</code> → <code style={{ fontSize: '11px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>title_filter</code> section.
      </p>
    </div>
  )
}

function LocationTab({ locationFilter }) {
  if (!locationFilter) {
    return (
      <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, padding: '2px 8px', borderRadius: '99px', background: '#f3f4f6', color: '#6b7280' }}>DISABLED</span>
          <span style={{ fontSize: '13px', color: '#374151' }}>Location filter</span>
        </div>
        <p style={{ color: '#9ca3af', fontSize: '13px' }}>
          All locations pass. Add a <code style={{ fontSize: '12px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>location_filter:</code> block to <code style={{ fontSize: '12px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>portals.yml</code> to restrict by geography.
        </p>
      </div>
    )
  }

  return (
    <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
        <span style={{ fontSize: '12px', fontWeight: 600, padding: '2px 8px', borderRadius: '99px', background: '#d1fae5', color: '#047857' }}>ACTIVE</span>
        <span style={{ fontSize: '13px', color: '#374151' }}>Location filter</span>
      </div>
      <KeywordGroup
        label="Always allow — wins over block (your home region)"
        keywords={locationFilter.alwaysAllow}
        color="#047857"
        bg="#d1fae5"
      />
      <KeywordGroup
        label="Allow — at least one must match"
        keywords={locationFilter.allow}
        color="#1d4ed8"
        bg="#eff6ff"
      />
      <KeywordGroup
        label="Block — reject if any keyword present"
        keywords={locationFilter.block}
        color="#b91c1c"
        bg="#fee2e2"
      />
      <p style={{ color: '#9ca3af', fontSize: '12px', marginTop: '8px' }}>
        Edit in <code style={{ fontSize: '11px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>portals.yml</code> → <code style={{ fontSize: '11px', background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>location_filter</code> section.
      </p>
    </div>
  )
}

// ── Main Scan page ───────────────────────────────────────────────────────────

const CONFIG_TABS = [
  { key: 'companies', label: 'Companies' },
  { key: 'queries',   label: 'Queries'   },
  { key: 'filter',    label: 'Title Filter' },
  { key: 'location',  label: 'Location'  },
]

export default function Scan() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('run')        // 'run' | 'history' | 'config'
  const [configTab, setConfigTab] = useState('companies')

  // Portals data
  const [portals, setPortals] = useState(null)
  const [portalsErr, setPortalsErr] = useState(null)
  const [portalsLoading, setPortalsLoading] = useState(true)

  // Scan history
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historySearch, setHistorySearch] = useState('')

  // Skipped (title-filtered) jobs
  const [skipped, setSkipped] = useState([])
  const [skippedLoading, setSkippedLoading] = useState(true)
  const [skippedSearch, setSkippedSearch] = useState('')

  // Scan job
  const [scanJob, setScanJob] = useState(null)
  const esRef = useRef(null)
  const logRef = useRef(null)

  const loadPortals = useCallback(() => {
    setPortalsLoading(true)
    fetch('/api/portals')
      .then(async r => {
        const text = await r.text()
        try { return JSON.parse(text) }
        catch { throw new Error('API server not reachable — run: node dashboard/api/server.js') }
      })
      .then(d => {
        if (d.error) { setPortalsErr(d.error); setPortals(null) }
        else { setPortals(d); setPortalsErr(null) }
        setPortalsLoading(false)
      })
      .catch(e => { setPortalsErr(e.message); setPortalsLoading(false) })
  }, [])

  const loadHistory = useCallback(() => {
    setHistoryLoading(true)
    fetch('/api/scan/history')
      .then(r => r.json())
      .then(rows => { setHistory(Array.isArray(rows) ? rows : []); setHistoryLoading(false) })
      .catch(() => setHistoryLoading(false))
  }, [])

  const loadSkipped = useCallback(() => {
    setSkippedLoading(true)
    fetch('/api/scan/filtered')
      .then(r => r.json())
      .then(rows => { setSkipped(Array.isArray(rows) ? rows : []); setSkippedLoading(false) })
      .catch(() => setSkippedLoading(false))
  }, [])

  useEffect(() => { loadPortals() }, [loadPortals])
  useEffect(() => { loadHistory() }, [loadHistory])
  useEffect(() => { loadSkipped() }, [loadSkipped])

  // Cleanup SSE on unmount
  useEffect(() => () => { if (esRef.current) esRef.current.close() }, [])

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [scanJob?.lines?.length])

  const startScan = async (mode) => {
    const res = await fetch('/api/scan/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    })
    const { jobId, error } = await res.json()
    if (error) { alert(error); return }

    setScanJob({ jobId, lines: [], done: false, exitCode: null })

    const es = new EventSource(`/api/scan/${jobId}/stream`)
    esRef.current = es
    es.onmessage = e => {
      const msg = JSON.parse(e.data)
      setScanJob(j => ({
        ...j,
        lines: [...(j?.lines || []), msg],
        done: msg.type === 'done',
        exitCode: msg.type === 'done' ? msg.exitCode : j?.exitCode,
        usage: msg.type === 'usage' ? msg : j?.usage,
      }))
      if (msg.type === 'done') {
        es.close()
        esRef.current = null
      }
    }
    es.onerror = () => {
      es.close()
      esRef.current = null
      setScanJob(j => j ? { ...j, done: true, exitCode: 1 } : j)
    }
  }

  const stopScan = () => {
    if (!scanJob?.jobId) return
    fetch(`/api/scan/${scanJob.jobId}`, { method: 'DELETE' })
    if (esRef.current) { esRef.current.close(); esRef.current = null }
    setScanJob(j => j ? { ...j, done: true, exitCode: -1 } : j)
  }

  const dismissScan = () => setScanJob(null)

  const toggleCompany = async (name, currentEnabled) => {
    // Optimistic
    setPortals(p => ({ ...p, companies: p.companies.map(c => c.name === name ? { ...c, enabled: !currentEnabled } : c) }))
    const res = await fetch('/api/portals/toggle', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    if (!res.ok) loadPortals() // revert on failure
  }

  const toggleQuery = async (name, currentEnabled) => {
    setPortals(p => ({ ...p, queries: p.queries.map(q => q.name === name ? { ...q, enabled: !currentEnabled } : q) }))
    const res = await fetch('/api/portals/toggle', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    })
    if (!res.ok) loadPortals()
  }

  const companiesEnabled = portals ? portals.companies.filter(c => c.enabled).length : 0
  const queriesEnabled = portals ? portals.queries.filter(q => q.enabled).length : 0
  const scanning = scanJob && !scanJob.done

  return (
    <Layout>
      {/* Page header */}
      <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>Scan</h1>
          {portals && (
            <p style={{ color: '#9ca3af', fontSize: '13px' }}>
              {companiesEnabled} companies · {queriesEnabled} queries enabled
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          {tab === 'config' && portals && (
            <button onClick={loadPortals} style={{ ...btnBase, fontSize: '12px', padding: '5px 10px' }}>
              ↺ Reload
            </button>
          )}
        </div>
      </div>

      {/* Main tabs */}
      <div style={{ display: 'flex', gap: '0', marginBottom: '24px', borderBottom: '1px solid #eaeaea' }}>
        {[
          { key: 'run',     label: 'Run'     },
          { key: 'history', label: 'Found'   },
          { key: 'skipped', label: 'Skipped' },
          { key: 'config',  label: 'Config'  },
        ].map(({ key, label }) => {
          const active = tab === key
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              style={{
                padding: '8px 16px',
                background: 'none',
                border: 'none',
                borderBottom: active ? '2px solid #000' : '2px solid transparent',
                marginBottom: '-1px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: active ? 600 : 400,
                color: active ? '#000' : '#6b7280',
              }}
            >
              {label}
              {key === 'run' && scanning && (
                <span style={{ marginLeft: '6px', display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', verticalAlign: 'middle', animation: 'pulse 1.5s infinite' }} />
              )}
              {key === 'history' && history.length > 0 && (
                <span style={{ marginLeft: '5px', fontSize: '12px', color: active ? '#555' : '#9ca3af', fontWeight: 400 }}>({history.length})</span>
              )}
              {key === 'skipped' && skipped.length > 0 && (
                <span style={{ marginLeft: '5px', fontSize: '12px', color: active ? '#555' : '#9ca3af', fontWeight: 400 }}>({skipped.length})</span>
              )}
            </button>
          )
        })}
      </div>

      {/* RUN tab */}
      {tab === 'run' && (
        <RunTab
          scanJob={scanJob}
          onStart={startScan}
          onStop={stopScan}
          onDismiss={dismissScan}
          logRef={logRef}
          navigate={navigate}
        />
      )}

      {/* HISTORY tab */}
      {tab === 'history' && (
        <div>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search company, title, location…"
              value={historySearch}
              onChange={e => setHistorySearch(e.target.value)}
              style={{ flex: 1, padding: '7px 10px', fontSize: '13px', border: '1px solid #eaeaea', borderRadius: '6px', outline: 'none', background: '#fafafa', color: '#111' }}
            />
            <button onClick={loadHistory} style={{ ...btnBase, fontSize: '12px', padding: '5px 10px', flexShrink: 0 }}>↺ Reload</button>
          </div>

          {historyLoading ? (
            <p style={{ color: '#9ca3af' }}>Loading…</p>
          ) : (
            <div style={{ border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
              {(() => {
                const q = historySearch.toLowerCase()
                const rows = history.filter(r =>
                  !q || (r.company || '').toLowerCase().includes(q) ||
                        (r.title || '').toLowerCase().includes(q) ||
                        (r.location || '').toLowerCase().includes(q) ||
                        (r.portal || '').toLowerCase().includes(q)
                )
                if (rows.length === 0) return (
                  <p style={{ padding: '48px', textAlign: 'center', color: '#9ca3af', fontSize: '13px' }}>
                    {history.length === 0 ? 'No scan history yet — run a scan first' : 'No results match'}
                  </p>
                )
                return (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ background: '#fafafa', borderBottom: '1px solid #eaeaea' }}>
                        {['Date', 'Company', 'Role', 'Location', 'Portal', 'URL'].map(h => (
                          <th key={h} style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const portalLabel = (r.portal || '').replace('-api', '')
                        const portalColor = r.portal?.includes('greenhouse') ? { bg: '#eff6ff', fg: '#1d4ed8' }
                          : r.portal?.includes('ashby') ? { bg: '#f0fdf4', fg: '#166534' }
                          : r.portal?.includes('lever') ? { bg: '#fef9c3', fg: '#854d0e' }
                          : { bg: '#f3f4f6', fg: '#374151' }
                        return (
                          <tr key={i} style={{ borderBottom: i < rows.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                            <td style={{ padding: '10px 14px', color: '#6b7280', whiteSpace: 'nowrap', fontSize: '12px' }}>{r.first_seen || '—'}</td>
                            <td style={{ padding: '10px 14px', fontWeight: 500, color: '#111', whiteSpace: 'nowrap' }}>{r.company || '—'}</td>
                            <td style={{ padding: '10px 14px', color: '#374151', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title || '—'}</td>
                            <td style={{ padding: '10px 14px', color: '#6b7280', whiteSpace: 'nowrap', fontSize: '12px' }}>{r.location || '—'}</td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', fontWeight: 500, background: portalColor.bg, color: portalColor.fg }}>{portalLabel}</span>
                            </td>
                            <td style={{ padding: '10px 14px', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <a href={r.url} target="_blank" rel="noreferrer" style={{ color: '#9ca3af', fontSize: '11px', fontFamily: 'ui-monospace, Menlo, monospace', textDecoration: 'none' }}
                                onMouseEnter={e => e.target.style.color = '#111'}
                                onMouseLeave={e => e.target.style.color = '#9ca3af'}
                              >{r.url}</a>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )
              })()}
            </div>
          )}
        </div>
      )}

      {/* SKIPPED tab */}
      {tab === 'skipped' && (
        <div>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search company, title, location…"
              value={skippedSearch}
              onChange={e => setSkippedSearch(e.target.value)}
              style={{ flex: 1, padding: '7px 10px', fontSize: '13px', border: '1px solid #eaeaea', borderRadius: '6px', outline: 'none', background: '#fafafa', color: '#111' }}
            />
            <button onClick={loadSkipped} style={{ ...btnBase, fontSize: '12px', padding: '5px 10px', flexShrink: 0 }}>↺ Reload</button>
          </div>

          {skipped.length === 0 && !skippedLoading && (
            <div style={{ padding: '48px', textAlign: 'center', border: '1px solid #eaeaea', borderRadius: '8px' }}>
              <p style={{ color: '#6b7280', fontSize: '13px', marginBottom: '6px' }}>No skipped jobs recorded yet</p>
              <p style={{ color: '#9ca3af', fontSize: '12px' }}>Run a Zero-token scan — skipped titles are logged to <code style={{ background: '#f3f4f6', padding: '1px 4px', borderRadius: '3px' }}>data/scan-filtered.tsv</code></p>
            </div>
          )}

          {skippedLoading && <p style={{ color: '#9ca3af' }}>Loading…</p>}

          {!skippedLoading && skipped.length > 0 && (() => {
            const q = skippedSearch.toLowerCase()
            const rows = skipped.filter(r =>
              !q || (r.company || '').toLowerCase().includes(q) ||
                    (r.title || '').toLowerCase().includes(q) ||
                    (r.location || '').toLowerCase().includes(q)
            )
            if (rows.length === 0) return <p style={{ color: '#9ca3af', fontSize: '13px' }}>No results match</p>
            return (
              <div style={{ border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: '#fafafa', borderBottom: '1px solid #eaeaea' }}>
                      {['Date', 'Company', 'Title (skipped)', 'Location', 'Portal', 'URL'].map(h => (
                        <th key={h} style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const portalLabel = (r.portal || '').replace('-api', '')
                      const portalColor = r.portal?.includes('greenhouse') ? { bg: '#eff6ff', fg: '#1d4ed8' }
                        : r.portal?.includes('ashby') ? { bg: '#f0fdf4', fg: '#166534' }
                        : r.portal?.includes('lever') ? { bg: '#fef9c3', fg: '#854d0e' }
                        : { bg: '#f3f4f6', fg: '#374151' }
                      return (
                        <tr key={i} style={{ borderBottom: i < rows.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                          <td style={{ padding: '10px 14px', color: '#9ca3af', whiteSpace: 'nowrap', fontSize: '12px' }}>{r.first_seen || '—'}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 500, color: '#374151', whiteSpace: 'nowrap' }}>{r.company || '—'}</td>
                          <td style={{ padding: '10px 14px', color: '#6b7280', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title || '—'}</td>
                          <td style={{ padding: '10px 14px', color: '#9ca3af', whiteSpace: 'nowrap', fontSize: '12px' }}>{r.location || '—'}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', fontWeight: 500, background: portalColor.bg, color: portalColor.fg }}>{portalLabel}</span>
                          </td>
                          <td style={{ padding: '10px 14px', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <a href={r.url} target="_blank" rel="noreferrer" style={{ color: '#9ca3af', fontSize: '11px', fontFamily: 'ui-monospace, Menlo, monospace', textDecoration: 'none' }}
                              onMouseEnter={e => e.target.style.color = '#111'}
                              onMouseLeave={e => e.target.style.color = '#9ca3af'}
                            >{r.url}</a>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )
          })()}
        </div>
      )}

      {/* CONFIG tab */}
      {tab === 'config' && (
        <div>
          {portalsLoading && <p style={{ color: '#9ca3af' }}>Loading portals.yml…</p>}

          {portalsErr && (
            <div style={{ padding: '20px', border: '1px solid #fee2e2', borderRadius: '8px', background: '#fff5f5' }}>
              <p style={{ color: '#b91c1c', fontWeight: 600, marginBottom: '6px' }}>portals.yml not found</p>
              <p style={{ color: '#6b7280', fontSize: '13px' }}>{portalsErr}</p>
              <p style={{ color: '#6b7280', fontSize: '13px', marginTop: '8px' }}>
                Run: <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: '4px', fontSize: '12px' }}>cp templates/portals.example.yml portals.yml</code>
              </p>
            </div>
          )}

          {portals && (
            <>
              {/* Config sub-tabs */}
              <div style={{ display: 'flex', gap: '0', marginBottom: '20px', borderBottom: '1px solid #eaeaea' }}>
                {CONFIG_TABS.map(({ key, label }) => {
                  const active = configTab === key
                  let count = null
                  if (key === 'companies' && portals) count = portals.companies.length
                  if (key === 'queries' && portals) count = portals.queries.length
                  return (
                    <button
                      key={key}
                      onClick={() => setConfigTab(key)}
                      style={{
                        padding: '7px 14px',
                        background: 'none',
                        border: 'none',
                        borderBottom: active ? '2px solid #000' : '2px solid transparent',
                        marginBottom: '-1px',
                        cursor: 'pointer',
                        fontSize: '13px',
                        fontWeight: active ? 600 : 400,
                        color: active ? '#000' : '#6b7280',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {label}
                      {count !== null && (
                        <span style={{ marginLeft: '5px', fontSize: '12px', color: active ? '#555' : '#9ca3af', fontWeight: 400 }}>({count})</span>
                      )}
                    </button>
                  )
                })}
              </div>

              {configTab === 'companies' && (
                <CompaniesTab companies={portals.companies} onToggle={toggleCompany} />
              )}
              {configTab === 'queries' && (
                <QueriesTab queries={portals.queries} onToggle={toggleQuery} />
              )}
              {configTab === 'filter' && (
                <TitleFilterTab titleFilter={portals.titleFilter} />
              )}
              {configTab === 'location' && (
                <LocationTab locationFilter={portals.locationFilter} />
              )}
            </>
          )}
        </div>
      )}
    </Layout>
  )
}
