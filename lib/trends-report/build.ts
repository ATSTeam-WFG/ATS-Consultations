import type { IntakeResponses, PainPoint, Severity, TitleAgentCategory, ToolRecommendationItem, TrendDirection } from '@/lib/types'
import { painCategoryToTag, stateFromLocation, tagMeta, toolFamily, UNKNOWN_STATE } from './taxonomy'

export type ReportEdition = 'internal' | 'public'

export interface AgentRow {
  id: string
  name: string
  agency_name: string | null
  category: TitleAgentCategory | null
  location: string | null
  wfg_rep: string | null
  contacts: { name?: string | null }[] | null
}

export interface AnalysisRow {
  summary: string | null
  pain_points: PainPoint[] | null
  problem_tags: string[] | null
  tool_recommendations: ToolRecommendationItem[] | null
  session: {
    id: string
    session_date: string
    session_type: string | null
    duration_minutes: number | null
    rep_name: string | null
    created_at: string
  }
  agent: AgentRow
}

export interface IntakeRow {
  agent_id: string
  responses: IntakeResponses | null
  submitted_at: string
}

export interface PlaybookRow {
  title: string
  description: string | null
  expected_outcome: string | null
  estimated_weeks: number | null
  trigger_tags: string[] | null
}

export type SeverityCounts = Record<Severity, number>

export interface ReportPainPoint extends PainPoint {
  tag: string | null
  agency: string
}

export interface ReportConsultation {
  ref: string
  agency: string
  tier: TitleAgentCategory | null
  state: string
  date: string
  type: string
  durationMinutes: number | null
  rep: string | null
  summary: string | null
  tags: string[]
  painPoints: ReportPainPoint[]
  tools: ToolRecommendationItem[]
}

export interface ReportPattern {
  tag: string
  label: string
  category: string
  description: string
  consultations: number
  sharePct: number
  agencies: number
  avgSeverity: number
  severityLabel: Severity
  direction: TrendDirection | null
  earlierSharePct: number | null
  laterSharePct: number | null
  painSeverity: SeverityCounts
  painPoints: ReportPainPoint[]
}

export interface CountRow {
  label: string
  count: number
}

export interface TrendsReport {
  period: { from: string; to: string }
  totals: {
    consultations: number
    agencies: number
    painPoints: number
    recommendations: number
    hours: number
    states: number
    zoom: number
    walkIn: number
  }
  patterns: ReportPattern[]
  categories: { name: string; mentions: number; patterns: number }[]
  severity: SeverityCounts
  tiers: { tier: string; agencies: number; consultations: number }[]
  heatmap: { tag: string; label: string; counts: Record<string, number> }[]
  months: CountRow[]
  states: CountRow[]
  intake: { responses: number; software: CountRow[]; volume: CountRow[]; teamSize: CountRow[] }
  tools: { name: string; source: 'ats' | 'external'; consultations: number }[]
  otherRecommendations: number
  playbooks: PlaybookRow[]
  consultations: ReportConsultation[]
  duplicatesExcluded: number
  directionSplitDate: string | null
}

export const TIERS = ['UNICORN', 'DIAMOND', 'GOLD', 'SILVER', 'PROSPECT'] as const
export const DIRECTION_THRESHOLD_PCT = 15
export const MIN_CONSULTATIONS_FOR_DIRECTION = 8

const SEVERITY_SCORE: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 }

function emptySeverity(): SeverityCounts {
  return { low: 0, medium: 0, high: 0, critical: 0 }
}

function severityOf(value: string | null | undefined): Severity {
  return value && value in SEVERITY_SCORE ? (value as Severity) : 'low'
}

export function severityLabel(avg: number): Severity {
  if (avg >= 3.5) return 'critical'
  if (avg >= 2.5) return 'high'
  if (avg >= 1.5) return 'medium'
  return 'low'
}

export function agencyKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,]/g, '')
    .replace(/\b(llc|inc|corp|pa)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function agencyName(agent: AgentRow): string {
  return (agent.agency_name?.trim() || agent.name).trim()
}

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100)
}

