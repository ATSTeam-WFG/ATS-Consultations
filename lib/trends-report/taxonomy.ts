import type { ProblemTag } from '@/lib/types'

export interface TagMeta {
  label: string
  category: string
  description: string
}

export const TAG_META: Record<ProblemTag, TagMeta> = {
  order_entry: { label: 'Order Entry', category: 'Transaction Management', description: 'How new title orders are received, entered and set up in production systems.' },
  purchase_sale_agreement: { label: 'Purchase & Sale Agreements', category: 'Transaction Management', description: 'Receiving, reviewing and acting on purchase and sale agreements at the start of a file.' },
  closing_coordination: { label: 'Closing Coordination', category: 'Transaction Management', description: 'Scheduling, document preparation, deadlines and party communication around a closing.' },
  post_closing: { label: 'Post-Closing', category: 'Transaction Management', description: 'Recording, file finalization and follow-up after a closing.' },
  remittance: { label: 'Remittance', category: 'Risk & Compliance', description: 'Calculating, tracking and submitting premium remittances to underwriters.' },
  escrow_accounting: { label: 'Escrow Accounting', category: 'Risk & Compliance', description: 'Managing escrow funds, reconciliation and trust account accuracy.' },
  tps_automations: { label: 'Title Production Automation', category: 'Technology & Automation', description: 'Automating repetitive work inside title production software.' },
  integrations: { label: 'Integrations', category: 'Technology & Automation', description: 'Connecting title production software with the other systems an agency relies on.' },
  ai_adoption: { label: 'AI Adoption', category: 'Technology & Automation', description: 'Where and how to use artificial intelligence safely in title operations.' },
  marketing: { label: 'Marketing', category: 'Sales & Business Development', description: 'Promoting the agency, building brand awareness and producing content.' },
  crm_prospects: { label: 'CRM & Prospects', category: 'Sales & Business Development', description: 'Managing prospect pipelines and relationships with referral sources.' },
  lender_relations: { label: 'Lender Relations', category: 'Sales & Business Development', description: 'Relationships and communication with lenders and mortgage originators.' },
  realtor_relations: { label: 'Realtor Relations', category: 'Sales & Business Development', description: 'Building and maintaining referral relationships with real estate agents.' },
  reporting: { label: 'Reporting', category: 'Operations & Staffing', description: 'Visibility into performance, activity and key business metrics.' },
  compliance: { label: 'Compliance', category: 'Risk & Compliance', description: 'Meeting state, federal and underwriter requirements.' },
  wire_fraud_prevention: { label: 'Wire Fraud Prevention', category: 'Risk & Compliance', description: 'Protecting buyers, sellers and closing funds from fraud.' },
  policies: { label: 'Policy Issuance', category: 'Core Title Operations', description: 'Issuing title insurance policies and closing protection letters accurately and on time.' },
  title_search: { label: 'Title Search & Review', category: 'Core Title Operations', description: 'Searching, examining and reviewing title, surveys and legal descriptions.' },
  team_capacity: { label: 'Team Capacity', category: 'Operations & Staffing', description: 'Handling workload with current staffing, skills and processes.' },
  client_communication: { label: 'Client Communication', category: 'Client Experience', description: 'Keeping buyers, sellers and other parties informed through the closing process.' },
}

export function tagMeta(tag: string): TagMeta {
  return TAG_META[tag as ProblemTag] ?? {
    label: tag.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    category: 'Other',
    description: '',
  }
}

const PAIN_CATEGORY_RULES: [RegExp, ProblemTag][] = [
  [/fraud/, 'wire_fraud_prevention'],
  [/remit/, 'remittance'],
  [/escrow/, 'escrow_accounting'],
  [/post.?closing/, 'post_closing'],
  [/purchase|psa/, 'purchase_sale_agreement'],
  [/order entry/, 'order_entry'],
  [/^ai\b/, 'ai_adoption'],
  [/integration/, 'integrations'],
  [/crm|prospect|contact management|referral|account intelligence/, 'crm_prospects'],
  [/realtor/, 'realtor_relations'],
  [/lender/, 'lender_relations'],
  [/marketing|reputation|review generation/, 'marketing'],
  [/cpl|polic/, 'policies'],
  [/compliance|authorization/, 'compliance'],
  [/title search|title review|legal description|commitment|survey|property data/, 'title_search'],
  [/closing|deadline|transaction tracking/, 'closing_coordination'],
  [/report|analytics/, 'reporting'],
  [/team|capacity|onboarding/, 'team_capacity'],
  [/communication/, 'client_communication'],
  [/tps|automation|efficiency/, 'tps_automations'],
]

