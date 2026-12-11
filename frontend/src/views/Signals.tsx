import { useMemo, useState } from 'react'
import { ArrowUpRight, Cpu, Eye, GraduationCap, Plane, ShieldAlert } from 'lucide-react'
import { useApi, type Signal } from '../lib/api'
import { inr } from '../lib/format'
import { Link } from '../lib/router'
import { Badge, ErrorBox, EvList, Kpi, Loading, PageHeader, ScoreBar, UrgencyBadge, cx } from '../components/ui'

interface Resp { signals: Signal[]; summary: { total: number; pipeline_value: number; immediate: number; gated: number; by_rule: Record<string, number> } }

const RULE_META: Record<string, { icon: typeof Cpu; tone: string; text: string }> = {
  PROTOTYPE_TO_PRODUCTION: { icon: Cpu, tone: 'text-cobalt bg-blue-50 dark:bg-blue-950/60', text: 'Bought Orin Nano Super dev kits + recent hiring/funding → Orin NX / AGX production modules + PCB Stack' },
  PERCEPTION_STACK: { icon: Eye, tone: 'text-violet-700 bg-violet-50 dark:bg-violet-950/60', text: 'Jetson compute or Cobot without vision/ranging → Arducam Stereo + Industrial LiDAR' },
  DRONE_FLEET_SCALING: { icon: Plane, tone: 'text-teal-700 bg-teal-50 dark:bg-teal-950/60', text: 'Repeat motor-pack / survey-drone orders → Bulk Sourcing + Industrial 3D Printing' },
  LAB_TURNKEY_EXPANSION: { icon: GraduationCap, tone: 'text-amber-700 bg-amber-50 dark:bg-amber-950/60', text: 'University/R&D grant or STEAM lab launch → Build Box Turnkey Kits + YIHUA Soldering' },
}

export default function Signals() {
  const { data, error, loading } = useApi<Resp>('/api/signals/next-need')
  const [rule, setRule] = useState<string>('ALL')
  const [urg, setUrg] = useState<string>('ALL')
  const list = useMemo(() => (data?.signals ?? []).filter((s) => (rule === 'ALL' || s.rule === rule) && (urg === 'ALL' || s.urgency.startsWith(urg))), [data, rule, urg])
  if (error) return <ErrorBox error={error} />
  if (loading && !data) return <Loading label="Evaluating signal rules" />
  if (!data) return null
  return (
    <div>
      <PageHeader eyebrow="Workflow 4" title="Next-Need Signals" subtitle="Deterministic, domain-authentic rules over purchase history, public triggers and support state. Any account with an unresolved Critical ticket is gated as “Resolve Support First”." />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label="Active Signals" value={data.summary.total} />
        <Kpi label="Signal Pipeline" value={inr(data.summary.pipeline_value)} tone="cobalt" />
        <Kpi label="Immediate (0-30d)" value={data.summary.immediate} tone="alert" />
        <Kpi label="Support-Gated" value={data.summary.gated} tone="review" hint="Resolve Support First" />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Object.entries(RULE_META).map(([k, m]) => {
          const Icon = m.icon
          const title = data.signals.find((s) => s.rule === k)?.title ?? k
          const on = rule === k
          return (
            <button key={k} onClick={() => setRule(on ? 'ALL' : k)} className={cx('card p-3.5 text-left transition hover:border-blue-200', on && 'border-cobalt ring-2 ring-cobalt/15')}>
              <div className="flex items-center gap-2"><span className={cx('grid h-7 w-7 place-items-center rounded-lg', m.tone)}><Icon className="h-3.5 w-3.5" /></span><span className="text-[13px] font-semibold">{title}</span><span className="num ml-auto text-[13px] text-slate-500">{data.signals.filter((s) => s.rule === k).length}</span></div>
              <p className="mt-2 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">{m.text}</p>
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="eyebrow mr-1">Urgency</span>
        {['ALL', 'Immediate', 'Near-Term', 'Quarterly'].map((u) => <button key={u} onClick={() => setUrg(u)} className={cx('rounded-full border px-2.5 py-0.5 text-[12px]', urg === u ? 'border-ink bg-ink text-white dark:border-blue-600 dark:bg-blue-600' : 'border-hairline text-slate-600 dark:border-slate-700 dark:text-slate-400')}>{u === 'ALL' ? 'All' : u}</button>)}
        <span className="num ml-auto text-[12px] text-slate-400">{list.length} shown</span>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {list.map((s) => {
          const m = RULE_META[s.rule]
          const Icon = m?.icon ?? Cpu
          return (
            <article key={s.id} className={cx('card p-4', s.gate && 'border-red-200 dark:border-red-900')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/briefs/${s.account_id}`} className="text-[14px] font-semibold hover:text-cobalt">{s.account_name}</Link>
                  <div className="text-[12px] text-slate-500">{s.vertical} · {s.region} · health <span className="num">{s.health}</span></div>
                </div>
                <div className="text-right"><div className="num text-[17px] font-semibold">{inr(s.est_value)}</div><div className="text-[10.5px] uppercase tracking-wide text-slate-400">est. deal</div></div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5"><span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium', m?.tone)}><Icon className="h-3 w-3" />{s.title}</span><UrgencyBadge urgency={s.urgency} />{s.gate && <Badge tone="alert"><ShieldAlert className="h-3 w-3" />{s.gate}</Badge>}</div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">{s.rationale}</p>
              {s.gate && <div className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] text-red-800 dark:bg-red-950/40 dark:text-red-300">Blocked by: {s.gate_detail} <EvList ids={s.gate_evidence} /></div>}
              <div className="mt-3 flex flex-wrap gap-1.5">{s.recommended.map((r) => <span key={r.sku} className="rounded-lg border border-hairline px-2 py-1 text-[11.5px] dark:border-slate-700"><span className="num block text-[10px] text-slate-400">{r.sku}</span>{r.name.split(' (')[0]} <span className="num text-slate-500">· {inr(r.unit_price)}</span></span>)}</div>
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-hairline pt-3 dark:border-slate-800">
                <span className="text-[11.5px] text-slate-500">Trigger evidence</span><EvList ids={s.trigger_evidence} max={5} />
                <div className="ml-auto flex items-center gap-2"><span className="text-[11.5px] text-slate-500">Confidence</span><ScoreBar value={s.confidence * 100} className="w-16" tone={s.confidence >= 0.8 ? 'verified' : 'cobalt'} /><span className="num text-[12px]">{Math.round(s.confidence * 100)}%</span>
                  <Link to={`/briefs/${s.account_id}`} className="text-cobalt" title="Open Account Brief"><ArrowUpRight className="h-4 w-4" /></Link></div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
