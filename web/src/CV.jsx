import { useState, useEffect } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import Layout from './Layout'

const btnBase = {
  padding: '7px 14px',
  fontSize: '13px',
  fontWeight: 500,
  borderRadius: '6px',
  cursor: 'pointer',
  border: '1px solid #e5e7eb',
}

export default function CV() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)

  useEffect(() => {
    fetch('/api/cv')
      .then(r => r.json())
      .then(d => { if (d.error) throw new Error(d.error); setData(d); setLoading(false) })
      .catch(err => { setError(err.message); setLoading(false) })
  }, [])

  const startEdit = () => {
    setDraft(data?.full_markdown || '')
    setSaveError(null)
    setEditing(true)
  }

  const cancel = () => setEditing(false)

  const save = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      const res = await fetch('/api/cv', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draft }),
      })
      if (!res.ok) throw new Error('Save failed')
      setData(d => ({ ...d, full_markdown: draft, last_updated: new Date().toISOString() }))
      setEditing(false)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const lastUpdated = data?.last_updated
    ? new Date(data.last_updated).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : null

  return (
    <Layout>
      <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>CV</h1>
          <p style={{ color: '#6b7280', fontSize: '13px' }}>
            cv.md{lastUpdated ? ` · Last updated ${lastUpdated}` : ''}
          </p>
        </div>
        {!loading && !error && !editing && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <a
              href="/api/output/cv.pdf"
              download
              style={{ ...btnBase, background: '#fff', color: '#374151', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
            >
              Download PDF
            </a>
            <button onClick={startEdit} style={{ ...btnBase, background: '#000', color: '#fff', border: '1px solid #000' }}>
              Edit
            </button>
          </div>
        )}
      </div>

      {loading && <p style={{ color: '#9ca3af' }}>Loading…</p>}
      {error && <p style={{ color: '#dc2626' }}>Error: {error}</p>}

      {!loading && !error && editing && (
        <>
          <textarea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            spellCheck={false}
            style={{
              width: '100%',
              minHeight: '72vh',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '13px',
              lineHeight: 1.7,
              padding: '24px',
              border: '1px solid #eaeaea',
              borderRadius: '8px',
              background: '#fafafa',
              resize: 'vertical',
              outline: 'none',
              color: '#111',
              boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', justifyContent: 'flex-end', alignItems: 'center' }}>
            {saveError && <span style={{ color: '#dc2626', fontSize: '13px' }}>{saveError}</span>}
            <button onClick={cancel} style={{ ...btnBase, background: '#fff', color: '#374151' }}>
              Cancel
            </button>
            <button onClick={save} disabled={saving} style={{ ...btnBase, background: '#000', color: '#fff', border: '1px solid #000', opacity: saving ? 0.6 : 1 }}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      )}

      {!loading && !error && !editing && (
        <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '40px 48px' }}>
          <div className="report-content">
            <Markdown remarkPlugins={[remarkGfm]}>{data?.full_markdown || ''}</Markdown>
          </div>
        </div>
      )}
    </Layout>
  )
}
