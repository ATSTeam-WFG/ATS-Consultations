import type { ReactNode } from 'react'
import { Document, Link, Page, StyleSheet, Text, View, type TextProps } from '@react-pdf/renderer'
import type { Severity } from '@/lib/types'
import {
  DIRECTION_THRESHOLD_PCT, MIN_CONSULTATIONS_FOR_DIRECTION,
  type CountRow, type ReportConsultation, type ReportEdition, type ReportPattern, type SeverityCounts, type TrendsReport,
} from '@/lib/trends-report/build'
import type { ReportNarrative } from '@/lib/trends-report/narrative'
import { tagMeta } from '@/lib/trends-report/taxonomy'

const NAVY = '#1a2744'
const GOLD = '#c4a574'
const GOLD_DARK = '#8a6d35'
const GOLD_TINT = '#faf6ef'
const INK = '#1f2937'
const MUTED = '#5b6472'
const RULE = '#e4e8f0'
const TRACK = '#eef1f6'

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low']
const SEVERITY_STYLE: Record<Severity, { backgroundColor: string; color: string }> = {
  critical: { backgroundColor: '#7f1d1d', color: '#ffffff' },
  high: { backgroundColor: '#fde8e8', color: '#a61b1b' },
  medium: { backgroundColor: '#fdf0d5', color: '#854d0e' },
  low: { backgroundColor: '#e3f4e8', color: '#166534' },
}

const s = StyleSheet.create({
  cover: { backgroundColor: '#0a0c10', padding: 56, justifyContent: 'center', color: '#ffffff', fontFamily: 'Helvetica' },
  coverBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: GOLD },
  coverKicker: { fontSize: 9, color: GOLD, letterSpacing: 2.5, marginBottom: 16 },
  coverTitle: { fontSize: 38, fontFamily: 'Helvetica-Bold', lineHeight: 1.15, marginBottom: 14 },
  coverPeriod: { fontSize: 14, color: '#d1d5db', marginBottom: 32 },
  coverRule: { width: 48, height: 2, backgroundColor: GOLD, marginBottom: 32 },
  coverStat: { fontSize: 12, color: '#d1d5db', lineHeight: 1.6 },
  coverFooter: { position: 'absolute', left: 56, right: 56, bottom: 44, fontSize: 9, color: '#9ca3af', lineHeight: 1.5 },
  page: { backgroundColor: '#ffffff', paddingTop: 46, paddingBottom: 60, paddingHorizontal: 48, fontSize: 10, fontFamily: 'Helvetica', color: INK },
  title: { fontSize: 21, fontFamily: 'Helvetica-Bold', color: NAVY, marginBottom: 5 },
  subtitle: { fontSize: 10, color: MUTED, lineHeight: 1.45, marginBottom: 18 },
  heading: { fontSize: 12.5, fontFamily: 'Helvetica-Bold', color: NAVY, marginBottom: 4 },
  caption: { fontSize: 8.5, color: MUTED, lineHeight: 1.4, marginBottom: 9 },
  section: { marginBottom: 22 },
  paragraph: { fontSize: 10.5, lineHeight: 1.55, marginBottom: 9 },
  row: { flexDirection: 'row' },
  bold: { fontFamily: 'Helvetica-Bold' },
  muted: { fontSize: 8.5, color: MUTED },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 22 },
  tile: { width: 166, border: `1 solid ${RULE}`, borderTop: `2 solid ${GOLD}`, borderRadius: 4, paddingVertical: 10, paddingHorizontal: 12 },
  tileValue: { fontSize: 22, fontFamily: 'Helvetica-Bold', color: NAVY, marginBottom: 4 },
  finding: { borderLeft: `2 solid ${GOLD}`, paddingLeft: 12, marginBottom: 13 },
  findingTitle: { fontSize: 11.5, fontFamily: 'Helvetica-Bold', color: NAVY, lineHeight: 1.35, marginBottom: 3 },
  body: { fontSize: 9.5, lineHeight: 1.5 },
  card: { border: `1 solid ${RULE}`, borderRadius: 5, padding: 12, marginBottom: 10 },
  badge: { fontSize: 7.5, fontFamily: 'Helvetica-Bold', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 3 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  barTrack: { flex: 1, height: 9, backgroundColor: TRACK, borderRadius: 2 },
  barFill: { height: 9, backgroundColor: NAVY, borderRadius: 2 },
  barValue: { width: 92, fontSize: 9, paddingLeft: 8 },
  tableHead: { flexDirection: 'row', backgroundColor: NAVY, color: '#ffffff', fontSize: 8, fontFamily: 'Helvetica-Bold', paddingVertical: 6, paddingHorizontal: 6 },
  tableRow: { flexDirection: 'row', alignItems: 'center', borderBottom: `0.5 solid ${RULE}`, fontSize: 8.5, paddingVertical: 5, paddingHorizontal: 6 },
  footer: { position: 'absolute', left: 48, right: 48, bottom: 26, flexDirection: 'row', justifyContent: 'space-between', borderTop: `1 solid ${RULE}`, paddingTop: 7, fontSize: 8, color: MUTED },
  note: { backgroundColor: GOLD_TINT, borderRadius: 4, padding: 10, fontSize: 9, lineHeight: 1.5, color: INK, marginBottom: 16 },
})

