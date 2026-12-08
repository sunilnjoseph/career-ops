import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Layout from './Layout'

function formatSize(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const EXT_STYLE = {
  PDF:  { color: '#dc2626', background: '#fee2e2' },
  HTML: { color: '#0284c7', background: '#e0f2fe' },
  TEX:  { color: '#7c3aed', background: '#ede9fe' },
}

export default function Resumes() {
  const [resumes, setResumes] = useState([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const load = useCallback(() => {
    setLoading(true)
    fetch('/api/resumes')
      .then(r => r.json())
      .then(data => { setResumes(data || []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(load, [load])

  return (
    <Layout>
      <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>Resumes</h1>
          <p style={{ color: '#6b7280', fontSize: '13px' }}>
            {loading ? 'Loading…' : `${resumes.length} file${resumes.length !== 1 ? 's' : ''} in output/`}
          </p>
        </div>
        <button
          onClick={load}
          style={{
            padding: '7px 14px', fontSize: '13px', fontWeight: 500,
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px',
            cursor: 'pointer', color: '#374151',
          }}
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <p style={{ color: '#9ca3af' }}>Loading…</p>
      ) : resumes.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '64px 32px', textAlign: 'center' }}>
          <p style={{ color: '#6b7280', marginBottom: '8px' }}>No resumes in output/</p>
          <p style={{ color: '#9ca3af', fontSize: '13px' }}>
            Run <code style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: '4px' }}>/career-ops pdf</code> to generate one
          </p>
        </div>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #eaeaea', background: '#fafafa' }}>
                {['Type', 'Filename', 'Company', 'Size', 'Modified', ''].map((h, i) => (
                  <th key={i} style={{
                    padding: '10px 16px',
                    textAlign: i === 5 ? 'right' : 'left',
                    fontWeight: 500, color: '#6b7280', fontSize: '11px',
                    textTransform: 'uppercase', letterSpacing: '0.06em',
                  }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resumes.map((r, i) => {
                const extStyle = EXT_STYLE[r.ext] || { color: '#374151', background: '#f3f4f6' }
                return (
                  <tr key={i} style={{ borderBottom: i < resumes.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <td style={{ padding: '14px 16px', width: '70px' }}>
                      <span style={{
                        display: 'inline-block', padding: '2px 7px', borderRadius: '4px',
                        fontSize: '11px', fontWeight: 700, letterSpacing: '0.04em',
                        color: extStyle.color, background: extStyle.background,
                      }}>
                        {r.ext}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {r.ext === 'HTML' ? (
                        <button
                          onClick={() => navigate(`/resume/${encodeURIComponent(r.name)}`)}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontWeight: 500, color: '#111', fontSize: '13px', textAlign: 'left' }}
                          onMouseEnter={e => { e.currentTarget.style.textDecoration = 'underline' }}
                          onMouseLeave={e => { e.currentTarget.style.textDecoration = 'none' }}
                        >
                          {r.name}
                        </button>
                      ) : (
                        <a
                          href={`/api/preview/${encodeURIComponent(r.name)}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontWeight: 500, color: '#111', textDecoration: 'none' }}
                          onMouseEnter={e => { e.currentTarget.style.textDecoration = 'underline' }}
                          onMouseLeave={e => { e.currentTarget.style.textDecoration = 'none' }}
                        >
                          {r.name}
                        </a>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {r.company && r.report_id ? (
                        <button
                          onClick={() => navigate(`/report/${r.report_id}`)}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#0070f3', fontSize: '13px', fontWeight: 500 }}
                        >
                          {r.company} ↗
                        </button>
                      ) : (
                        <span style={{ color: '#d1d5db' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px', color: '#9ca3af', whiteSpace: 'nowrap' }}>
                      {formatSize(r.size)}
                    </td>
                    <td style={{ padding: '14px 16px', color: '#9ca3af', whiteSpace: 'nowrap' }}>
                      {new Date(r.modified).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                      <a
                        href={`/api/output/${encodeURIComponent(r.name)}`}
                        download={r.name}
                        style={{ fontSize: '13px', color: '#0070f3', textDecoration: 'none', fontWeight: 500 }}
                      >
                        Download
                      </a>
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
