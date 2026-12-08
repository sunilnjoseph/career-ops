import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import Prism from 'prismjs'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-yaml'
import Layout from './Layout'

const CodeBlock = ({ inline, className, children }) => {
  const match = /language-(\w+)/.exec(className || '')
  const lang = match ? match[1] : ''
  const code = String(children).replace(/\n$/, '')
  if (inline) return <code className={className}>{children}</code>
  let highlighted = code
  if (lang && Prism.languages[lang]) {
    highlighted = Prism.highlight(code, Prism.languages[lang], lang)
  }
  return (
    <pre className={`code-block language-${lang || 'text'}`}>
      <code dangerouslySetInnerHTML={{ __html: highlighted }} />
    </pre>
  )
}

function ScorePill({ score }) {
  if (!score) return null
  const style =
    score >= 4   ? { color: '#047857', background: '#d1fae5' } :
    score >= 3   ? { color: '#b45309', background: '#fef3c7' } :
                   { color: '#b91c1c', background: '#fee2e2' }
  return (
    <span style={{ padding: '3px 10px', borderRadius: '99px', fontSize: '13px', fontWeight: 600, ...style }}>
      {score}/5
    </span>
  )
}

const EXT_STYLE = {
  PDF:  { color: '#dc2626', background: '#fee2e2' },
  HTML: { color: '#0284c7', background: '#e0f2fe' },
  TEX:  { color: '#7c3aed', background: '#ede9fe' },
}