const SYMBOLS: Record<string, string> = { '→': '->', '←': '<-', '≥': 'at least ', '≤': 'at most ', '≈': 'about ', '−': '-', '‑': '-', '\u202f': ' ', '\u2009': ' ' }

export function pdfSafe<T>(value: T): T {
  if (typeof value === 'string') {
    return value
      .replace(/[→←≥≤≈−‑\u202f\u2009]/g, (c) => SYMBOLS[c])
      .replace(/[^\x09\x0a\x20-\x7e\xa0-\xff–—‘’“”•…€™]/g, '') as T
  }
  if (Array.isArray(value)) return value.map(pdfSafe) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, pdfSafe(v)])) as T
  }
  return value
}

function longDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

function shortMonth(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
}

function plural(count: number, noun: string): string {
  if (count === 1) return `1 ${noun}`
  return `${count} ${noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`}`
}

const keepWords = (word: string) => [word]

function P({ children, style = s.body }: { children: ReactNode; style?: TextProps['style'] }) {
  return <Text style={style} hyphenationCallback={keepWords}>{children}</Text>
}

function SeverityBadge({ severity }: { severity: Severity }) {
  return <Text style={[s.badge, SEVERITY_STYLE[severity]]}>{capitalize(severity)}</Text>
}

function directionText(pattern: ReportPattern): string {
  return pattern.direction ? capitalize(pattern.direction) : 'Not enough data'
}

function severityText(counts: SeverityCounts): string {
  return SEVERITIES.filter((sev) => counts[sev] > 0).map((sev) => `${counts[sev]} ${sev}`).join(', ')
}

function ReportPage({ id, title, subtitle, edition, children }: {
  id: string; title: string; subtitle: string; edition: ReportEdition; children: ReactNode
}) {
  return (
    <Page size="LETTER" style={s.page} bookmark={title} id={id}>
      <Text style={s.title}>{title}</Text>
      <P style={s.subtitle}>{subtitle}</P>
      {children}
      <View style={s.footer} fixed>
        <Text>{edition === 'public'
          ? 'ATS Consultations · Public-safe version · Review before publishing'
          : 'ATS Consultations · Internal use only · Names client agencies'}</Text>
        <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>
    </Page>
  )
}

function BarList({ rows, valueText, max }: { rows: CountRow[]; valueText: (row: CountRow) => string; max?: number }) {
  const scale = max ?? Math.max(...rows.map((r) => r.count), 1)
  return (
    <View>
      {rows.map((row) => (
        <View key={row.label} style={s.barRow} wrap={false}>
          <View style={{ width: 150, paddingRight: 8 }}><P style={{ fontSize: 9 }}>{row.label}</P></View>
          <View style={s.barTrack}>
            <View style={[s.barFill, { width: `${(row.count / scale) * 100}%` }]} />
          </View>
          <Text style={s.barValue}>{valueText(row)}</Text>
        </View>
      ))}
    </View>
  )
}

function Chart({ title, caption, children, newPage = false }: { title: string; caption: string; children: ReactNode; newPage?: boolean }) {
  return (
    <View style={s.section} wrap={false} break={newPage}>
      <Text style={s.heading}>{title}</Text>
      <P style={s.caption}>{caption}</P>
      {children}
    </View>
  )
}

function MonthChart({ months }: { months: CountRow[] }) {
  const max = Math.max(...months.map((m) => m.count), 1)
  return (
    <View style={[s.row, { alignItems: 'flex-end', gap: 4 }]}>
      {months.map((month, index) => {
        const showYear = index === 0 || month.label.endsWith('-01')
        return (
          <View key={month.label} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 8.5, marginBottom: 3 }}>{month.count}</Text>
            <View style={{ width: '70%', maxWidth: 26, height: Math.max((month.count / max) * 80, 1), backgroundColor: month.count > 0 ? NAVY : RULE, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
            <View style={{ width: '100%', height: 1, backgroundColor: RULE, marginBottom: 4 }} />
            <Text style={{ fontSize: 7.5, color: MUTED }}>{shortMonth(month.label)}</Text>
            <Text style={{ fontSize: 7.5, color: MUTED }}>{showYear ? month.label.slice(0, 4) : ' '}</Text>
          </View>
        )
      })}
    </View>
  )
}

const HEAT_STEPS = [
  { backgroundColor: '#f6f7fa', color: MUTED },
  { backgroundColor: '#dbe3f1', color: INK },
  { backgroundColor: '#a9bbd9', color: INK },
  { backgroundColor: '#5f7bab', color: '#ffffff' },
  { backgroundColor: NAVY, color: '#ffffff' },
]

function heatStep(share: number) {
  if (share === 0) return HEAT_STEPS[0]
  return HEAT_STEPS[Math.min(4, Math.max(1, Math.ceil(share * 4)))]
}

function TierHeatmap({ report }: { report: TrendsReport }) {
  return (
    <View>
      <View style={s.tableHead}>
        <Text style={{ width: 160 }}>Topic</Text>
        {report.tiers.map((t) => (
          <Text key={t.tier} style={{ flex: 1, textAlign: 'center' }}>{`${capitalize(t.tier)} (${t.consultations})`}</Text>
        ))}
      </View>
      {report.heatmap.map((row) => (
        <View key={row.tag} style={[s.row, { alignItems: 'center', marginTop: 2 }]} wrap={false}>
          <Text style={{ width: 166, fontSize: 8.5, paddingLeft: 6 }}>{row.label}</Text>
          {report.tiers.map((t) => (
            <Text key={t.tier} style={[heatStep(row.counts[t.tier] / t.consultations), { flex: 1, textAlign: 'center', fontSize: 8.5, paddingVertical: 4, marginLeft: 2 }]}>
              {row.counts[t.tier]}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

function PatternTable({ patterns }: { patterns: ReportPattern[] }) {
  return (
    <View style={s.section}>
      <View style={s.tableHead}>
        <Text style={{ flex: 1 }}>Topic</Text>
        <Text style={{ width: 76 }}>Consultations</Text>
        <Text style={{ width: 52 }}>Agencies</Text>
        <Text style={{ width: 66 }}>Avg. severity</Text>
        <Text style={{ width: 98 }}>Earlier to later half</Text>
        <Text style={{ width: 54 }}>Direction</Text>
      </View>
      {patterns.map((p) => (
        <View key={p.tag} style={s.tableRow} wrap={false}>
          <Text style={{ flex: 1 }}>{p.label}</Text>
          <Text style={{ width: 76 }}>{`${p.consultations} (${p.sharePct}%)`}</Text>
          <Text style={{ width: 52 }}>{p.agencies}</Text>
          <Text style={{ width: 66 }}>{`${p.avgSeverity.toFixed(1)} ${p.severityLabel}`}</Text>
          <Text style={{ width: 98 }}>{p.direction ? `${p.earlierSharePct}% to ${p.laterSharePct}%` : '-'}</Text>
          <Text style={[{ width: 54 }, p.direction === 'rising' || p.direction === 'falling' ? s.bold : {}]}>{directionText(p)}</Text>
        </View>
      ))}
    </View>
  )
}

function PatternCard({ pattern, insight }: { pattern: ReportPattern; insight?: string }) {
  const facts = [
    `${plural(pattern.consultations, 'consultation')} (${pattern.sharePct}%)`,
    plural(pattern.agencies, 'agency'),
    pattern.direction ? `${directionText(pattern)}: ${pattern.earlierSharePct}% to ${pattern.laterSharePct}%` : null,
  ].filter(Boolean).join('  ·  ')
  const challenges = severityText(pattern.painSeverity)

  return (
    <View style={s.card}>
      <View wrap={false}>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 3 }]}>
          <Text style={s.heading}>{pattern.label}</Text>
          <Text style={s.muted}>{pattern.category}</Text>
        </View>
        <Text style={[s.bold, { fontSize: 9, marginBottom: 6 }]}>{facts}</Text>
        <P>{insight ?? pattern.description}</P>
        {challenges !== '' && <Text style={[s.muted, { marginTop: 6 }]}>{`Specific challenges recorded: ${challenges}`}</Text>}
      </View>
      {pattern.painPoints.length > 0 && (
        <View style={{ marginTop: 8 }}>
          {pattern.painPoints.map((p, i) => (
            <PainPointRow key={i} severity={p.severity} text={p.description} source={p.agency} />
          ))}
        </View>
      )}
    </View>
  )
}

function PainPointRow({ severity, text, source }: { severity: Severity; text: string; source?: string }) {
  return (
    <View style={[s.row, { borderTop: `0.5 solid ${RULE}`, paddingVertical: 5 }]} wrap={false}>
      <View style={{ width: 52, alignItems: 'flex-start' }}><SeverityBadge severity={severity} /></View>
      <View style={{ flex: 1 }}>
        <P style={{ fontSize: 9, lineHeight: 1.4 }}>{text}</P>
        {source && <Text style={[s.muted, { fontSize: 8, marginTop: 2 }]}>{source}</Text>}
      </View>
    </View>
  )
}

function ConsultationEntry({ item, edition }: { item: ReportConsultation; edition: ReportEdition }) {
  const isPublic = edition === 'public'
  const facts = isPublic
    ? [item.date, item.type]
    : [
        longDate(item.date),
        item.type,
        item.durationMinutes ? `${item.durationMinutes} minutes` : null,
        item.tier ? `${capitalize(item.tier)} tier` : null,
        item.state,
        item.rep ? `WFG rep: ${item.rep}` : null,
      ]
  const topics = item.tags.map((t) => tagMeta(t).label).join(', ')

  return (
    <View style={s.card} wrap={!isPublic}>
      <View wrap={false}>
        <Text style={s.heading}>{`${item.ref}. ${item.agency}`}</Text>
        <Text style={[s.muted, { marginBottom: 7 }]}>{facts.filter(Boolean).join('  ·  ')}</Text>
        {item.summary && <P>{item.summary}</P>}
        <P style={{ fontSize: 8.5, color: MUTED, lineHeight: 1.4, marginTop: 6 }}>{`Topics: ${topics}`}</P>
      </View>
      {isPublic && item.painPoints.map((p, i) => (
        <View key={i} style={[s.row, { marginTop: i === 0 ? 7 : 3 }]}>
          <Text style={{ width: 10, fontSize: 9 }}>•</Text>
          <View style={{ flex: 1 }}><P style={{ fontSize: 9, lineHeight: 1.4 }}>{p.description}</P></View>
        </View>
      ))}
      {!isPublic && item.painPoints.length > 0 && (
        <View style={{ marginTop: 9 }}>
          <Text style={[s.bold, { fontSize: 9.5, color: NAVY, marginBottom: 4 }]} minPresenceAhead={40}>Challenges</Text>
          {item.painPoints.map((p, i) => <PainPointRow key={i} severity={p.severity} text={p.description} />)}
        </View>
      )}
      {!isPublic && item.tools.length > 0 && (
        <View style={{ marginTop: 9 }}>
          <Text style={[s.bold, { fontSize: 9.5, color: NAVY, marginBottom: 4 }]} minPresenceAhead={40}>What ATS recommended</Text>
          {item.tools.map((tool, i) => (
            <View key={i} style={{ borderTop: `0.5 solid ${RULE}`, paddingVertical: 5 }} wrap={false}>
              <Text style={[s.bold, { fontSize: 9, marginBottom: 2 }]}>{`${tool.name} (${tool.priority} priority)`}</Text>
              <P style={{ fontSize: 9, lineHeight: 1.4 }}>{tool.rationale}</P>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

const CONTENTS: [string, string][] = [
  ['findings', 'Key findings and story ideas'],
  ['trends', 'Trends at a glance'],
  ['details', 'Every topic in detail'],
  ['solutions', 'Solutions ATS recommended'],
  ['agencies', 'The agencies ATS serves'],
  ['consultations', 'Consultation by consultation'],
  ['method', 'How to read these figures'],
]

export interface TrendsReportDocumentProps {
  report: TrendsReport
  edition: ReportEdition
  narrative: ReportNarrative | null
  insights: Record<string, string>
  generatedOn: string
}

export function TrendsReportDocument(props: TrendsReportDocumentProps) {
  const { report, narrative, insights } = pdfSafe({ report: props.report, narrative: props.narrative, insights: props.insights })
  const { edition, generatedOn } = props
  const isPublic = edition === 'public'
  const { totals, patterns } = report
  const period = `${longDate(report.period.from)} to ${longDate(report.period.to)}`
  const [top, second] = patterns
  const summary = narrative?.executiveSummary.length ? narrative.executiveSummary : [
    `ATS completed ${plural(totals.consultations, 'consultation')} with ${plural(totals.agencies, 'title agency')} from ${period}.`,
    ...(top && second ? [`The most common topics were ${top.label} (${top.sharePct}% of consultations) and ${second.label} (${second.sharePct}%).`] : []),
  ]
  const hasFindings = Boolean(narrative && (narrative.headlines.length > 0 || narrative.angles.length > 0))
  const ofConsultations = (row: CountRow) => `${row.count} of ${totals.consultations} (${Math.round((row.count / totals.consultations) * 100)}%)`
  const atsTools = report.tools.filter((t) => t.source === 'ats')
  const externalTools = report.tools.filter((t) => t.source === 'external')
  const toRow = (t: { name: string; consultations: number }): CountRow => ({ label: t.name, count: t.consultations })
  const toolMax = Math.max(...report.tools.map((t) => t.consultations), 1)

  return (
    <Document title={`ATS Consultations Trends Report (${isPublic ? 'public-safe' : 'internal'})`} author="ATS Consultations" language="en-US">
      <Page size="LETTER" style={s.cover}>
        <View style={s.coverBar} />
        <Text style={s.coverKicker}>WFG · ATS CONSULTATIONS</Text>
        <P style={s.coverTitle}>What title agencies are asking for</P>
        <Text style={s.coverPeriod}>{period}</Text>
        <View style={s.coverRule} />
        <Text style={s.coverStat}>{`${plural(totals.consultations, 'consultation')} with ${plural(totals.agencies, 'title agency')}`}</Text>
        <Text style={s.coverStat}>{`${plural(totals.painPoints, 'challenge')} recorded across ${plural(patterns.length, 'topic')}`}</Text>
        <View style={s.coverFooter}>
          <Text style={{ color: GOLD }}>{isPublic ? 'Public-safe version: agency and personal names removed. Review before publishing.' : 'Internal use only: names client agencies. Do not share outside WFG.'}</Text>
          <Text>{`Created ${longDate(generatedOn)}`}</Text>
        </View>
      </Page>

      <ReportPage id="summary" title="Summary" subtitle={`ATS consultations from ${period}.`} edition={edition}>
        {summary.map((p, i) => <P key={i} style={s.paragraph}>{p}</P>)}
        <View style={[s.tiles, { marginTop: 10 }]}>
          {([
            [totals.consultations, 'consultations analyzed'],
            [totals.agencies, 'title agencies'],
            [totals.hours, 'hours of consultation'],
            [totals.painPoints, 'challenges recorded'],
            [totals.recommendations, 'recommendations made'],
            [totals.states, 'states represented'],
          ] as [number, string][]).map(([value, label]) => (
            <View key={label} style={s.tile}>
              <Text style={s.tileValue}>{value}</Text>
              <Text style={s.muted}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={s.heading}>In this report</Text>
        {CONTENTS.filter(([id]) => id !== 'findings' || hasFindings).map(([id, label]) => (
          <Link key={id} src={`#${id}`} style={{ fontSize: 10, color: GOLD_DARK, marginTop: 5 }}>{label}</Link>
        ))}
      </ReportPage>

      {hasFindings && narrative && (
        <ReportPage id="findings" title="Key findings and story ideas" subtitle="Written by AI from the figures in this report. Check the wording and the figures before quoting." edition={edition}>
          {narrative.headlines.map((h, i) => (
            <View key={i} style={s.finding} wrap={false}>
              <P style={s.findingTitle}>{h.headline}</P>
              <P>{h.support}</P>
            </View>
          ))}
          {narrative.angles.length > 0 && <Text style={[s.heading, { fontSize: 14, marginTop: 10, marginBottom: 9 }]} minPresenceAhead={80}>Story ideas</Text>}
          {narrative.angles.map((a, i) => (
            <View key={i} style={s.card} wrap={false}>
              <P style={s.findingTitle}>{a.title}</P>
              <P>{a.pitch}</P>
              <P style={{ fontSize: 9, color: MUTED, lineHeight: 1.45, marginTop: 5 }}>{`Evidence: ${a.evidence}`}</P>
            </View>
          ))}
        </ReportPage>
      )}

      <ReportPage id="trends" title="Trends at a glance" subtitle="Most consultations cover several topics, so percentages add up to more than 100%." edition={edition}>
        <Chart title="How often each topic came up" caption={`Number and share of the ${totals.consultations} consultations that covered each topic.`}>
          <BarList rows={patterns.map((p) => ({ label: p.label, count: p.consultations }))} max={totals.consultations} valueText={ofConsultations} />
        </Chart>
        <Chart title="Topics by area" caption="Total topic mentions in each area. One consultation can add several mentions.">
          <BarList rows={report.categories.map((c) => ({ label: c.name, count: c.mentions }))} valueText={(r) => plural(r.count, 'mention')} />
        </Chart>
        <Chart title="How serious the challenges were" caption={`Severity of the ${totals.painPoints} individual challenges, as rated by AI analysis of each consultation.`}>
          <BarList rows={SEVERITIES.map((sev) => ({ label: capitalize(sev), count: report.severity[sev] }))} valueText={(r) => `${r.count} (${Math.round((r.count / (totals.painPoints || 1)) * 100)}%)`} />
        </Chart>
        <Chart title="Consultations by month" caption="Number of consultations held each month.">
          <MonthChart months={report.months} />
        </Chart>
        <Chart title="All topics compared" caption={`Direction compares each topic's share of the earlier and later halves of the consultations. A change of ${DIRECTION_THRESHOLD_PCT} points or more counts as rising or falling.`} newPage>
          <PatternTable patterns={patterns} />
        </Chart>
        <Chart title="Topics by agency tier" caption="Consultations covering each topic, by WFG agency tier. Darker means a larger share of that tier's consultations. Tier totals are in brackets.">
          <TierHeatmap report={report} />
        </Chart>
      </ReportPage>

      <ReportPage id="details" title="Every topic in detail" subtitle={isPublic
        ? 'All topics, most common first, with an AI-written summary of what agencies said.'
        : 'All topics, most common first, with an AI-written summary and each challenge matched to the topic.'} edition={edition}>
        {patterns.map((p) => <PatternCard key={p.tag} pattern={p} insight={insights[p.tag]} />)}
      </ReportPage>

      <ReportPage id="solutions" title="Solutions ATS recommended" subtitle="Counts show recommendations made in consultations. They do not show that an agency bought or adopted a product." edition={edition}>
        {atsTools.length > 0 && (
          <Chart title="Built by WFG / ATS" caption="Consultations in which each solution was recommended.">
            <BarList rows={atsTools.map(toRow)} max={toolMax} valueText={(r) => plural(r.count, 'consultation')} />
          </Chart>
        )}
        {externalTools.length > 0 && (
          <Chart title="Third-party solutions" caption="Consultations in which each solution was recommended.">
            <BarList rows={externalTools.map(toRow)} max={toolMax} valueText={(r) => plural(r.count, 'consultation')} />
          </Chart>
        )}
        {report.otherRecommendations > 0 && (
          <P style={s.note}>{`A further ${plural(report.otherRecommendations, 'recommendation')} were one-off or agency-specific and are not charted.${isPublic ? '' : ' They appear in the consultation entries.'}`}</P>
        )}
        {report.playbooks.map((pb, i) => (
          <View key={pb.title} wrap={false}>
            {i === 0 && <Text style={[s.heading, { marginBottom: 8 }]}>Published ATS playbooks</Text>}
            <View style={s.card}>
            <P style={s.findingTitle}>{pb.title}</P>
            {pb.description && <P>{pb.description}</P>}
            {pb.expected_outcome && <P style={{ fontSize: 9.5, lineHeight: 1.5, marginTop: 5 }}>{`Goal: ${pb.expected_outcome}`}</P>}
            <P style={{ fontSize: 8.5, color: MUTED, lineHeight: 1.4, marginTop: 5 }}>
              {[
                pb.estimated_weeks ? `Planned length: ${plural(pb.estimated_weeks, 'week')}` : null,
                pb.trigger_tags?.length ? `Topics: ${pb.trigger_tags.map((t) => tagMeta(t).label).join(', ')}` : null,
              ].filter(Boolean).join('  ·  ')}
            </P>
            </View>
          </View>
        ))}
      </ReportPage>

      <ReportPage id="agencies" title="The agencies ATS serves" subtitle={`The ${plural(totals.agencies, 'agency')} that had an analyzed consultation in this period.`} edition={edition}>
        <Chart title="By WFG tier" caption="Agencies in each WFG tier. Prospects do not work with WFG yet.">
          <BarList rows={report.tiers.map((t) => ({ label: capitalize(t.tier), count: t.agencies }))} valueText={(r) => plural(r.count, 'agency')} />
        </Chart>
        <Chart title="By state" caption={isPublic ? 'States with fewer than 3 agencies are grouped to protect identities.' : 'Based on the location saved for each agency.'}>
          <BarList rows={report.states} valueText={(r) => plural(r.count, 'agency')} />
        </Chart>
        <Chart title="How consultations were held" caption="Number of consultations by format.">
          <BarList rows={[{ label: 'Zoom call', count: totals.zoom }, { label: 'Walk-in', count: totals.walkIn }].filter((r) => r.count > 0)} valueText={ofConsultations} />
        </Chart>
        {report.intake.responses >= 3 && (
          <View break>
            <Text style={[s.heading, { fontSize: 14 }]}>What agencies told us beforehand</Text>
            <P style={s.caption}>{`From ${report.intake.responses} pre-consultation questionnaires. This is a small group, so treat it as background only.`}</P>
            {([['Software in use', report.intake.software], ['Monthly transactions', report.intake.volume], ['Team size', report.intake.teamSize]] as [string, CountRow[]][])
              .filter(([, rows]) => rows.length > 0)
              .map(([title, rows]) => (
                <View key={title} style={{ marginBottom: 14 }} wrap={false}>
                  <Text style={[s.bold, { fontSize: 10, marginBottom: 6 }]}>{title}</Text>
                  <BarList rows={rows} max={report.intake.responses} valueText={(r) => plural(r.count, 'agency')} />
                </View>
              ))}
          </View>
        )}
      </ReportPage>

      <ReportPage id="consultations" title="Consultation by consultation" subtitle={isPublic
        ? 'Rewritten by AI to remove names, places and identifying details. Check each entry before publishing.'
        : 'Every analyzed consultation, oldest first, with all challenges and recommendations.'} edition={edition}>
        {report.consultations.map((c) => <ConsultationEntry key={c.ref} item={c} edition={edition} />)}
      </ReportPage>

      <ReportPage id="method" title="How to read these figures" subtitle="Useful before quoting anything in this report." edition={edition}>
        {[
          ['Who is included', 'Agencies that had a consultation with ATS (AI, Technology & Solutions). They are not a random sample, so the figures describe ATS clients and prospects, not the whole title industry.'],
          ['Where topics come from', 'AI reads the notes or transcript of each consultation and assigns topics from a fixed list of 20. It also records individual challenges and rates their severity.'],
          ['Average severity', 'Challenges are scored 1 (low) to 4 (critical). A topic\'s score is the average across the consultations that covered it, so it reflects those consultations overall, not only that topic.'],
          ['Direction', report.directionSplitDate
            ? `Consultations are put in date order and split into two halves${isPublic ? '' : `, with the later half starting ${longDate(report.directionSplitDate)}`}. A topic is rising or falling if its share changed by ${DIRECTION_THRESHOLD_PCT} points or more. With ${totals.consultations} consultations, a few conversations can change the result.`
            : `Not shown, because this period has fewer than ${MIN_CONSULTATIONS_FOR_DIRECTION} consultations.`],
          ['Recommendations', 'Different names for the same product are combined. For example, FieldIQ and FieldMT are counted together.'],
          ...(report.duplicatesExcluded > 0 ? [['Duplicates', `${plural(report.duplicatesExcluded, 'duplicate record')} (same agency, same date) ${report.duplicatesExcluded === 1 ? 'was' : 'were'} left out so no consultation is counted twice.`]] : []),
          ...(isPublic ? [['Privacy', 'Agency, client and staff names are removed automatically, then checked against the names in the ATS system. Unusual details could still hint at an agency, so a person should review the text before it is published.']] : []),
        ].map(([title, text]) => (
          <View key={title} style={{ marginBottom: 14 }} wrap={false}>
            <Text style={s.heading}>{title}</Text>
            <P>{text}</P>
          </View>
        ))}
      </ReportPage>
    </Document>
  )
}
