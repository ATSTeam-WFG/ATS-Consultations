import type { AgentRow, TrendsReport } from './build'
import { STATE_NAMES, UNKNOWN_STATE } from './taxonomy'

const GENERIC_AGENCY_WORDS = new Set([
  'title', 'agency', 'agencies', 'abstract', 'escrow', 'closing', 'land', 'law', 'trust', 'services', 'service',
  'group', 'associates', 'company', 'co', 'corp', 'inc', 'llc', 'pa', 'pc', 'and', 'of', 'the', 'to', 'at',
  'national', 'united', 'american', 'central', 'east', 'west', 'north', 'south', 'southern', 'northern', 'coast',
  'home', 'power', 'level', 'standard', 'capital', 'advantage', 'testing', 'feature', 'chain', 'wall', 'park',
  'settlement', 'insurance', 'legal', 'office', 'offices', 'partners', 'first', 'pro', 'tech',
])

const KNOWN_ACRONYMS = new Set([
  'AI', 'API', 'ATS', 'WFG', 'CRM', 'CPL', 'PSA', 'TPS', 'KPI', 'PDF', 'CSV', 'ROI', 'NPI',
  'ALTA', 'TRID', 'RESPA', 'TILA', 'CFPB', 'ACH', 'MLS', 'GIS', 'OCR', 'IDP', 'PR', 'US', 'IT', 'QA', 'QC', 'FAQ',
  'SMS', 'URL', 'CE', 'HOA', 'LLC', 'PII', 'SOP', 'FAR', 'BAR', 'II', 'DISC', 'HUD', 'CD', 'LE', 'EMD', 'ID',
  'UI', 'VA', 'FHA', 'REO', 'REMIT', 'QR', 'SEO', 'RON', 'FINCEN', 'DOI', 'MFA', 'SOC', 'SSO', 'AMS', 'TIPS',
])

export interface PrivacyTerms {
  agencies: string[]
  people: string[]
  places: string[]
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
}

function byLength(values: Iterable<string>): string[] {
  return Array.from(new Set(values)).filter((v) => v.length > 1).sort((a, b) => b.length - a.length)
}

function nameVariants(raw: string | null | undefined): string[] {
  const name = (raw ?? '').trim()
  if (!name) return []
  const parts = name.split(/[\s.]+/).filter((p) => p.length >= 3)
  return [name, ...parts.flatMap((p) => [p, titleCase(p)])]
}

export function collectPrivacyTerms(agents: AgentRow[], repNames: (string | null)[]): PrivacyTerms {
  const agencies: string[] = []
  const people: string[] = []
  const places: string[] = []

  for (const agent of agents) {
    for (const raw of [agent.name, agent.agency_name]) {
      const name = raw?.trim()
      if (!name) continue
      const withoutSuffix = name.replace(/[,\s]+(llc|inc|corp|p\.?a|co)\.?$/i, '').trim()
      const withoutTitle = withoutSuffix.replace(/\s+(title|title agency|land title|services)$/i, '').trim()
      agencies.push(name, withoutSuffix)
      if (withoutTitle.includes(' ')) agencies.push(withoutTitle)
      for (const word of name.split(/[^A-Za-z0-9'-]+/)) {
        if (word.length >= 3 && !/^\d+$/.test(word) && !GENERIC_AGENCY_WORDS.has(word.toLowerCase()) && !STATE_NAMES.includes(word)) {
          agencies.push(word)
        }
      }
    }
    people.push(...nameVariants(agent.wfg_rep), ...(agent.contacts ?? []).flatMap((c) => nameVariants(c.name)))
    for (const segment of (agent.location ?? '').split(',')) {
      const place = segment.replace(/\b[A-Z]{2}\s*\d{5}.*$/, '').replace(/\s+[A-Z]{2}$/, '').trim()
      if (place.length >= 4 && !/\d/.test(place) && !STATE_NAMES.includes(place)) places.push(place)
    }
  }
  for (const rep of repNames) people.push(...nameVariants(rep))

  return { agencies: byLength(agencies), people: byLength(people), places: byLength(places) }
}

function termPattern(term: string): RegExp {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(term)}(?![A-Za-z0-9])`, term.includes(' ') ? 'gi' : 'g')
}

export function redact(text: string, terms: PrivacyTerms): string {
  let result = text
  for (const term of terms.agencies) result = result.replace(termPattern(term), 'the agency')
  for (const term of terms.people) result = result.replace(termPattern(term), 'a team member')
  for (const term of terms.places) result = result.replace(termPattern(term), 'the local area')
  return result
}

export function findLeaks(text: string, terms: PrivacyTerms, options: { allowStates: boolean }): string[] {
  const leaks = [...terms.agencies, ...terms.people, ...terms.places].filter((term) => termPattern(term).test(text))
  for (const acronym of text.match(/\b[A-Z]{2,6}s?\b/g) ?? []) {
    if (!KNOWN_ACRONYMS.has(acronym.replace(/s$/, ''))) leaks.push(acronym)
  }
  if (!options.allowStates) leaks.push(...STATE_NAMES.filter((name) => termPattern(name).test(text)))
  return Array.from(new Set(leaks))
}

const MIN_AGENCIES_PER_STATE = 3
export const OTHER_STATES = 'Other / not specified'

export interface PublicTextByRef {
  [ref: string]: { summary: string; challenges: string[] }
}

function quarterOf(date: string): string {
  return `Q${Math.ceil(Number(date.slice(5, 7)) / 3)} ${date.slice(0, 4)}`
}

function agencyAlias(tier: string | null): string {
  return tier ? `${titleCase(tier)}-tier agency` : 'Title agency'
}

export function toPublicReport(report: TrendsReport, texts: PublicTextByRef): TrendsReport {
  const visible = report.states.filter((s) => s.label !== UNKNOWN_STATE && s.count >= MIN_AGENCIES_PER_STATE)
  const hidden = report.states.reduce((sum, s) => sum + s.count, 0) - visible.reduce((sum, s) => sum + s.count, 0)

  return {
    ...report,
    patterns: report.patterns.map((p) => ({ ...p, painPoints: [] })),
    states: hidden > 0 ? [...visible, { label: OTHER_STATES, count: hidden }] : visible,
    consultations: report.consultations.map((c) => ({
      ...c,
      agency: agencyAlias(c.tier),
      state: '',
      date: quarterOf(c.date),
      durationMinutes: null,
      rep: null,
      summary: texts[c.ref]?.summary ?? null,
      painPoints: (texts[c.ref]?.challenges ?? []).map((description) => ({
        description, severity: 'low', category: '', tag: null, agency: '',
      })),
      tools: [],
    })),
  }
}
