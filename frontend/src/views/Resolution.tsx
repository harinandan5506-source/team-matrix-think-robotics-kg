import { useState } from 'react'
import { Check, GitMerge, Loader2, Scissors, ShieldCheck, ShieldX, X } from 'lucide-react'
import { bumpData, post, useApi, type LineageField, type Metrics, type Pair, type RecSummary, type GstinBranch } from '../lib/api'
import { pct } from '../lib/format'
import { useUi } from '../lib/ui-store'
import { Link } from '../lib/router'
import { Badge, Card, Empty, ErrorBox, EvChip, GstinPill, Kpi, Loading, PageHeader, ScoreBar, SourceTag, cx } from '../components/ui'

interface Queue { pending: (Pair & { a: RecSummary; b: RecSummary })[]; history: { id: number; action: string; rec_a: string; rec_b: string | null; created_at: string }[] }
interface Invalid { items: { record_id: string; source: string; name: string; gstin: string; errors: string[]; account_id: number | null; account_name: string | null }[] }
interface Cluster { account_id: number; name: string; members: RecSummary[]; edges: Pair[]; lineage: Record<string, LineageField>; gstin_branches: GstinBranch[] }
interface AccRow { account_id: number; name: string; kind: string }

const CASE_LABEL: Record<string, string> = {
  SAME_ENTITY: 'Same-entity record pairs', MULTI_STATE_BRANCH: 'Multi-state PAN branch linking', NAME_DRIFT: 'Name / abbreviation drift',
  TYPO_GSTIN_QUARANTINE: 'Typo GSTIN still linked by other evidence', SHARED_ESTATE_NEGATIVE: 'Shared industrial estate (must NOT merge)',
  SHARED_FREEMAIL_NEGATIVE: 'Shared freemail procurement@ (must NOT merge)', RESELLER_NEGATIVE: 'Shared reseller contact (must NOT merge)',
}

function RecCard({ r }: { r: RecSummary }) {
  return (
    <div className="min-w-0 flex-1 rounded-lg border border-hairline p-3 dark:border-slate-700">
      <div className="flex items-center gap-1.5"><SourceTag source={r.source} /><EvChip id={r.ev} /></div>
      <div className="mt-1.5 truncate text-[13px] font-semibold">{r.name}</div>
      <dl className="mt-1 space-y-0.5 text-[11.5px] text-slate-600 dark:text-slate-400">
        {r.email && <div className="num truncate">{r.email}</div>}{r.phone && <div className="num">{r.phone}</div>}
        {r.gstin && <div className="num">{r.gstin}</div>}<div>{r.city} <span className="num">{r.pin}</span></div>
      </dl>
      <div className="mt-1.5 text-[11px] text-slate-400">in: {r.account_name} <Badge className="ml-1">{r.account_kind}</Badge></div>
    </div>
  )
}

