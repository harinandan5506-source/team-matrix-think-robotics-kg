import { useEffect, useState, type ReactNode } from 'react'
import {
  Activity, BadgeCheck, Briefcase, ChevronLeft, ChevronRight, Command, FlaskConical, Gauge, Map, Moon, Network,
  RotateCcw, ShieldCheck, Sparkles, Sun, Target, X, Zap, CheckCircle2, AlertTriangle, XCircle, PlayCircle,
} from 'lucide-react'
import { Link, useRouter } from '../lib/router'
import { useUi } from '../lib/ui-store'
import { bumpData, post, useApi } from '../lib/api'
import { cx } from './ui'

export const NAV = [
  { to: '/', label: 'Command Center', icon: Gauge },
  { to: '/graph', label: 'Knowledge Graph', icon: Network },
  { to: '/briefs', label: 'Account Briefs', icon: Briefcase },
  { to: '/territory', label: 'Territory Queries', icon: Map },
  { to: '/leads', label: 'Lead Discovery', icon: Target },
  { to: '/signals', label: 'Next-Need Signals', icon: Zap },
  { to: '/resolution', label: 'Resolution & Audit', icon: ShieldCheck },
  { to: '/ingest', label: 'Live Ingestion Sandbox', icon: FlaskConical },
]

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { path } = useRouter()
  const active = (to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`))
  return (
    <aside className={cx('sticky top-0 flex h-screen shrink-0 flex-col border-r border-hairline bg-white transition-[width] duration-200 dark:border-slate-800 dark:bg-slate-950', collapsed ? 'w-[68px]' : 'w-[240px]')}>
      <div className="flex h-14 items-center gap-2.5 border-b border-hairline px-4 dark:border-slate-800">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink text-white dark:bg-blue-600">
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="2.2" /><circle cx="18" cy="6" r="2.2" /><circle cx="12" cy="18" r="2.2" /><path d="M7.8 7.2 10.8 16M16.2 7.2 13.2 16M8.2 6h7.6" /></svg>
        </div>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-semibold tracking-tight">Think Robotics</div>
            <div className="truncate text-[11px] text-slate-500">Customer Knowledge Graph</div>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2.5">
        {NAV.map((n, i) => {
          const Icon = n.icon
          const on = active(n.to)
          return (
            <Link key={n.to} to={n.to} title={n.label}
              className={cx('group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                on ? 'bg-blue-50 text-cobalt dark:bg-blue-950/60 dark:text-blue-300' : 'text-slate-600 hover:bg-slate-50 hover:text-ink dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100')}>
              <Icon className={cx('h-[17px] w-[17px] shrink-0', on ? 'text-cobalt dark:text-blue-300' : 'text-slate-400 group-hover:text-slate-600')} />
              {!collapsed && <span className="truncate">{n.label}</span>}
              {!collapsed && <span className="ml-auto font-mono text-[10px] text-slate-300 dark:text-slate-600">{i + 1}</span>}
            </Link>
          )
        })}
      </nav>
      <div className="border-t border-hairline p-2.5 dark:border-slate-800">
        {!collapsed && (
          <div className="mb-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            CODERED '26 · E-Cell BMSIT&M<br />Track 6 · PS-01 Customer Knowledge Graph<br /><span className="text-slate-400">Synthetic demo dataset</span>
          </div>
        )}
        <button onClick={onToggle} className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-900" aria-label="Toggle sidebar">
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" />Collapse</>}
        </button>
      </div>
    </aside>
  )
}

interface Health { accounts: number; over_merged_clusters: number; raw_records: number }

function TopBar() {
  const { dark, toggleDark, setPaletteOpen, walkthrough, setWalkthrough, toast } = useUi()
  const { data } = useApi<Health>('/api/health')
  const [resetting, setResetting] = useState(false)
  const reset = async () => {
    setResetting(true)
    try { await post('/api/admin/reset', {}); bumpData(); toast('Baseline restored — graph re-seeded deterministically') } catch (e) { toast(String(e), 'err') } finally { setResetting(false) }
  }
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-hairline bg-white/85 px-5 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
      <button onClick={() => setPaletteOpen(true)} className="flex w-full max-w-md items-center gap-2 rounded-lg border border-hairline bg-slate-50 px-3 py-1.5 text-left text-[13px] text-slate-400 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900">
        <Command className="h-3.5 w-3.5" />
        <span className="flex-1">Search accounts, GSTINs, EV-ids, views…</span>
        <kbd className="rounded border border-hairline bg-white px-1.5 font-mono text-[10.5px] text-slate-500 dark:border-slate-700 dark:bg-slate-800">⌘K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-2">
        {data && (
          <div className="hidden items-center gap-2 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[12px] font-medium text-emerald-800 lg:flex dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
            <span className="num">{data.accounts} Accounts</span><span className="text-emerald-300">·</span>
            <span className="num">{data.over_merged_clusters} Over-Merges</span><span className="text-emerald-300">·</span>
            <BadgeCheck className="h-3.5 w-3.5" />Mod-36 Verified
          </div>
        )}
        <button onClick={() => setWalkthrough(!walkthrough)} className={cx('btn', walkthrough && 'border-blue-200 bg-blue-50 text-cobalt dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300')}>
          <PlayCircle className="h-3.5 w-3.5" />90s Judge Walkthrough
        </button>
        <button onClick={reset} disabled={resetting} className="btn" title="POST /api/admin/reset — restore clean baseline"><RotateCcw className={cx('h-3.5 w-3.5', resetting && 'animate-spin')} />Reset</button>
        <button onClick={toggleDark} className="btn px-2" aria-label="Toggle dark mode">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
      </div>
    </header>
  )
}

const STEPS = [
  { to: '/', title: 'Command Center', text: '48 resolved accounts from ~226 dirty records across 5 sources. Note Over-Merged Clusters = 0 and the trust score.' },
  { to: '/briefs/1', title: 'Account Brief', text: 'Vayu: 3 state GSTIN branches under one PAN, mod-36 badges, support alert first, meeting prep with [EV] chips — click one.' },
  { to: '/graph?account=1', title: 'Ego-Graph', text: 'The same account as a live knowledge graph: branches, contacts, categories, tickets, public triggers and Next-Need nodes.' },
  { to: '/territory?q=Karnataka%20and%20Pune%20accounts%20buying%20NVIDIA%20Jetson%20with%20spend%20%3E%205L', title: 'Territory Query', text: 'Plain-English query becomes editable filter pills over SQLite FTS5 — hyphenated SKUs like ESP32-S3 are safe.' },
  { to: '/resolution', title: 'Resolution & Audit', text: 'Ground-truth precision/recall, PAN guardrail traps, quarantined typo GSTINs, and an Approve/Reject/Split review queue.' },
  { to: '/ingest', title: 'Live Ingestion', text: 'Click the 3 presets: new-state PAN branch merges, freemail trap stays split, funding + ROS2 hiring fires a signal.' },
]

function Walkthrough() {
  const { walkthrough, setWalkthrough } = useUi()
  const { path } = useRouter()
  if (!walkthrough) return null
  return (
    <div className="no-print mb-5 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-white px-4 py-3 dark:border-blue-900 dark:from-blue-950/40 dark:to-slate-950">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-cobalt" />
        <span className="text-[13px] font-semibold text-ink dark:text-slate-100">90-second judge walkthrough</span>
        <span className="text-[12px] text-slate-500">— six clicks through the whole system</span>
        <button onClick={() => setWalkthrough(false)} className="ml-auto rounded p-1 text-slate-400 hover:bg-white hover:text-slate-600 dark:hover:bg-slate-900" aria-label="Close walkthrough"><X className="h-4 w-4" /></button>
      </div>
      <ol className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
        {STEPS.map((s, i) => {
          const on = path === s.to.split('?')[0]
          return (
            <li key={s.title}>
              <Link to={s.to} className={cx('block h-full rounded-lg border px-2.5 py-2 transition', on ? 'border-cobalt bg-white shadow-sm dark:bg-slate-900' : 'border-transparent bg-white/60 hover:border-blue-200 hover:bg-white dark:bg-slate-900/50')}>
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink dark:text-slate-100"><span className="grid h-4.5 w-4.5 place-items-center rounded-full bg-cobalt font-mono text-[10px] text-white">{i + 1}</span>{s.title}</div>
                <p className="mt-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-400">{s.text}</p>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Toasts() {
  const { toasts } = useUi()
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex items-center gap-2 rounded-lg bg-ink px-3.5 py-2 text-[13px] text-white shadow-lg dark:bg-slate-800">
          {t.tone === 'ok' ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : t.tone === 'warn' ? <AlertTriangle className="h-4 w-4 text-amber-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
          {t.text}
        </div>
      ))}
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const { setPaletteOpen } = useUi()
  const { navigate } = useRouter()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(true) }
      const tag = (e.target as HTMLElement)?.tagName
      if (e.altKey && /^[1-8]$/.test(e.key) && tag !== 'INPUT' && tag !== 'TEXTAREA') navigate(NAV[Number(e.key) - 1].to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPaletteOpen, navigate])
  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-6 py-6">
          <Walkthrough />
          {children}
        </main>
        <footer className="no-print border-t border-hairline px-6 py-3 text-[11.5px] text-slate-400 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5"><Activity className="h-3 w-3" />CODERED '26 · Think Robotics PS-01 — all customers, invoices and signals are synthetic demo data. GSTINs are offline format + mod-36 checksum verified only.</span>
        </footer>
      </div>
      <Toasts />
    </div>
  )
}
