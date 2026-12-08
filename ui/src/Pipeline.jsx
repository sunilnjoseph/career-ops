import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Layout from './Layout'

const STATUS_COLOR = {
  interview: { fg: '#047857', bg: '#d1fae5' },
  offer:     { fg: '#047857', bg: '#d1fae5' },
  applied:   { fg: '#1d4ed8', bg: '#dbeafe' },
  responded: { fg: '#4338ca', bg: '#e0e7ff' },
  evaluated: { fg: '#374151', bg: '#f3f4f6' },
  skip:      { fg: '#b91c1c', bg: '#fee2e2' },
  rejected:  { fg: '#6b7280', bg: '#f3f4f6' },
  discarded: { fg: '#6b7280', bg: '#f3f4f6' },
}

function ScorePill({ score }) {
  if (!score) return <span style={{ color: '#d1d5db' }}>—</span>
  const { fg, bg } =
    score >= 4.2 ? { fg: '#047857', bg: '#d1fae5' } :
    score >= 3.8 ? { fg: '#b45309', bg: '#fef3c7' } :
    score >= 3.0 ? { fg: '#374151', bg: '#f3f4f6' } :
                   { fg: '#b91c1c', bg: '#fee2e2' }
  return (
    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '99px', fontSize: '12px', fontWeight: 600, color: fg, background: bg }}>
      {score}/5
    </span>
  )
}

const STATUSES = ['Evaluated', 'Applied', 'Responded', 'Interview', 'Offer', 'Rejected', 'Discarded', 'SKIP']