function ReviewQueue() {
  const { data, error } = useApi<Queue>('/api/resolution/queue')
  const { toast } = useUi()
  const [busy, setBusy] = useState<string | null>(null)
  const act = async (action: 'approve' | 'reject', p: Pair) => {
    setBusy(`${p.rec_a}-${p.rec_b}-${action}`)
    try { await post(`/api/resolution/${action}`, { rec_a: p.rec_a, rec_b: p.rec_b }); bumpData(); toast(action === 'approve' ? 'Merged — metrics recomputed' : 'Rejected — kept separate') }
    catch (e) { toast((e as Error).message, 'err') } finally { setBusy(null) }
  }
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  return (
    <Card title="Human-in-the-Loop Review Queue" eyebrow={`${data.pending.length} pairs scored 0.55–0.72`}>
      {data.pending.length === 0 ? <Empty>Queue clear. Every borderline pair has a human decision.</Empty> : (
        <ul className="space-y-3">{data.pending.map((p) => (
          <li key={`${p.rec_a}-${p.rec_b}`} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900 dark:bg-amber-950/20">
            <div className="flex flex-col gap-2 md:flex-row"><RecCard r={p.a} /><div className="grid place-items-center"><Badge tone="review" mono>{p.score.toFixed(2)}</Badge></div><RecCard r={p.b} /></div>
            <ul className="mt-2 flex flex-wrap gap-1.5">{p.reasons.filter((r) => r.weight > 0).map((r) => <li key={r.signal}><Badge>{r.signal.replace(/_/g, ' ').toLowerCase()} <span className="num">+{r.weight.toFixed(2)}</span></Badge></li>)}</ul>
            <div className="mt-2.5 flex gap-2">
              <button className="btn-primary bg-verified hover:bg-emerald-700" disabled={!!busy} onClick={() => act('approve', p)}>{busy === `${p.rec_a}-${p.rec_b}-approve` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Approve merge</button>
              <button className="btn" disabled={!!busy} onClick={() => act('reject', p)}><X className="h-3.5 w-3.5" />Reject</button>
            </div>
          </li>
        ))}</ul>
      )}
      {data.history.length > 0 && (
        <div className="mt-4 border-t border-hairline pt-3 dark:border-slate-800">
          <div className="eyebrow mb-1.5">Decision audit log</div>
          <ul className="space-y-1">{data.history.map((h) => <li key={h.id} className="flex items-center gap-2 text-[12px]"><Badge tone={h.action === 'approve' ? 'verified' : h.action === 'reject' ? 'alert' : 'review'}>{h.action}</Badge><EvChip id={h.rec_a} />{h.rec_b && <EvChip id={h.rec_b} />}<span className="num ml-auto text-slate-400">{h.created_at.replace('T', ' ')}</span></li>)}</ul>
        </div>
      )}
    </Card>
  )
}

function LineageInspector() {
  const accs = useApi<{ accounts: AccRow[] }>('/api/accounts?kind=account')
  const [id, setId] = useState<number>(1)
  const c = useApi<Cluster>(`/api/resolution/cluster/${id}`)
  const { openDrawer, toast } = useUi()
  const [busy, setBusy] = useState<string | null>(null)
  const split = async (rid: string) => {
    setBusy(rid)
    try { await post('/api/resolution/split', { record_id: rid }); bumpData(); toast(`${rid} split into its own cluster`) } catch (e) { toast((e as Error).message, 'err') } finally { setBusy(null) }
  }
  return (
    <Card title="Survivorship Lineage Inspector" eyebrow="Golden record ← competing source values"
      action={<select value={id} onChange={(e) => setId(Number(e.target.value))} className="input w-56 py-1">{(accs.data?.accounts ?? []).map((a) => <option key={a.account_id} value={a.account_id}>{a.name}</option>)}</select>}>
      {!c.data ? <Loading /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex flex-wrap gap-1.5">{c.data.gstin_branches.map((b) => <GstinPill key={b.gstin} gstin={b.gstin} state={b.state_code} />)}</div>
            <table className="w-full"><thead><tr><th className="table-head">Field</th><th className="table-head">Golden value</th><th className="table-head">Winner</th></tr></thead>
              <tbody>{Object.values(c.data.lineage).map((l) => (
                <tr key={l.field} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40" onClick={() => openDrawer({ kind: 'lineage', accountId: id, field: l.field })}>
                  <td className="table-cell text-slate-500">{l.label}</td><td className="table-cell max-w-[180px] truncate font-medium">{l.golden_value}</td>
                  <td className="table-cell"><div className="flex items-center gap-1"><SourceTag source={l.winning_source} />{l.competing_values.length > 0 && <Badge tone="review">{l.competing_values.length} alt</Badge>}</div></td>
                </tr>
              ))}</tbody></table>
          </div>
          <div>
            <div className="eyebrow mb-2">Cluster members ({c.data.members.length}) · {c.data.edges.length} scored edges</div>
            <ul className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">{c.data.members.map((m) => (
              <li key={m.record_id} className="flex items-center gap-2 rounded-lg border border-hairline px-2.5 py-1.5 dark:border-slate-700">
                <SourceTag source={m.source} /><EvChip id={m.ev} /><span className="min-w-0 flex-1 truncate text-[12px]">{m.name}</span>
                <button className="btn px-2 py-1 text-[11.5px]" disabled={!!busy} onClick={() => split(m.record_id)} title="Split this record out of the cluster">{busy === m.record_id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Scissors className="h-3 w-3" />}Split</button>
              </li>
            ))}</ul>
          </div>
        </div>
      )}
    </Card>
  )
}