export function painCategoryToTag(category: string | null | undefined): ProblemTag | null {
  const normalized = (category ?? '').toLowerCase().replace(/_/g, ' ').trim()
  return PAIN_CATEGORY_RULES.find(([pattern]) => pattern.test(normalized))?.[1] ?? null
}

export interface ToolFamily {
  name: string
  source: 'ats' | 'external'
}

const TOOL_RULES: [RegExp, ToolFamily][] = [
  [/^(dedicated )?qualia\b/, { name: 'Qualia (configuration and integration)', source: 'external' }],
  [/farbar|far\/bar|deadline/, { name: 'Deadline Tracker', source: 'ats' }],
  [/wfg ?prompts|myhomeprompts|wfg ai marketing/, { name: 'WFG Prompts', source: 'ats' }],
  [/field ?(mt|iq|eye|empty)|field management|baby crm/, { name: 'FieldMT / FieldIQ', source: 'ats' }],
  [/survey/, { name: 'Survey Intelligence Tool', source: 'ats' }],
  [/e-?remit|wfg remit/, { name: 'E-Remit', source: 'ats' }],
  [/legal description/, { name: 'Legal Description Tool', source: 'ats' }],
  [/softpro/, { name: 'SoftPro (configuration and automation)', source: 'external' }],
  [/simplifile/, { name: 'Simplifile', source: 'external' }],
  [/docusign|proof/, { name: 'DocuSign / Proof', source: 'external' }],
  [/copilot|microsoft 365|m365/, { name: 'Microsoft Copilot', source: 'external' }],
  [/claude/, { name: 'Claude', source: 'external' }],
  [/chatgpt/, { name: 'ChatGPT', source: 'external' }],
  [/alana|alanna/, { name: 'Alanna.ai', source: 'external' }],
  [/pythonic/, { name: 'Pythonic.ai', source: 'external' }],
  [/title ?track/, { name: 'TitleTrackr', source: 'external' }],
  [/title ?tools/, { name: 'TitleTools', source: 'external' }],
  [/resware/, { name: 'ResWare', source: 'external' }],
  [/notion/, { name: 'Notion', source: 'external' }],
  [/psa parser|document processing/, { name: 'PSA parsing / document processing', source: 'external' }],
]

export function toolFamily(name: string): ToolFamily | null {
  const normalized = name.toLowerCase()
  return TOOL_RULES.find(([pattern]) => pattern.test(normalized))?.[1] ?? null
}

const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky',
  LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}

export const STATE_NAMES = Object.values(STATES)

const CITY_STATES: Record<string, string> = {
  boston: 'Massachusetts',
  jacksonville: 'Florida',
  'palm coast': 'Florida',
  tallahassee: 'Florida',
}

export const UNKNOWN_STATE = 'Not specified'

export function stateFromLocation(location: string | null | undefined): string {
  const value = (location ?? '').trim()
  if (!value) return UNKNOWN_STATE
  const code = value.match(/\b([A-Z]{2})\s*(?:\d{5}(?:-\d{4})?)?$/)?.[1]
  if (code && STATES[code]) return STATES[code]
  const lower = value.toLowerCase()
  const named = STATE_NAMES
    .filter((name) => new RegExp(`\\b${name.toLowerCase()}$`).test(lower))
    .sort((a, b) => b.length - a.length)[0]
  if (named) return named
  const city = Object.keys(CITY_STATES).find((name) => lower.includes(name))
  return city ? CITY_STATES[city] : UNKNOWN_STATE
}
