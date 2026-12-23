'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Loader2, X } from 'lucide-react'
import type { ReportEdition } from '@/lib/trends-report/build'

type Period = 'all' | '30' | '90' | 'year' | 'custom'

const EDITIONS: { value: ReportEdition; label: string; hint: string }[] = [
  { value: 'internal', label: 'Internal', hint: 'Full detail with real agency names. Not for sharing outside WFG.' },
  { value: 'public', label: 'Public-safe', hint: 'Names and identifying details removed. Review before publishing.' },
]

const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom dates' },
]

function localIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function periodRange(period: Period, custom: { from: string; to: string }, today = new Date()) {
  if (period === 'custom') return { from: custom.from || null, to: custom.to || null }
  if (period === 'all') return { from: null, to: null }
  if (period === 'year') return { from: `${today.getFullYear()}-01-01`, to: localIsoDate(today) }
  const start = new Date(today)
  start.setDate(start.getDate() - Number(period))
  return { from: localIsoDate(start), to: localIsoDate(today) }
}

export function ExportReportButton() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [edition, setEdition] = useState<ReportEdition>('internal')
  const [period, setPeriod] = useState<Period>('all')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!exporting) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [exporting])

  function open() {
    setError(null)
    setNotice(null)
    dialogRef.current?.showModal()
  }

  async function exportReport() {
    setExporting(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/trends/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edition, ...periodRange(period, custom) }),
      })
      if (res.redirected) throw new Error('Your session has ended. Sign in again, then export.')
      if (!res.ok || !res.headers.get('Content-Type')?.includes('application/pdf')) {
        const body = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(body?.error ?? 'The report could not be created. Please try again.')
      }
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'ATS-Trends-Report.pdf'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice(res.headers.get('X-Report-Incomplete') === 'true'
        ? 'Report downloaded, but some AI-written text is missing. Export again to retry.'
        : 'Report downloaded.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The report could not be created. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const datesMissing = period === 'custom' && !custom.from && !custom.to

  return (
    <>
      <button type="button" className="btn-secondary" onClick={open}>
        <Download size={14} aria-hidden="true" />
        Export report
      </button>

      <dialog
        ref={dialogRef}
        className="export-dialog"
        aria-labelledby="export-title"
        onCancel={(e) => { if (exporting) e.preventDefault() }}
      >
        <div className="export-dialog-header">
          <h2 id="export-title">Export trends report</h2>
          <button type="button" className="export-dialog-close" aria-label="Close" disabled={exporting} onClick={() => dialogRef.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <fieldset className="export-options" disabled={exporting}>
          <legend className="form-label">Version</legend>
          {EDITIONS.map((option) => (
            <label key={option.value} className="export-option">
              <input type="radio" name="edition" value={option.value} checked={edition === option.value} onChange={() => setEdition(option.value)} />
              <span>
                <strong>{option.label}</strong>
                <span className="export-option-hint">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="form-group">
          <label className="form-label" htmlFor="export-period">Time period</label>
          <select id="export-period" className="form-input" value={period} disabled={exporting} onChange={(e) => setPeriod(e.target.value as Period)}>
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>

        {period === 'custom' && (
          <div className="export-dates">
            <div className="form-group">
              <label className="form-label" htmlFor="export-from">From</label>
              <input id="export-from" type="date" className="form-input" value={custom.from} max={custom.to || undefined} disabled={exporting} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="export-to">To</label>
              <input id="export-to" type="date" className="form-input" value={custom.to} min={custom.from || undefined} disabled={exporting} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            </div>
          </div>
        )}

        <div aria-live="polite">
          {exporting && <p className="export-status">Writing the report. This can take a minute or two, so keep this page open.</p>}
          {notice && <p className="export-status">{notice}</p>}
          {error && <p className="export-status export-status-error">{error}</p>}
        </div>

        <button type="button" className="btn-primary export-submit" disabled={exporting || datesMissing} onClick={exportReport}>
          {exporting ? <Loader2 size={14} className="export-spinner" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
          {exporting ? 'Creating PDF...' : 'Download PDF'}
        </button>
      </dialog>
    </>
  )
}