export default function Resolution() {
  const m = useApi<Metrics>('/api/resolution/metrics')
  const inv = useApi<Invalid>('/api/resolution/invalid-gstins')
  if (m.error) return <ErrorBox error={m.error} />
  if (!m.data) return <Loading label="Evaluating against ground truth" />
  const d = m.data
  return (
    <div>
      <PageHeader eyebrow="Governance" title="Resolution & Audit" subtitle="Deterministic blocking → explainable pairwise scoring → hard PAN guardrail → transitive closure with weak-bridge pruning → source-trust survivorship. Evaluated live against labelled ground truth." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Precision" value={pct(d.pairwise_precision)} tone="verified" />
        <Kpi label="Recall" value={pct(d.pairwise_recall)} tone="verified" />
        <Kpi label="F1" value={pct(d.pairwise_f1)} tone="verified" />
        <Kpi label="Cluster Purity" value={pct(d.cluster_purity)} tone="verified" />
        <Kpi label="Over-Merged" value={d.over_merged_clusters} tone={d.over_merged_clusters ? 'alert' : 'verified'} hint="must be 0" />
        <Kpi label="Auto-Merged" value={d.auto_merged_pairs} hint="pairs ≥ 0.72" />
        <Kpi label="Pending Review" value={d.pending_review_pairs} tone="review" />
        <Kpi label="GSTINs Flagged" value={d.flagged_invalid_gstins} tone="alert" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <Card title="Ground-Truth Stress Cases" eyebrow={`${d.labeled_records} labelled records · ${d.true_pairs} true pairs`}>
          <table className="w-full"><thead><tr><th className="table-head">Case</th><th className="table-head text-right">Pairs</th><th className="table-head">Satisfied</th></tr></thead>
            <tbody>{Object.entries(d.negative_trap_checks.by_case).map(([k, v]) => {
              const ratio = v.pairs ? v.satisfied / v.pairs : 1
              const neg = k.endsWith('NEGATIVE')
              return (
                <tr key={k}><td className="table-cell"><div className="flex items-center gap-1.5">{neg ? <ShieldX className="h-3.5 w-3.5 text-alert" /> : <GitMerge className="h-3.5 w-3.5 text-verified" />}{CASE_LABEL[k] ?? k}</div></td>
                  <td className="table-cell num text-right">{v.pairs}</td>
                  <td className="table-cell"><div className="flex items-center gap-2"><ScoreBar value={ratio * 100} tone={ratio === 1 ? 'verified' : 'review'} className="w-24" /><span className="num text-[12px]">{v.satisfied}/{v.pairs}</span></div></td></tr>
              )
            })}</tbody></table>
          <div className={cx('mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]', d.negative_trap_checks.violations === 0 ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-red-50 text-red-700')}>
            <ShieldCheck className="h-4 w-4" />{d.negative_trap_checks.violations} of {d.negative_trap_checks.checked} must-not-merge pairs violated.
          </div>
        </Card>
        <Card title="Engine Internals" eyebrow="Blocking & guardrails">
          <dl className="grid grid-cols-2 gap-3 text-[12.5px]">
            <div><dt className="text-slate-500">Raw records</dt><dd className="num text-[18px] font-semibold">{d.raw_records}</dd></div>
            <div><dt className="text-slate-500">Clusters</dt><dd className="num text-[18px] font-semibold">{d.clusters}</dd></div>
            <div><dt className="text-slate-500">Blocking keys</dt><dd className="num text-[18px] font-semibold">{d.blocking.blocks}</dd></div>
            <div><dt className="text-slate-500">Candidate pairs</dt><dd className="num text-[18px] font-semibold">{d.blocking.candidate_pairs}<span className="text-[12px] font-normal text-slate-400"> / {d.blocking.naive_pairs.toLocaleString('en-IN')} naive</span></dd></div>
            <div><dt className="text-slate-500">Bridge edges pruned</dt><dd className="num text-[18px] font-semibold">{d.bridge_edges_pruned}</dd></div>
            <div><dt className="text-slate-500">PAN-conflict splits</dt><dd className="num text-[18px] font-semibold">{d.pan_conflict_splits}</dd></div>
            <div><dt className="text-slate-500">Valid GSTIN records</dt><dd className="num text-[18px] font-semibold">{d.valid_gstins}</dd></div>
            <div><dt className="text-slate-500">Manual decisions</dt><dd className="num text-[18px] font-semibold">{d.manual_approved_pairs + d.manual_rejected_pairs}</dd></div>
          </dl>
          <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
            Weights: exact valid GSTIN +0.98 · same PAN across states +0.92 · corporate domain +0.48 · name similarity ≤ +0.38 · direct phone +0.25 · city+PIN +0.08 (corroborating only). Two valid GSTINs with different PANs → score 0 (<span className="font-mono">CONFLICTING_VALID_PAN</span>). Freemail and reseller domains and shared phones are ignored.
          </div>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ReviewQueue />
        <Card title="Invalid GSTIN Quarantine" eyebrow="Offline mod-36 validator" bodyClass="p-0">
          {!inv.data ? <div className="p-4"><Loading /></div> : (
            <table className="w-full"><thead><tr><th className="table-head">Record</th><th className="table-head">GSTIN (raw)</th><th className="table-head">Diagnostics</th></tr></thead>
              <tbody>{inv.data.items.map((i) => (
                <tr key={i.record_id}>
                  <td className="table-cell"><div className="flex items-center gap-1.5"><EvChip id={i.record_id} /><SourceTag source={i.source} /></div><div className="mt-1 text-[11.5px] text-slate-500">{i.name}{i.account_id && <> → <Link to={`/briefs/${i.account_id}`} className="text-cobalt hover:underline">{i.account_name}</Link></>}</div></td>
                  <td className="table-cell num text-[12px] text-alert line-through decoration-red-300">{i.gstin}</td>
                  <td className="table-cell">{i.errors.map((e) => <div key={e} className="num text-[11.5px] text-red-700 dark:text-red-300">{e}</div>)}</td>
                </tr>
              ))}</tbody></table>
          )}
          <div className="border-t border-hairline px-4 py-2.5 text-[11.5px] text-slate-500 dark:border-slate-800">Quarantined GSTINs never feed GSTIN/PAN matching; the records still resolve through domain, name and phone evidence.</div>
        </Card>
      </div>
      <div className="mt-4"><LineageInspector /></div>
      {d.pruned_edges && d.pruned_edges.length > 0 && (
        <Card className="mt-4" title="Pruned Edges" eyebrow="Bridge pruning & PAN-conflict splits">
          <ul className="space-y-1">{d.pruned_edges.map((p) => <li key={`${p.rec_a}-${p.rec_b}`} className="flex items-center gap-2 text-[12px]"><Badge tone="review">{p.reason}</Badge><EvChip id={p.rec_a} /><EvChip id={p.rec_b} /><span className="text-slate-500">{p.detail}</span></li>)}</ul>
        </Card>
      )}
    </div>
  )
}
