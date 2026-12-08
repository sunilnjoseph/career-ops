import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Layout from './Layout'

const SCORE_STYLE = (score) =>
  score >= 4   ? { color: '#047857', background: '#d1fae5' } :
  score >= 3   ? { color: '#b45309', background: '#fef3c7' } :
                 { color: '#b91c1c', background: '#fee2e2' }

function Spinner() {
  const [frame, setFrame] = useState(0)
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏']
  useEffect(() => {
    const t = setInterval(() => setFrame(f => (f + 1) % frames.length), 100)
    return () => clearInterval(t)
  }, [])
  return <span style={{ fontFamily: 'monospace', color: '#6b7280' }}>{frames[frame]}</span>
}

export default function Reports() {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const navigate = useNavigate()
  const pollRef = useRef(null)

  const load = (silent = false) => {
    if (!silent) setLoading(true)
    setError(null)
    fetch('/api/reports')
      .then(r => { if (!r.ok) throw new Error('Failed to fetch'); return r.json() })
      .then(data => { setReports(data || []); if (!silent) setLoading(false) })
      .catch(err => { setError(err.message); if (!silent) setLoading(false) })
  }

  // Poll every 3s while any evaluation is in-progress
  useEffect(() => {
    const hasEvaluating = reports.some(r => r.evaluating)
    if (hasEvaluating && !pollRef.current) {
      pollRef.current = setInterval(() => load(true), 3000)
    } else if (!hasEvaluating && pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
    return () => {}
  }, [reports])

  useEffect(() => {
    load()
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [])

  const realCount = reports.filter(r => !r.evaluating).length

  return (
    <Layout>
      <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>Reports</h1>
          <p style={{ color: '#6b7280', fontSize: '13px' }}>{realCount} evaluation{realCount !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => load()}
          style={{
            padding: '7px 14px',
            fontSize: '13px',
            fontWeight: 500,
            background: '#fff',
            border: '1px solid #e5e7eb',
            borderRadius: '6px',
            cursor: 'pointer',
            color: '#374151',
          }}
        >
          Refresh
        </button>
      </div>

      {loading && <p style={{ color: '#9ca3af' }}>Loading…</p>}
      {error && <p style={{ color: '#dc2626' }}>Error: {error}</p>}

      {!loading && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
          {reports.length === 0 && (
            <div style={{ gridColumn: '1/-1', padding: '48px', textAlign: 'center', color: '#9ca3af' }}>
              No reports yet
            </div>
          )}
          {reports.map(report => {
            if (report.evaluating) {
              return (
                <div
                  key={report.id}
                  style={{
                    background: '#fafafa',
                    border: '1px dashed #d1d5db',
                    borderRadius: '8px',
                    padding: '20px',
                    cursor: 'default',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '6px' }}>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '2px', color: '#9ca3af', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Spinner /> Evaluating…
                      </h3>
                      <p style={{ fontSize: '12px', color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {report.role}
                      </p>
                    </div>
                    <span style={{ flexShrink: 0, padding: '2px 8px', borderRadius: '99px', fontSize: '12px', fontWeight: 500, background: '#f3f4f6', color: '#9ca3af' }}>
                      —/5
                    </span>
                  </div>
                  <div style={{ marginTop: '12px' }}>
                    <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                      Started {new Date(report.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              )
            }

            const scoreStyle = report.score ? SCORE_STYLE(report.score) : null
            return (
              <div
                key={report.id}
                onClick={() => navigate(`/report/${report.id}`)}
                style={{
                  background: '#fff',
                  border: '1px solid #eaeaea',
                  borderRadius: '8px',
                  padding: '20px',
                  cursor: 'pointer',
                  transition: 'border-color 0.15s, box-shadow 0.15s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = '#d1d5db'
                  e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = '#eaeaea'
                  e.currentTarget.style.boxShadow = 'none'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '6px' }}>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {report.company || report.id}
                    </h3>
                    <p style={{ fontSize: '12px', color: '#6b7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {report.role || 'Unknown role'}
                    </p>
                  </div>
                  {scoreStyle && (
                    <span style={{
                      flexShrink: 0,
                      padding: '2px 8px',
                      borderRadius: '99px',
                      fontSize: '12px',
                      fontWeight: 600,
                      ...scoreStyle,
                    }}>
                      {report.score}/5
                    </span>
                  )}
                </div>

                {report.tldr && (
                  <p style={{ fontSize: '13px', color: '#4b5563', lineHeight: 1.5, marginBottom: '12px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {report.tldr}
                  </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
                  <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                    {report.date
                      ? new Date(report.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                      : 'No date'}
                  </span>
                  <span style={{ fontSize: '13px', color: '#0070f3', fontWeight: 500 }}>
                    View report →
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

    </Layout>
  )
}