function StatusSelect({ appNumber, status, onUpdated }) {
  const norm = (status || '').toLowerCase()
  const { fg, bg } = STATUS_COLOR[norm] || { fg: '#6b7280', bg: '#f3f4f6' }
  const [saving, setSaving] = useState(false)

  const handleChange = async (e) => {
    e.stopPropagation()
    const newStatus = e.target.value
    setSaving(true)
    try {
      await fetch(`/api/applications/${appNumber}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      onUpdated(appNumber, newStatus)
    } finally {
      setSaving(false)
    }
  }

  return (
    <select
      value={status || ''}
      onChange={handleChange}
      onClick={e => e.stopPropagation()}
      disabled={saving}
      style={{
        padding: '2px 6px',
        borderRadius: '99px',
        fontSize: '12px',
        fontWeight: 500,
        color: fg,
        background: bg,
        border: 'none',
        cursor: 'pointer',
        outline: 'none',
        appearance: 'none',
        WebkitAppearance: 'none',
        paddingRight: '16px',
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='${encodeURIComponent(fg)}' d='M0 0l5 6 5-6z'/%3E%3C/svg%3E")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 4px center',
        opacity: saving ? 0.6 : 1,
      }}
    >
      {!STATUSES.includes(status) && status && (
        <option value={status}>{status}</option>
      )}
      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
    </select>
  )
}

const TABS = [
  { key: 'inbox',     label: 'Inbox'     },
  { key: 'all',       label: 'All'       },
  { key: 'evaluated', label: 'Evaluated' },
  { key: 'applied',   label: 'Applied'   },
  { key: 'interview', label: 'Interview' },
  { key: 'top',       label: 'Top ≥4'   },
  { key: 'skip',      label: 'Skip'      },
  { key: 'rejected',  label: 'Rejected'  },
  { key: 'discarded', label: 'Discarded' },
]

const stripAnsi = str => str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')

export default function Pipeline() {
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('inbox')
  const navigate = useNavigate()

  // Inbox (pipeline.md pending URLs)
  const [inbox, setInbox] = useState([])
  const [inboxLoading, setInboxLoading] = useState(true)

  // Add-job panel
  const [showAdd, setShowAdd] = useState(false)
  const [addInput, setAddInput] = useState('')
  const [job, setJob] = useState(null) // { jobId, lines, done, exitCode }
  const esRef = useRef(null)
  const logRef = useRef(null)

  const load = useCallback(() => {
    fetch('/api/applications')
      .then(r => r.json())
      .then(data => { setApps(data || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const handleStatusUpdated = (appNumber, newStatus) => {
    setApps(prev => prev.map(a => a.number === appNumber ? { ...a, status: newStatus } : a))
  }

  const loadInbox = useCallback(() => {
    setInboxLoading(true)
    fetch('/api/pipeline/inbox')
      .then(r => r.json())
      .then(data => { setInbox(data.pending || []); setInboxLoading(false) })
      .catch(() => setInboxLoading(false))
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadInbox() }, [loadInbox])

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [job?.lines?.length])

  // Cleanup SSE on unmount
  useEffect(() => () => { if (esRef.current) esRef.current.close() }, [])

  const runPipeline = async () => {
    if (!addInput.trim()) return
    const res = await fetch('/api/pipeline/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: addInput.trim() }),
    })
    const { jobId, error } = await res.json()
    if (error) { alert(error); return }

    setJob({ jobId, lines: [], done: false, exitCode: null })

    const es = new EventSource(`/api/pipeline/${jobId}/stream`)
    esRef.current = es
    es.onmessage = e => {
      const msg = JSON.parse(e.data)
      setJob(j => ({
        ...j,
        lines: [...(j?.lines || []), msg],
        done: msg.type === 'done',
        exitCode: msg.type === 'done' ? msg.exitCode : j?.exitCode,
      }))
      if (msg.type === 'done') {
        es.close()
        setTimeout(load, 1500) // reload tracker after pipeline writes files
      }
    }
    es.onerror = () => {
      es.close()
      setJob(j => j ? { ...j, done: true, exitCode: 1 } : j)
    }
  }

  const stopPipeline = () => {
    if (!job?.jobId) return
    fetch(`/api/pipeline/${job.jobId}`, { method: 'DELETE' })
    if (esRef.current) { esRef.current.close(); esRef.current = null }
    setJob(j => j ? { ...j, done: true, exitCode: -1 } : j)
  }

  const dismissJob = () => {
    setJob(null)
    setAddInput('')
    setShowAdd(false)
  }

  const logText = (job?.lines || [])
    .filter(l => l.type === 'out' || l.type === 'err')
    .map(l => stripAnsi(l.text || ''))
    .join('')

  const usageSummary = (job?.lines || []).find(l => l.type === 'usage')

  const countFor = (key) => {
    if (key === 'inbox') return inbox.length
    if (key === 'all') return apps.length
    if (key === 'top') return apps.filter(a => a.score >= 4 && (a.status || '').toLowerCase() !== 'skip').length
    return apps.filter(a => (a.status || '').toLowerCase() === key).length
  }

  const filtered = (() => {
    if (filter === 'all') return apps
    if (filter === 'top') return apps.filter(a => a.score >= 4 && (a.status || '').toLowerCase() !== 'skip')
    return apps.filter(a => (a.status || '').toLowerCase() === filter)
  })()

  const panelOpen = showAdd || job !== null

  return (
    <Layout>
      {/* Page header */}
      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em' }}>Pipeline</h1>
        {!panelOpen && (
          <button
            onClick={() => setShowAdd(true)}
            style={{
              padding: '7px 14px',
              fontSize: '13px',
              fontWeight: 500,
              background: '#000',
              color: '#fff',
              border: '1px solid #000',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            + Add Job
          </button>
        )}
      </div>

      {/* Add-job panel */}
      {panelOpen && (
        <div style={{
          background: '#fff',
          border: '1px solid #eaeaea',
          borderRadius: '8px',
          padding: '20px',
          marginBottom: '20px',
        }}>
          {/* Panel header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: job ? '12px' : '16px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: job?.done === false ? '#111' : job?.done ? (job.exitCode === 0 ? '#047857' : job.exitCode === -1 ? '#6b7280' : '#b91c1c') : '#111' }}>
              {!job && 'Paste a job URL or description'}
              {job && !job.done && '● Running pipeline…'}
              {job?.done && job.exitCode === 0 && (
                <>✓ Pipeline complete{usageSummary?.cost_usd != null && <span style={{ fontWeight: 400, color: '#6b7280' }}> · ${usageSummary.cost_usd.toFixed(4)}</span>}</>
              )}
              {job?.done && job.exitCode === -1 && '◼ Stopped'}
              {job?.done && job.exitCode !== 0 && job.exitCode !== -1 && '✗ Pipeline failed'}
            </span>
            {job && !job.done && (
              <button onClick={stopPipeline} style={{ padding: '4px 10px', fontSize: '12px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: '5px', cursor: 'pointer', color: '#374151' }}>
                Stop
              </button>
            )}
            {job?.done && (
              <button onClick={dismissJob} style={{ padding: '4px 10px', fontSize: '12px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: '5px', cursor: 'pointer', color: '#374151' }}>
                Dismiss
              </button>
            )}
          </div>

          {/* Input area (shown when no job running yet) */}
          {!job && (
            <>
              <textarea
                value={addInput}
                onChange={e => setAddInput(e.target.value)}
                placeholder="https://greenhouse.io/jobs/... or paste full job description text"
                rows={4}
                style={{
                  width: '100%',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: '13px',
                  lineHeight: 1.6,
                  padding: '12px',
                  border: '1px solid #eaeaea',
                  borderRadius: '6px',
                  background: '#fafafa',
                  resize: 'vertical',
                  outline: 'none',
                  color: '#111',
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px', justifyContent: 'flex-end' }}>
                <button onClick={() => { setShowAdd(false); setAddInput('') }} style={{ padding: '7px 14px', fontSize: '13px', fontWeight: 500, background: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', cursor: 'pointer', color: '#374151' }}>
                  Cancel
                </button>
                <button
                  onClick={runPipeline}
                  disabled={!addInput.trim()}
                  style={{ padding: '7px 14px', fontSize: '13px', fontWeight: 500, background: '#000', color: '#fff', border: '1px solid #000', borderRadius: '6px', cursor: addInput.trim() ? 'pointer' : 'not-allowed', opacity: addInput.trim() ? 1 : 0.4 }}
                >
                  Run Pipeline →
                </button>
              </div>
            </>
          )}

          {/* Log output (shown while running or after) */}
          {job && (
            <>
              <div
                ref={logRef}
                style={{
                  background: '#0d1117',
                  borderRadius: '6px',
                  padding: '16px',
                  maxHeight: '320px',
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
                {!job.done && <span style={{ color: '#6e7681' }}>▋</span>}
              </div>
              {usageSummary && (
                <div style={{ display: 'flex', gap: '20px', marginTop: '10px', padding: '10px 14px', background: '#f9fafb', border: '1px solid #eaeaea', borderRadius: '6px', fontSize: '12px', color: '#374151' }}>
                  {usageSummary.input_tokens != null && (
                    <span>In <strong>{usageSummary.input_tokens.toLocaleString()}</strong></span>
                  )}
                  {usageSummary.output_tokens != null && (
                    <span>Out <strong>{usageSummary.output_tokens.toLocaleString()}</strong></span>
                  )}
                  {usageSummary.cost_usd != null && (
                    <span>Cost <strong style={{ color: '#059669' }}>${usageSummary.cost_usd.toFixed(4)}</strong></span>
                  )}
                  {usageSummary.duration_ms != null && (
                    <span style={{ color: '#9ca3af' }}>{(usageSummary.duration_ms / 1000).toFixed(1)}s</span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0', marginBottom: '16px', borderBottom: '1px solid #eaeaea', overflowX: 'auto' }}>
        {TABS.map(({ key, label }) => {
          const active = filter === key
          const count = countFor(key)
          return (
            <button
              key={key}
              onClick={() => setFilter(key)}
              style={{
                padding: '8px 14px',
                background: 'none',
                border: 'none',
                borderBottom: active ? '2px solid #000' : '2px solid transparent',
                marginBottom: '-1px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: active ? 600 : 400,
                color: active ? '#000' : '#6b7280',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {label}
              <span style={{ marginLeft: '5px', color: active ? '#555' : '#9ca3af', fontWeight: 400, fontSize: '12px' }}>
                ({count})
              </span>
            </button>
          )
        })}
      </div>

      {/* Inbox table */}
      {filter === 'inbox' && (
        inboxLoading ? (
          <p style={{ color: '#9ca3af', padding: '32px 0' }}>Loading…</p>
        ) : (
          <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #eaeaea', background: '#fafafa' }}>
                  {['Company', 'Role', 'Location', 'URL', ''].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 500, color: '#6b7280', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inbox.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: '48px 16px', textAlign: 'center', color: '#9ca3af' }}>
                      Inbox is empty — run a scan to discover new jobs
                    </td>
                  </tr>
                )}
                {inbox.map((item, i) => (
                  <tr
                    key={i}
                    style={{ borderBottom: i < inbox.length - 1 ? '1px solid #f3f4f6' : 'none' }}
                  >
                    <td style={{ padding: '12px 16px', fontWeight: 500, color: '#111', whiteSpace: 'nowrap' }}>
                      {item.company || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#374151', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {item.location || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#6b7280', fontSize: '12px', fontFamily: 'ui-monospace, Menlo, monospace', textDecoration: 'none' }}
                        onMouseEnter={e => e.target.style.color = '#111'}
                        onMouseLeave={e => e.target.style.color = '#6b7280'}
                        onClick={e => e.stopPropagation()}
                      >
                        {item.url}
                      </a>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        onClick={() => {
                          setAddInput(item.url)
                          setShowAdd(true)
                          setFilter('all')
                        }}
                        style={{ padding: '4px 10px', fontSize: '12px', fontWeight: 500, background: '#000', color: '#fff', border: '1px solid #000', borderRadius: '5px', cursor: 'pointer' }}
                      >
                        Evaluate →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Applications table */}
      {filter !== 'inbox' && (
        loading ? (
          <p style={{ color: '#9ca3af', padding: '32px 0' }}>Loading…</p>
        ) : (
          <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #eaeaea', background: '#fafafa' }}>
                  {['#', 'Date', 'Company', 'Role', 'Score', 'Status', 'Notes'].map(h => (
                    <th key={h} style={{
                      padding: '10px 16px',
                      textAlign: 'left',
                      fontWeight: 500,
                      color: '#6b7280',
                      fontSize: '11px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      whiteSpace: 'nowrap',
                    }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: '48px 16px', textAlign: 'center', color: '#9ca3af' }}>
                      No applications
                    </td>
                  </tr>
                )}
                {filtered.map((app, i) => (
                  <tr
                    key={i}
                    onClick={() => app.report_id && navigate(`/report/${app.report_id}`)}
                    style={{
                      borderBottom: i < filtered.length - 1 ? '1px solid #f3f4f6' : 'none',
                      cursor: app.report_id ? 'pointer' : 'default',
                    }}
                    onMouseEnter={e => { if (app.report_id) e.currentTarget.style.background = '#fafafa' }}
                    onMouseLeave={e => { e.currentTarget.style.background = '' }}
                  >
                    <td style={{ padding: '12px 16px', color: '#d1d5db', fontSize: '12px', width: '40px' }}>
                      {app.number ? `#${app.number}` : '—'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {app.date || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 500, color: '#111' }}>
                      {app.company || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#374151', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {app.role || '—'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <ScorePill score={app.score} />
                    </td>
                    <td style={{ padding: '12px 16px' }} onClick={e => e.stopPropagation()}>
                      <StatusSelect appNumber={app.number} status={app.status} onUpdated={handleStatusUpdated} />
                    </td>
                    <td style={{ padding: '12px 16px', color: '#9ca3af', maxWidth: '260px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {app.notes || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </Layout>
  )
}