export default function ReportDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [cvJob, setCvJob] = useState(null) // { status: 'running'|'done'|'error', lines: [], pdfFile: null, htmlFile: null, usage: null }
  const [matchedResumes, setMatchedResumes] = useState([])
  const [overrideReason, setOverrideReason] = useState('')

  useEffect(() => {
    fetch(`/api/reports/${id}`)
      .then(r => { if (!r.ok) throw new Error('Not found'); return r.json() })
      .then(data => { setReport(data); setLoading(false) })
      .catch(err => { setError(err.message); setLoading(false) })
  }, [id])

  // Load resumes that belong to this report
  useEffect(() => {
    fetch('/api/resumes')
      .then(r => r.json())
      .then(data => setMatchedResumes((data || []).filter(r => r.report_id === id)))
      .catch(() => {})
  }, [id])

  const generateCV = async (reason) => {
    setCvJob({ status: 'running', lines: [], pdfFile: null, htmlFile: null })
    let jobId
    try {
      const resp = await fetch(`/api/reports/${id}/generate-cv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reason ? { overrideReason: reason } : {}),
      })
      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`
        try { msg = (await resp.json()).error || msg } catch { /* body wasn't JSON */ }
        throw new Error(msg)
      }
      ;({ jobId } = await resp.json())
    } catch (err) {
      setCvJob({ status: 'error', lines: [`Error: ${err.message}`], pdfFile: null })
      return
    }

    const es = new EventSource(`/api/pipeline/${jobId}/stream`)
    es.onmessage = e => {
      const data = JSON.parse(e.data)
      if (data.type === 'done') {
        es.close()
        setCvJob(prev => {
          const allText = prev.lines.join('')
          const pdfMatch = allText.match(/output\/(cv-[^\s'"]+\.pdf)/)
          const pdfFile = pdfMatch?.[1] ?? null
          const htmlFile = pdfFile ? pdfFile.replace(/\.pdf$/, '.html') : null
          return { ...prev, status: data.exitCode === 0 ? 'done' : 'error', pdfFile, htmlFile }
        })
        // Refresh matched resumes so newly generated files appear in sidebar
        fetch('/api/resumes')
          .then(r => r.json())
          .then(all => setMatchedResumes((all || []).filter(r => r.report_id === id)))
          .catch(() => {})
      } else if (data.type === 'usage') {
        setCvJob(prev => ({ ...prev, usage: { cost: data.cost_usd, tokensIn: data.input_tokens, tokensOut: data.output_tokens } }))
      } else if (data.type === 'out' || data.type === 'err') {
        setCvJob(prev => ({ ...prev, lines: [...prev.lines, data.text] }))
      }
    }
    es.onerror = () => {
      es.close()
      setCvJob(prev => ({ ...prev, status: 'error' }))
    }
  }

  return (
    <Layout>
      {/* Back + meta row */}
      <div style={{ marginBottom: '28px' }}>
        <button
          onClick={() => navigate(-1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: '13px', padding: '0', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          ← Back
        </button>

        {!loading && report && (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <h1 style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em', marginBottom: '4px' }}>
                  {report.company || id}
                </h1>
                <p style={{ color: '#6b7280', fontSize: '14px' }}>{report.role || 'Unknown role'}</p>
              </div>
              <ScorePill score={report.score} />
            </div>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '12px' }}>
              {report.status && (
                <span style={{ fontSize: '12px', color: '#6b7280', background: '#f3f4f6', padding: '2px 8px', borderRadius: '4px' }}>
                  {report.status}
                </span>
              )}
              {report.legitimacy && (
                <span style={{ fontSize: '12px', color: '#6b7280', background: '#f3f4f6', padding: '2px 8px', borderRadius: '4px' }}>
                  {report.legitimacy}
                </span>
              )}
              {report.date && (
                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                  {new Date(report.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </span>
              )}
              {report.url && (
                <a href={report.url} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#0070f3', textDecoration: 'none' }}>
                  View listing ↗
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {loading && <p style={{ color: '#9ca3af' }}>Loading…</p>}
      {error && <p style={{ color: '#dc2626' }}>Error: {error}</p>}

      {!loading && report && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: '20px', alignItems: 'start' }}>
          {/* Main report content */}
          <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '40px 48px' }}>
            <div className="report-content">
              <Markdown remarkPlugins={[remarkGfm]} components={{ code: CodeBlock }}>
                {report.full_markdown || report.content || 'No content available.'}
              </Markdown>
            </div>
          </div>

          {/* Sidebar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Meta
              </h3>
              <dl style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                <div>
                  <dt style={{ color: '#9ca3af', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>File</dt>
                  <dd style={{ color: '#374151', fontFamily: 'ui-monospace, monospace', fontSize: '12px', wordBreak: 'break-all' }}>{report.report_path}</dd>
                </div>
                {report.score && (
                  <div>
                    <dt style={{ color: '#9ca3af', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>Score</dt>
                    <dd><ScorePill score={report.score} /></dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Resumes */}
            <div style={{ background: '#fff', border: '1px solid #eaeaea', borderRadius: '8px', padding: '20px' }}>
              <h3 style={{ fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Resume
              </h3>

              {/* Existing matched resumes */}
              {matchedResumes.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
                  {matchedResumes.map(r => {
                    const extStyle = EXT_STYLE[r.ext] || { color: '#374151', background: '#f3f4f6' }
                    return (
                      <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                          <span style={{ flexShrink: 0, padding: '1px 5px', borderRadius: '3px', fontSize: '10px', fontWeight: 700, letterSpacing: '0.04em', color: extStyle.color, background: extStyle.background }}>
                            {r.ext}
                          </span>
                          <span style={{ fontSize: '11px', color: '#6b7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {r.name}
                          </span>
                        </div>
                        {r.ext === 'HTML' ? (
                          <button
                            onClick={() => navigate(`/resume/${encodeURIComponent(r.name)}`)}
                            style={{ flexShrink: 0, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '12px', color: '#0070f3', fontWeight: 500 }}
                          >
                            Edit →
                          </button>
                        ) : (
                          <a
                            href={`/api/preview/${encodeURIComponent(r.name)}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ flexShrink: 0, fontSize: '12px', color: '#0070f3', textDecoration: 'none', fontWeight: 500 }}
                          >
                            View ↗
                          </a>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {(!cvJob || cvJob.status === 'error') && report.score != null && report.score < 4.0 && (
                <div style={{ marginBottom: '10px', padding: '10px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px' }}>
                  <p style={{ fontSize: '12px', color: '#b91c1c', fontWeight: 600, marginBottom: '4px' }}>
                    Score {report.score}/5 — below the 4.0 threshold
                  </p>
                  <p style={{ fontSize: '11px', color: '#7f1d1d', marginBottom: '8px' }}>
                    A reason is required to generate a CV for this report.
                  </p>
                  <textarea
                    value={overrideReason}
                    onChange={e => setOverrideReason(e.target.value)}
                    placeholder="Why generate anyway? (e.g. equity upside, optionality, exploring the space)"
                    rows={2}
                    disabled={cvJob?.status === 'running'}
                    style={{ width: '100%', fontSize: '12px', padding: '6px', border: '1px solid #fca5a5', borderRadius: '4px', marginBottom: '8px', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}
                  />
                  <button
                    onClick={() => generateCV(overrideReason.trim())}
                    disabled={cvJob?.status === 'running' || !overrideReason.trim()}
                    style={{
                      width: '100%', padding: '8px 12px', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 500,
                      background: overrideReason.trim() ? '#b91c1c' : '#e5e7eb',
                      color: overrideReason.trim() ? '#fff' : '#9ca3af',
                      cursor: overrideReason.trim() ? 'pointer' : 'not-allowed',
                    }}
                  >
                    Generate anyway
                  </button>
                </div>
              )}

              {(!cvJob || cvJob.status === 'error') && !(report.score != null && report.score < 4.0) && (
                <button
                  onClick={() => generateCV()}
                  disabled={cvJob?.status === 'running'}
                  style={{ width: '100%', padding: '8px 12px', background: '#111', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}
                >
                  {matchedResumes.length > 0 ? 'Regenerate CV' : 'Generate CV'}
                </button>
              )}
              {cvJob?.status === 'error' && (
                <p style={{ marginTop: '8px', fontSize: '12px', color: '#dc2626' }}>Failed — check output below.</p>
              )}
              {cvJob?.status === 'running' && (
                <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>Generating… this takes ~1 min.</p>
              )}
              {cvJob && cvJob.lines.length > 0 && (
                <pre style={{ marginTop: '8px', fontSize: '10px', color: '#374151', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', padding: '8px', maxHeight: '160px', overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {cvJob.lines.join('')}
                </pre>
              )}
              {cvJob?.status === 'done' && !cvJob.pdfFile && (
                <p style={{ marginTop: '8px', fontSize: '12px', color: '#6b7280' }}>Done — check the Resumes tab.</p>
              )}
              {cvJob?.usage && (
                <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {cvJob.usage.cost != null && (
                    <span style={{ fontSize: '11px', color: '#059669', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '2px 7px', borderRadius: '4px', fontWeight: 600 }}>
                      ${cvJob.usage.cost.toFixed(4)}
                    </span>
                  )}
                  {cvJob.usage.tokensIn != null && (
                    <span style={{ fontSize: '11px', color: '#6b7280', background: '#f9fafb', border: '1px solid #e5e7eb', padding: '2px 7px', borderRadius: '4px' }}>
                      ↑ {(cvJob.usage.tokensIn / 1000).toFixed(1)}k in
                    </span>
                  )}
                  {cvJob.usage.tokensOut != null && (
                    <span style={{ fontSize: '11px', color: '#6b7280', background: '#f9fafb', border: '1px solid #e5e7eb', padding: '2px 7px', borderRadius: '4px' }}>
                      ↓ {(cvJob.usage.tokensOut / 1000).toFixed(1)}k out
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