function tally(values: string[]): CountRow[] {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return Array.from(counts, ([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function dedupeAnalyses(rows: AnalysisRow[]): { rows: AnalysisRow[]; excluded: number } {
  const byKey = new Map<string, AnalysisRow>()
  for (const row of rows) {
    const key = `${agencyKey(agencyName(row.agent))}|${row.session.session_date}`
    const existing = byKey.get(key)
    if (!existing || row.session.created_at > existing.session.created_at) byKey.set(key, row)
  }
  const unique = Array.from(byKey.values()).sort((a, b) =>
    a.session.session_date.localeCompare(b.session.session_date) || a.session.id.localeCompare(b.session.id))
  return { rows: unique, excluded: rows.length - unique.length }
}

function buildMonths(dates: string[]): CountRow[] {
  const counts = new Map(tally(dates.map((d) => d.slice(0, 7))).map((r) => [r.label, r.count]))
  const months: CountRow[] = []
  let [year, month] = dates[0].split('-').map(Number)
  const last = dates[dates.length - 1].slice(0, 7)
  for (;;) {
    const label = `${year}-${String(month).padStart(2, '0')}`
    months.push({ label, count: counts.get(label) ?? 0 })
    if (label >= last) return months
    month += 1
    if (month > 12) { month = 1; year += 1 }
  }
}

function buildIntake(intakes: IntakeRow[], agentIds: Set<string>): TrendsReport['intake'] {
  const latest = new Map<string, IntakeRow>()
  for (const intake of intakes) {
    if (!agentIds.has(intake.agent_id)) continue
    const existing = latest.get(intake.agent_id)
    if (!existing || intake.submitted_at > existing.submitted_at) latest.set(intake.agent_id, intake)
  }
  const responses = Array.from(latest.values()).map((i) => i.responses ?? {})
  return {
    responses: responses.length,
    software: tally(responses.flatMap((r) => (Array.isArray(r.current_software) ? r.current_software : []))),
    volume: tally(responses.flatMap((r) => (r.monthly_volume ? [r.monthly_volume] : []))),
    teamSize: tally(responses.flatMap((r) => (r.team_size ? [r.team_size] : []))),
  }
}

export function buildTrendsReport(
  analysisRows: AnalysisRow[],
  intakes: IntakeRow[],
  playbooks: PlaybookRow[],
): TrendsReport | null {
  const { rows, excluded } = dedupeAnalyses(analysisRows)
  if (rows.length === 0) return null

  const consultations: ReportConsultation[] = rows.map((row, index) => {
    const agency = agencyName(row.agent)
    return {
      ref: String(index + 1),
      agency,
      tier: row.agent.category,
      state: stateFromLocation(row.agent.location),
      date: row.session.session_date,
      type: row.session.session_type === 'walk_in' ? 'Walk-in' : 'Zoom call',
      durationMinutes: row.session.duration_minutes,
      rep: row.agent.wfg_rep?.trim() || row.session.rep_name?.trim() || null,
      summary: row.summary,
      tags: Array.from(new Set(row.problem_tags ?? [])),
      painPoints: (row.pain_points ?? []).map((p) => ({
        ...p,
        severity: severityOf(p.severity),
        tag: painCategoryToTag(p.category),
        agency,
      })),
      tools: row.tool_recommendations ?? [],
    }
  })

  const total = consultations.length
  const directionReady = total >= MIN_CONSULTATIONS_FOR_DIRECTION
  const half = Math.floor(total / 2)
  const earlier = consultations.slice(0, half)
  const later = consultations.slice(half)
  const allPainPoints = consultations.flatMap((c) => c.painPoints)

  const latestByAgency = new Map<string, ReportConsultation>()
  for (const c of consultations) latestByAgency.set(agencyKey(c.agency), c)
  const agencies = Array.from(latestByAgency.values())

  const patterns: ReportPattern[] = tally(consultations.flatMap((c) => c.tags)).map(({ label: tag, count }) => {
    const matching = consultations.filter((c) => c.tags.includes(tag))
    const sessionAverages = matching.map((c) => c.painPoints.length === 0
      ? 1
      : c.painPoints.reduce((sum, p) => sum + SEVERITY_SCORE[p.severity], 0) / c.painPoints.length)
    const avgSeverity = sessionAverages.reduce((sum, v) => sum + v, 0) / sessionAverages.length
    const painPoints = allPainPoints
      .filter((p) => p.tag === tag)
      .sort((a, b) => SEVERITY_SCORE[b.severity] - SEVERITY_SCORE[a.severity])
    const painSeverity = emptySeverity()
    for (const p of painPoints) painSeverity[p.severity] += 1

    const earlierShare = (earlier.filter((c) => c.tags.includes(tag)).length / (earlier.length || 1)) * 100
    const laterShare = (later.filter((c) => c.tags.includes(tag)).length / (later.length || 1)) * 100
    const change = laterShare - earlierShare
    let direction: TrendDirection | null = null
    if (directionReady) {
      direction = change >= DIRECTION_THRESHOLD_PCT ? 'rising' : change <= -DIRECTION_THRESHOLD_PCT ? 'falling' : 'stable'
    }

    return {
      tag,
      ...tagMeta(tag),
      consultations: count,
      sharePct: pct(count, total),
      agencies: new Set(matching.map((c) => agencyKey(c.agency))).size,
      avgSeverity: Math.round(avgSeverity * 100) / 100,
      severityLabel: severityLabel(avgSeverity),
      direction,
      earlierSharePct: directionReady ? Math.round(earlierShare) : null,
      laterSharePct: directionReady ? Math.round(laterShare) : null,
      painSeverity,
      painPoints,
    }
  })

  const categoryMap = new Map<string, { mentions: number; patterns: number }>()
  for (const p of patterns) {
    const entry = categoryMap.get(p.category) ?? { mentions: 0, patterns: 0 }
    categoryMap.set(p.category, { mentions: entry.mentions + p.consultations, patterns: entry.patterns + 1 })
  }

  const severity = emptySeverity()
  for (const p of allPainPoints) severity[p.severity] += 1

  const tiers = TIERS.map((tier) => ({
    tier,
    agencies: agencies.filter((a) => a.tier === tier).length,
    consultations: consultations.filter((c) => c.tier === tier).length,
  })).filter((t) => t.consultations > 0)

  const heatmap = patterns.map((p) => ({
    tag: p.tag,
    label: p.label,
    counts: Object.fromEntries(tiers.map(({ tier }) => [
      tier,
      consultations.filter((c) => c.tier === tier && c.tags.includes(p.tag)).length,
    ])),
  }))

  const toolMap = new Map<string, { source: 'ats' | 'external'; refs: Set<string> }>()
  let otherRecommendations = 0
  for (const c of consultations) {
    for (const tool of c.tools) {
      const family = toolFamily(tool.name)
      if (!family) { otherRecommendations += 1; continue }
      const entry = toolMap.get(family.name) ?? { source: family.source, refs: new Set<string>() }
      entry.refs.add(c.ref)
      toolMap.set(family.name, entry)
    }
  }

  const states = tally(agencies.map((a) => a.state))
  const dates = consultations.map((c) => c.date)

  return {
    period: { from: dates[0], to: dates[dates.length - 1] },
    totals: {
      consultations: total,
      agencies: agencies.length,
      painPoints: allPainPoints.length,
      recommendations: consultations.reduce((sum, c) => sum + c.tools.length, 0),
      hours: Math.round(consultations.reduce((sum, c) => sum + (c.durationMinutes ?? 0), 0) / 60),
      states: states.filter((s) => s.label !== UNKNOWN_STATE).length,
      zoom: consultations.filter((c) => c.type === 'Zoom call').length,
      walkIn: consultations.filter((c) => c.type === 'Walk-in').length,
    },
    patterns,
    categories: Array.from(categoryMap, ([name, v]) => ({ name, ...v })).sort((a, b) => b.mentions - a.mentions),
    severity,
    tiers,
    heatmap,
    months: buildMonths(dates),
    states,
    intake: buildIntake(intakes, new Set(rows.map((r) => r.agent.id))),
    tools: Array.from(toolMap, ([name, v]) => ({ name, source: v.source, consultations: v.refs.size }))
      .sort((a, b) => b.consultations - a.consultations || a.name.localeCompare(b.name)),
    otherRecommendations,
    playbooks,
    consultations,
    duplicatesExcluded: excluded,
    directionSplitDate: directionReady ? later[0].date : null,
  }
}
