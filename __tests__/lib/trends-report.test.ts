import { describe, expect, it } from 'vitest'
import { pdfSafe } from '@/components/report/TrendsReportDocument'
import { periodRange } from '@/components/trends/ExportReportButton'
import { buildTrendsReport, type AgentRow, type AnalysisRow } from '@/lib/trends-report/build'
import { hasOnlyKnownNumbers } from '@/lib/trends-report/narrative'
import { collectPrivacyTerms, findLeaks, OTHER_STATES, redact, toPublicReport } from '@/lib/trends-report/privacy'
import { painCategoryToTag, stateFromLocation, toolFamily } from '@/lib/trends-report/taxonomy'

function agent(name: string, extra: Partial<AgentRow> = {}): AgentRow {
  return { id: name, name, agency_name: name, category: 'GOLD', location: 'Tampa, FL', wfg_rep: 'Dana Reyes', contacts: [{ name: 'Marlon Quist' }], ...extra }
}

function row(id: number, date: string, tags: string[], owner = agent(`Zephyr${id} Title`), createdAt = '2026-01-01'): AnalysisRow {
  return {
    summary: `${owner.name} needs help.`,
    pain_points: [{ description: 'Slow', severity: 'high', category: 'CRM & Realtor Relations' }],
    problem_tags: tags,
    tool_recommendations: [
      { name: 'FieldIQ (Beta)', category: '', rationale: '', priority: 'high' },
      { name: 'FieldMT', category: '', rationale: '', priority: 'high' },
    ],
    session: { id: String(id), session_date: date, session_type: 'zoom_call', duration_minutes: 30, rep_name: null, created_at: createdAt },
    agent: owner,
  }
}

const eight = Array.from({ length: 8 }, (_, i) =>
  row(i, `2026-0${i + 1}-10`, i >= 4 ? ['marketing', 'compliance'] : ['order_entry', 'compliance']))

describe('buildTrendsReport', () => {
  it('returns null without consultations', () => {
    expect(buildTrendsReport([], [], [])).toBeNull()
  })

  it('counts a consultation once when one agency has two records for the same date', () => {
    const report = buildTrendsReport([
      row(1, '2025-11-06', ['compliance'], agent('Zephyr Title ', { id: 'a', category: 'SILVER' }), '2026-09-01'),
      row(2, '2025-11-06', ['compliance'], agent('Zephyr Title', { id: 'b', category: 'UNICORN' }), '2026-09-11'),
      row(3, '2026-09-11', ['compliance'], agent('Zephyr Title', { id: 'b', category: 'UNICORN' })),
    ], [], [])!
    expect(report.duplicatesExcluded).toBe(1)
    expect(report.totals).toMatchObject({ consultations: 2, agencies: 1 })
    expect(report.tiers).toEqual([{ tier: 'UNICORN', agencies: 1, consultations: 2 }])
    expect(report.months).toHaveLength(11)
  })

  it('derives direction from the earlier and later halves', () => {
    const report = buildTrendsReport(eight, [], [])!
    const direction = Object.fromEntries(report.patterns.map((p) => [p.tag, p.direction]))
    expect(direction).toEqual({ marketing: 'rising', order_entry: 'falling', compliance: 'stable' })
  })

  it('does not claim a direction for small samples', () => {
    const report = buildTrendsReport(eight.slice(0, 7), [], [])!
    expect(report.patterns.every((p) => p.direction === null)).toBe(true)
  })

  it('counts a product once per consultation across its names', () => {
    expect(buildTrendsReport(eight, [], [])!.tools).toEqual([{ name: 'FieldMT / FieldIQ', source: 'ats', consultations: 8 }])
  })
})

describe('taxonomy', () => {
  it.each([
    ['135 CHESTNUT RIDGE ROAD, Suite 1100 MONTVALE, NJ 07645', 'New Jersey'],
    ['Dedham, MA ', 'Massachusetts'],
    ['Fort Wayne, Indiana', 'Indiana'],
    ['Charleston, West Virginia', 'West Virginia'],
    ['Jacksonville, St. Augustine, Palm Coast', 'Florida'],
    [null, 'Not specified'],
  ])('reads the state from %s', (location, state) => {
    expect(stateFromLocation(location)).toBe(state)
  })

  it('maps free-text categories and tool names', () => {
    expect(painCategoryToTag('team_capacity')).toBe('team_capacity')
    expect(painCategoryToTag('Post-Closing Compliance')).toBe('post_closing')
    expect(painCategoryToTag('Expense Management')).toBeNull()
    expect(toolFamily('FieldIQ (Deadline Tracker)')?.name).toBe('Deadline Tracker')
    expect(toolFamily('Business Card Photo-to-Contact')).toBeNull()
  })
})

describe('privacy', () => {
  const terms = collectPrivacyTerms([agent('Zephyr Land Title, LLC')], ['Imani'])

  it('removes and detects agency, person and place names', () => {
    const text = 'Zephyr Land Title met Imani. Marlon and Dana joined from Tampa.'
    expect(findLeaks(text, terms, { allowStates: false }).length).toBeGreaterThan(0)
    expect(findLeaks(redact(text, terms), terms, { allowStates: false })).toEqual([])
  })

  it('flags unknown initials and state names', () => {
    expect(findLeaks('CTC uses AI in Florida', terms, { allowStates: false })).toEqual(['CTC', 'Florida'])
    expect(findLeaks('CRMs and AI in Florida', terms, { allowStates: true })).toEqual([])
  })

  it('leaves no identifying fields in the public report', () => {
    const owner = agent('Zephyr Land Title, LLC', { location: 'Reno, NV' })
    const report = buildTrendsReport([row(1, '2026-05-10', ['compliance'], owner)], [], [])!
    const output = JSON.stringify(toPublicReport(report, {}).consultations) + JSON.stringify(toPublicReport(report, {}).patterns)
    expect(output).not.toMatch(/Zephyr|Reno|Nevada|Dana|Marlon|2026-05-10/)
    expect(toPublicReport(report, {}).states).toEqual([{ label: OTHER_STATES, count: 1 }])
  })
})

describe('report text helpers', () => {
  it('rejects numbers that are not in the source figures', () => {
    expect(hasOnlyKnownNumbers('23 of 24 consultations', '{"a":23,"b":24}')).toBe(true)
    expect(hasOnlyKnownNumbers('up 59%', '{"a":33,"b":92}')).toBe(false)
  })

  it('replaces characters the PDF font cannot draw', () => {
    expect(pdfSafe({ a: ['A → B “ok” 😀'] })).toEqual({ a: ['A -> B “ok” '] })
  })

  it('turns period choices into dates', () => {
    const today = new Date(2026, 11, 23, 22)
    const none = { from: '', to: '' }
    expect(periodRange('all', none, today)).toEqual({ from: null, to: null })
    expect(periodRange('30', none, today)).toEqual({ from: '2026-11-23', to: '2026-12-23' })
    expect(periodRange('year', none, today)).toEqual({ from: '2026-01-01', to: '2026-12-23' })
    expect(periodRange('custom', { from: '2026-02-01', to: '' }, today)).toEqual({ from: '2026-02-01', to: null })
  })
})
