import Anthropic from '@anthropic-ai/sdk'
import { renderToBuffer } from '@react-pdf/renderer'
import { NextResponse } from 'next/server'
import { TrendsReportDocument } from '@/components/report/TrendsReportDocument'
import { createServerSupabaseClient, createServiceRoleClient } from '@/lib/supabase'
import { buildTrendsReport, type AgentRow, type AnalysisRow, type IntakeRow, type PlaybookRow } from '@/lib/trends-report/build'
import { writeAnonymizedConsultations, writeNarrative, writePatternInsights } from '@/lib/trends-report/narrative'
import { collectPrivacyTerms, toPublicReport } from '@/lib/trends-report/privacy'

export const maxDuration = 300

type AnalysisQueryRow = Omit<AnalysisRow, 'session' | 'agent'> & {
  sessions: AnalysisRow['session'] & { agents: AgentRow }
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
}

function settled<T>(result: PromiseSettledResult<T>, label: string): T | null {
  if (result.status === 'fulfilled') return result.value
  console.error(`Trends report: ${label} failed`, result.reason)
  return null
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null) as { edition?: unknown; from?: unknown; to?: unknown } | null
  const edition = body?.edition
  const from = body?.from ?? null
  const to = body?.to ?? null
  if (edition !== 'internal' && edition !== 'public') {
    return NextResponse.json({ error: 'edition must be internal or public' }, { status: 400 })
  }
  if ((from !== null && !isIsoDate(from)) || (to !== null && !isIsoDate(to))) {
    return NextResponse.json({ error: 'Dates must use the format YYYY-MM-DD' }, { status: 400 })
  }
  if (from && to && from > to) {
    return NextResponse.json({ error: 'The start date must be before the end date' }, { status: 400 })
  }

  const db = createServiceRoleClient()
  let analysesQuery = db
    .from('session_analysis')
    .select('summary, pain_points, problem_tags, tool_recommendations, sessions!inner(id, session_date, session_type, duration_minutes, rep_name, created_at, agents!inner(id, name, agency_name, category, location, wfg_rep, contacts))')
  if (from) analysesQuery = analysesQuery.gte('sessions.session_date', from)
  if (to) analysesQuery = analysesQuery.lte('sessions.session_date', to)

  const [analyses, agents, intakes, playbooks] = await Promise.all([
    analysesQuery,
    db.from('agents').select('id, name, agency_name, category, location, wfg_rep, contacts'),
    db.from('agent_intakes').select('agent_id, responses, submitted_at'),
    db.from('playbooks').select('title, description, expected_outcome, estimated_weeks, trigger_tags').eq('status', 'published').order('title'),
  ])
  const queryError = analyses.error ?? agents.error ?? intakes.error ?? playbooks.error
  if (queryError) return NextResponse.json({ error: queryError.message }, { status: 500 })

  const rows = ((analyses.data ?? []) as unknown as AnalysisQueryRow[]).map(({ sessions, ...analysis }) => {
    const { agents: agent, ...session } = sessions
    return { ...analysis, session, agent }
  })
  const report = buildTrendsReport(rows, (intakes.data ?? []) as IntakeRow[], (playbooks.data ?? []) as PlaybookRow[])
  if (!report) {
    return NextResponse.json({ error: 'There are no analyzed consultations in this period' }, { status: 404 })
  }

  try {
    const isPublic = edition === 'public'
    const terms = collectPrivacyTerms((agents.data ?? []) as AgentRow[], rows.map((r) => r.session.rep_name))
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

    const [narrativeResult, insightsResult, textsResult] = await Promise.allSettled([
      writeNarrative(client, report, edition, terms),
      writePatternInsights(client, report, edition, terms),
      isPublic ? writeAnonymizedConsultations(client, report, terms) : Promise.resolve({}),
    ])
    const narrative = settled(narrativeResult, 'narrative')
    const insights = settled(insightsResult, 'pattern insights')
    const texts = settled(textsResult, 'anonymized consultations') ?? {}

    const incomplete = !narrative || narrative.executiveSummary.length === 0 || !insights
      || (isPublic && Object.keys(texts).length < report.consultations.length)

    const generatedOn = new Date().toISOString().slice(0, 10)
    const buffer = await renderToBuffer(TrendsReportDocument({
      report: isPublic ? toPublicReport(report, texts) : report,
      edition,
      narrative,
      insights: insights ?? {},
      generatedOn,
    }))

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="ATS-Trends-Report-${isPublic ? 'Public' : 'Internal'}-${generatedOn}.pdf"`,
        'X-Report-Incomplete': String(incomplete),
      },
    })
  } catch (err) {
    console.error('Trends report failed', err)
    return NextResponse.json({ error: 'The report could not be created. Please try again.' }, { status: 500 })
  }
}
