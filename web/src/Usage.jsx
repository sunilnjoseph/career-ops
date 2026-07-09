import { useState, useEffect, useCallback } from 'react'
import Layout from './Layout'

function fmt(n) {
  if (n == null) return '—'
  return Number(n).toLocaleString()
}

function fmtCost(n) {
  if (n == null) return '—'
  return `$${Number(n).toFixed(4)}`
}

function fmtDuration(ms) {
  if (ms == null) return '—'
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function StatCard({ label, value, sub }) {
  return (
    <div style={{
      background: '#fff',
      border: '1px solid #eaeaea',
      borderRadius: '8px',
      padding: '20px 24px',
      flex: 1,
    }}>
      <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
        {label}
      </div>
      <div style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.03em', color: '#111' }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>{sub}</div>}
    </div>
  )
}

export default function Usage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    setLoading(true)
    fetch('/api/usage')
      .then(r => r.json())
      .then(data => { setRecords(data || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(load, [load])

  const totalCost = records.reduce((s, r) => s + (r.cost_usd || 0), 0)
  const totalIn   = records.reduce((s, r) => s + (r.input_tokens || 0), 0)
  const totalOut  = records.reduce((s, r) => s + (r.output_tokens || 0), 0)

  return (
    <Layout>
      <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>Usage</h1>
          <p style={{ color: '#6b7280', fontSize: '13px' }}>Token consumption and cost per pipeline run</p>
        </div>
        <button
          onClick={load}
          style={{ padding: '7px 14px', fontSize: '13px', fontWeight: 500, background: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', cursor: 'pointer', color: '#374151' }}
        >
          Refresh
        </button>
      </div>

      {/* Totals */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '28px', flexWrap: 'wrap' }}>
        <StatCard label="Total runs"    value={records.length} />
        <StatCard label="Total cost"    value={fmtCost(totalCost)} sub="across all runs" />
        <StatCard label="Tokens in"     value={totalIn > 0 ? `${(totalIn / 1000).toFixed(1)}k` : '—'} sub={totalIn > 0 ? fmt(totalIn) + ' tokens' : null} />
        <StatCard label="Tokens out"    value={totalOut > 0 ? `${(totalOut / 1000).toFixed(1)}k` : '—'} sub={totalOut > 0 ? fmt(totalOut) + ' tokens' : null} />
      </div>

      {/* Table */}
      {loading ? (
        <p style={{ color: '#9ca3af' }}>Loading…</p>
      ) : records.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '64px 32px', textAlign: 'center' }}>
          <p style={{ color: '#6b7280', marginBottom: '8px' }}>No usage data yet</p>
          <p style={{ color: '#9ca3af', fontSize: '13px' }}>Run a pipeline from the Pipeline tab to start tracking</p>
        </div>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #eaeaea', background: '#fafafa' }}>
                {['Date', 'Input', 'Tokens In', 'Tokens Out', 'Cost', 'Duration', 'Status'].map((h, i) => (
                  <th key={h} style={{
                    padding: '10px 16px',
                    textAlign: i >= 2 ? 'right' : 'left',
                    fontWeight: 500, color: '#6b7280', fontSize: '11px',
                    textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap',
                  }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((r, i) => {
                const ok = r.exit_code === 0
                const stopped = r.exit_code === -1
                return (
                  <tr key={r.id || i} style={{ borderBottom: i < records.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <td style={{ padding: '12px 16px', color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {new Date(r.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      <span style={{ display: 'block', fontSize: '11px', color: '#d1d5db' }}>
                        {new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', maxWidth: '280px' }}>
                      <span style={{
                        display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        fontFamily: 'ui-monospace, monospace', fontSize: '12px', color: '#374151',
                      }} title={r.input_preview}>
                        {r.input_preview || '—'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#374151', fontVariantNumeric: 'tabular-nums' }}>
                      {fmt(r.input_tokens)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#374151', fontVariantNumeric: 'tabular-nums' }}>
                      {fmt(r.output_tokens)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 600, color: r.cost_usd != null ? '#059669' : '#9ca3af', fontVariantNumeric: 'tabular-nums' }}>
                      {fmtCost(r.cost_usd)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#9ca3af', whiteSpace: 'nowrap' }}>
                      {fmtDuration(r.duration_ms)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: '99px', fontSize: '11px', fontWeight: 500,
                        color: ok ? '#047857' : stopped ? '#6b7280' : '#b91c1c',
                        background: ok ? '#d1fae5' : stopped ? '#f3f4f6' : '#fee2e2',
                      }}>
                        {ok ? '✓ Done' : stopped ? '◼ Stopped' : '✗ Failed'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  )
}
