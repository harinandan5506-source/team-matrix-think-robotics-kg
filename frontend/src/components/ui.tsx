import type { ReactNode } from 'react'
import { AlertTriangle, BadgeCheck, Loader2, ShieldCheck } from 'lucide-react'
import { useUi } from '../lib/ui-store'
import { SOURCE_LABEL, SOURCE_TONE } from '../lib/format'

export function cx(...c: (string | false | null | undefined)[]) { return c.filter(Boolean).join(' ') }

export function Card({ title, eyebrow, action, children, className, bodyClass }: {
  title?: ReactNode; eyebrow?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string
}) {
  return (
    <section className={cx('card', className)}>
      {(title || action || eyebrow) && (
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3 dark:border-slate-800">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow mb-0.5">{eyebrow}</div>}
            {title && <h3 className="card-title truncate">{title}</h3>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={cx('p-4', bodyClass)}>{children}</div>
    </section>
  )
}

export function Kpi({ label, value, hint, tone = 'ink', icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'ink' | 'cobalt' | 'verified' | 'review' | 'alert'; icon?: ReactNode }) {
  const toneCls = { ink: 'text-ink dark:text-slate-100', cobalt: 'text-cobalt dark:text-blue-400', verified: 'text-verified dark:text-emerald-400', review: 'text-review dark:text-amber-400', alert: 'text-alert dark:text-red-400' }[tone]
  return (
    <div className="card px-4 py-3.5">
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className={cx('num mt-1.5 text-[22px] font-semibold leading-none tracking-tight', toneCls)}>{value}</div>
      {hint && <div className="mt-1.5 text-[12px] text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'slate', className, mono }: { children: ReactNode; tone?: 'slate' | 'cobalt' | 'verified' | 'review' | 'alert' | 'violet' | 'teal'; className?: string; mono?: boolean }) {
  const t = {
    slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    cobalt: 'bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900',
    verified: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900',
    review: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
    alert: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-900',
    teal: 'bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-900',
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset', t, mono && 'font-mono tabular-nums', className)}>{children}</span>
}

export function EvChip({ id }: { id: string }) {
  const { openEvidence } = useUi()
  const isSrc = id.startsWith('SRC')
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); openEvidence(id) }}
      className={cx('inline-flex items-center whitespace-nowrap rounded px-1 py-px font-mono text-[10.5px] font-medium tabular-nums ring-1 ring-inset transition',
        isSrc ? 'bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
              : 'bg-blue-50/70 text-cobalt ring-blue-200 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-900')}
      title={`Open provenance for ${id}`}
    >[{id}]</button>
  )
}

export function EvList({ ids, max = 6 }: { ids: string[]; max?: number }) {
  if (!ids?.length) return null
  const shown = ids.slice(0, max)
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {shown.map((e) => <EvChip key={e} id={e} />)}
      {ids.length > max && <span className="text-[11px] text-slate-400">+{ids.length - max}</span>}
    </span>
  )
}

export function SourceTag({ source }: { source: string }) {
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-medium ring-1 ring-inset', SOURCE_TONE[source] ?? SOURCE_TONE.CRM_MASTER)}>{SOURCE_LABEL[source] ?? source}</span>
}

export function GstinPill({ gstin, state, valid = true }: { gstin: string; state?: string; valid?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-lg border px-2 py-1', valid ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/40' : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40')}
      title={valid ? 'Offline format + Luhn mod-36 checksum verified' : 'Checksum failed — quarantined'}>
      {valid ? <BadgeCheck className="h-3.5 w-3.5 text-verified" /> : <AlertTriangle className="h-3.5 w-3.5 text-alert" />}
      <span className="num text-[11.5px] font-medium text-ink dark:text-slate-100">{gstin}</span>
      {state && <span className="text-[11px] text-slate-500 dark:text-slate-400">{state}</span>}
    </span>
  )
}

export function HonestyBadge({ text }: { text: string }) {
  return (
    <div className="inline-flex items-start gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11.5px] leading-snug text-emerald-800 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900">
      <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  )
}

export function SeverityBadge({ severity }: { severity: string }) {
  const tone = severity === 'Critical' ? 'alert' : severity === 'High' ? 'review' : severity === 'Medium' ? 'cobalt' : 'slate'
  return <Badge tone={tone}>{severity}</Badge>
}

export function UrgencyBadge({ urgency }: { urgency: string }) {
  const tone = urgency.startsWith('Immediate') ? 'alert' : urgency.startsWith('Near') ? 'review' : 'slate'
  return <Badge tone={tone}>{urgency}</Badge>
}

export function ScoreBar({ value, max = 100, tone = 'cobalt', className }: { value: number; max?: number; tone?: 'cobalt' | 'verified' | 'review' | 'alert'; className?: string }) {
  const w = Math.max(0, Math.min(100, (value / max) * 100))
  const c = { cobalt: 'bg-cobalt', verified: 'bg-verified', review: 'bg-review', alert: 'bg-alert' }[tone]
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800', className)}>
      <div className={cx('h-full rounded-full transition-all', c)} style={{ width: `${w}%` }} />
    </div>
  )
}

export function HealthRing({ value, size = 56 }: { value: number; size?: number }) {
  const r = (size - 8) / 2
  const c = 2 * Math.PI * r
  const color = value >= 75 ? '#059669' : value >= 50 ? '#D97706' : '#DC2626'
  return (
    <svg width={size} height={size} className="shrink-0" role="img" aria-label={`Health ${value}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth={6} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-ink font-mono text-[14px] font-semibold dark:fill-slate-100">{value}</text>
    </svg>
  )
}

export function Loading({ label = 'Loading live graph data' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-[13px] text-slate-500"><Loader2 className="h-4 w-4 animate-spin text-cobalt" />{label}…</div>
  )
}

export function ErrorBox({ error }: { error: string }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">API error: {error}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-hairline px-4 py-8 text-center text-[13px] text-slate-500 dark:border-slate-700">{children}</div>
}

export function PageHeader({ title, subtitle, action, eyebrow }: { title: string; subtitle?: ReactNode; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="eyebrow mb-1 text-cobalt dark:text-blue-400">{eyebrow}</div>}
        <h1 className="text-[22px] font-semibold tracking-tight text-ink dark:text-slate-50">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-[13.5px] text-slate-ink dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  )
}

export const CHART_INK = '#64748B'
export const CHART_GRID = '#E2E8F0'
