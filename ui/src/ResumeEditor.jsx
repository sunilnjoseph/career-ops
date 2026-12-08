import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Layout from './Layout'

function formatSize(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function ResumeEditor() {
  const { filename } = useParams()
  const navigate = useNavigate()

  const [content, setContent] = useState('')
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [saveStatus, setSaveStatus] = useState(null) // null | 'saving' | 'saved' | 'error'
  const [previewSrc, setPreviewSrc] = useState('')
  const [isDirty, setIsDirty] = useState(false)

  const [exportJob, setExportJob] = useState(null) // null | { status, lines, pdfFile }
  const [existingPdf, setExistingPdf] = useState(null) // filename of sibling PDF if it exists

  const debounceRef = useRef(null)

  // Clean up debounce on unmount
  useEffect(() => () => clearTimeout(debounceRef.current), [])

  // Warn before browser/tab close with unsaved changes
  useEffect(() => {
    const handler = (e) => { if (isDirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  useEffect(() => {
    fetch(`/api/resumes/${encodeURIComponent(filename)}/content`)
      .then(r => {
        if (!r.ok) throw new Error(r.status === 404 ? 'File not found' : `Server error (${r.status}) — is the API running?`)
        return r.json()
      })
      .then(data => {
        setContent(data.content)
        setPreviewSrc(data.content)
        setMeta({ filename: data.filename, size: data.size, modified: data.modified })
        setLoading(false)
        // Check for sibling PDF
        const pdfName = filename.replace(/\.html$/, '.pdf')
        fetch(`/api/output/${encodeURIComponent(pdfName)}`, { method: 'HEAD' })
          .then(r => { if (r.ok) setExistingPdf(pdfName) })
          .catch(() => {})
      })
      .catch(err => { setError(err.message); setLoading(false) })
  }, [filename])

  const handleChange = (e) => {
    const val = e.target.value
    setContent(val)
    setSaveStatus(null)
    setIsDirty(true)
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setPreviewSrc(val), 600)
  }

  const handleSave = async () => {
    setSaveStatus('saving')
    try {
      const r = await fetch(`/api/resumes/${encodeURIComponent(filename)}/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      })
      if (!r.ok) throw new Error('Save failed')
      setPreviewSrc(content)
      setIsDirty(false)
      // Refresh size from byte length of saved content
      setMeta(prev => prev ? { ...prev, size: new Blob([content]).size, modified: new Date().toISOString() } : prev)
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus(null), 2000)
    } catch {
      setSaveStatus('error')
    }
  }

  const handleExport = async () => {
    setExportJob({ status: 'running', lines: [], pdfFile: null })
    let jobId, pdfFile
    try {
      const r = await fetch(`/api/resumes/${encodeURIComponent(filename)}/export-pdf`, { method: 'POST' })
      if (!r.ok) throw new Error(await r.text())
      ;({ jobId, pdfFile } = await r.json())
    } catch (err) {
      setExportJob({ status: 'error', lines: [`Error: ${err.message}`], pdfFile: null })
      return
    }

    const es = new EventSource(`/api/pipeline/${jobId}/stream`)
    es.onmessage = e => {
      const data = JSON.parse(e.data)
      if (data.type === 'done') {
        es.close()
        setExportJob(prev => ({ ...prev, status: data.exitCode === 0 ? 'done' : 'error', pdfFile: data.pdfFile ?? pdfFile }))
      } else if (data.type === 'out' || data.type === 'err') {
        setExportJob(prev => ({ ...prev, lines: [...prev.lines, data.text] }))
      }
    }
    es.onerror = () => { es.close(); setExportJob(prev => ({ ...prev, status: 'error' })) }
  }

  const saveLabel =
    saveStatus === 'saving' ? 'Saving…' :
    saveStatus === 'saved'  ? 'Saved ✓' :
    saveStatus === 'error'  ? 'Error' : 'Save'

  const saveBg =
    saveStatus === 'saved'  ? '#047857' :
    saveStatus === 'error'  ? '#b91c1c' : '#111'

  const pdfFile = exportJob?.pdfFile ?? existingPdf
  const exportLabel =
    exportJob?.status === 'running' ? 'Generating PDF…' :
    exportJob?.status === 'error'   ? 'Retry Export' : 'Export to PDF'

  return (
    <Layout>
      {/* Header */}
      <div style={{ marginBottom: '16px' }}>
        <button
          onClick={() => {
            if (isDirty && !window.confirm('You have unsaved changes. Leave anyway?')) return
            navigate('/resumes')
          }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: '13px', padding: '0', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          ← Back to Resumes
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: '16px', fontWeight: 700, letterSpacing: '-0.02em', fontFamily: 'ui-monospace, monospace', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {filename}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
            <button
              onClick={handleExport}
              disabled={exportJob?.status === 'running'}
              style={{
                padding: '5px 12px', fontSize: '13px', fontWeight: 500,
                background: exportJob?.status === 'running' ? '#6b7280' : '#111',
                color: '#fff', border: 'none', borderRadius: '5px',
                cursor: exportJob?.status === 'running' ? 'default' : 'pointer',
              }}
            >
              {exportLabel}
            </button>
            {exportJob?.status === 'error' && (
              <span style={{ fontSize: '12px', color: '#dc2626' }}>Export failed</span>
            )}
            {pdfFile && (
              <>
                <a
                  href={`/api/preview/${encodeURIComponent(pdfFile)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: '13px', color: '#0070f3', textDecoration: 'none', fontWeight: 500 }}
                >
                  View PDF ↗
                </a>
                <a
                  href={`/api/output/${encodeURIComponent(pdfFile)}`}
                  download={pdfFile}
                  style={{ fontSize: '13px', color: '#047857', textDecoration: 'none', fontWeight: 500 }}
                >
                  Download PDF ↓
                </a>
              </>
            )}
            <a
              href={`/api/output/${encodeURIComponent(filename)}`}
              download={filename}
              style={{ fontSize: '13px', color: '#6b7280', textDecoration: 'none', fontWeight: 500 }}
            >
              Download HTML
            </a>
          </div>
        </div>
        {exportJob?.status === 'running' && (
          <p style={{ marginTop: '8px', fontSize: '12px', color: '#6b7280' }}>Generating PDF — this takes ~20 seconds…</p>
        )}
      </div>

      {loading && <p style={{ color: '#9ca3af' }}>Loading…</p>}
      {error && <p style={{ color: '#dc2626' }}>Error: {error}</p>}

      {!loading && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'start' }}>
          {/* Editor */}
          <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6', background: '#fafafa', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em' }}>HTML Source</span>
              <button
                onClick={handleSave}
                disabled={saveStatus === 'saving'}
                style={{
                  padding: '5px 12px', fontSize: '12px', fontWeight: 500,
                  background: saveBg, color: '#fff', border: 'none', borderRadius: '5px',
                  cursor: saveStatus === 'saving' ? 'default' : 'pointer',
                  transition: 'background 0.15s',
                }}
              >
                {saveLabel}
              </button>
            </div>
            <textarea
              value={content}
              onChange={handleChange}
              spellCheck={false}
              style={{
                width: '100%', height: 'calc(100vh - 160px)', padding: '16px',
                fontFamily: 'ui-monospace, "Cascadia Code", "Source Code Pro", monospace',
                fontSize: '12px', lineHeight: 1.6, color: '#1f2937',
                border: 'none', outline: 'none', resize: 'none',
                boxSizing: 'border-box', background: '#fff',
              }}
            />
          </div>

          {/* Preview */}
          <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', overflow: 'hidden' }}>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f3f4f6', background: '#fafafa' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Preview</span>
            </div>
            <iframe
              srcDoc={previewSrc}
              title="Resume preview"
              sandbox="allow-same-origin"
              style={{ width: '100%', height: 'calc(100vh - 160px)', border: 'none', display: 'block' }}
            />
          </div>
        </div>
      )}
    </Layout>
  )
}
