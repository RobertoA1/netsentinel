import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, Database, ShieldCheck, TriangleAlert, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { DashboardSummary, Finding, FindingType, FlowRow, Health, IngestStatus, RangeKey, Severity, Talker, TopDestination, TopPort, TrafficPoint } from '../api/types'
import { useAuth, useCan } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { RangeSelect, Segmented } from '../ui/Controls'
import { DataState, EmptyState, ErrorState, PageHead, Skeleton, SkeletonRows } from '../ui/State'
import { Gauge, SeverityBadge } from '../ui/Gauge'
import { useToast } from '../ui/Toast'
import { bytes, dec, num, ratioPct, useFmt, relative } from '../lib/format'
import { SEVERITIES, tFindingType, tRange, tSeverity } from '../lib/labels'
import { RealNoiseChart, TrafficChart } from '../charts/Charts'
import { FlowSankey } from '../charts/Flows'
import { errMsg } from '../lib/utils'

function loadRange(): RangeKey {
  try { const v = localStorage.getItem('ns-range'); if (v === '1h' || v === '24h' || v === '7d' || v === '30d') return v } catch { /* nada */ }
  return '24h'
}

function Panel({ title, hint, right, span, children, flush = true }: { title: string; hint?: string; right?: ReactNode; span: string; children: ReactNode; flush?: boolean }) {
  return (
    <section className={`panel ${span}`} aria-label={title}>
      <div className="panel-head">
        <div><h2>{title}</h2>{hint && <div className="hint">{hint}</div>}</div>
        {right}
      </div>
      <div className={`panel-body${flush ? ' flush' : ''}`}>{children}</div>
    </section>
  )
}

function Delta({ v, badWhenUp }: { v: number | undefined; badWhenUp?: boolean }) {
  const { t } = useTranslation()
  if (v == null) return <span className="delta flat">&nbsp;</span>
  if (Math.abs(v) < 0.05) return <span className="delta flat">{t('dashboard.noChange')}</span>
  const up = v > 0
  const cls = badWhenUp === undefined ? 'flat' : up === badWhenUp ? 'up-bad' : 'up-good'
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return <span className={`delta ${cls}`}><Icon size={13} aria-hidden />{up ? '+' : ''}{dec(v, 1)} %<span className="sr-only">{t('dashboard.vsPrev')}</span></span>
}

export default function Dashboard() {
  const { t } = useTranslation()
  const [range, setRangeS] = useState<RangeKey>(loadRange)
  const setRange = (r: RangeKey) => { setRangeS(r); try { localStorage.setItem('ns-range', r) } catch { /* nada */ } }
  const p = { range }
  const summary = useGet<DashboardSummary>('/dashboard/summary', p, { keep: true })
  const can = useCan('ingestion')

  const empty = summary.data && summary.data.total_logs === 0

  return (
    <div className="page">
      <PageHead title={t('dashboard.title')} desc={t('dashboard.desc', { range: tRange(range).toLowerCase() })}>
        <RangeSelect value={range} onChange={setRange} />
      </PageHead>
      {summary.isError ? (
        <div className="panel"><ErrorState error={summary.error} onRetry={() => summary.refetch()} /></div>
      ) : summary.isPending ? (
        <div className="panel"><SkeletonRows rows={5} h={22} /></div>
      ) : empty ? (
        <NoData canExec={can.execute} canView={can.view} />
      ) : (
        <>
          <Verdict s={summary.data!} range={range} />
          <div className="grid">
            <TopTalkers range={range} />
            <RecentFindings range={range} />
          </div>
          <div className="grid">
            <Panel title={t('dashboard.trafficTitle')} hint={t('dashboard.trafficHint')} span="span-7" flush={false}>
              <Traffic p={p} />
            </Panel>
            <Panel title={t('dashboard.realNoiseTitle')} hint={t('dashboard.realNoiseHint')} span="span-5" flush={false}>
              <RealNoise p={p} />
            </Panel>
          </div>
          <div className="grid">
            <TopDest p={p} />
            <TopPorts p={p} />
            <Breakdown p={p} />
          </div>
          <Panel title={t('dashboard.flowsTitle')} hint={t('dashboard.flowsHint')} span="span-12 grid-pad" flush={false}>
            <Flows p={p} />
          </Panel>
        </>
      )}
    </div>
  )
}

function NoData({ canExec, canView }: { canExec: boolean; canView: boolean }) {
  const { t } = useTranslation()
  const st = useGet<IngestStatus>('/ingest/status', undefined, { enabled: canView, retry: false })
  const qc = useQueryClient()
  const toast = useToast()
  const demo = useMutation({
    mutationFn: () => api.post('/ingest/dataset', { rebase_time: true }),
    onSuccess: () => { toast.ok(t('dashboard.demoLoaded')); void qc.invalidateQueries() },
    onError: (e) => toast.err(errMsg(e)),
  })
  return (
    <section className="panel">
      <EmptyState title={t('dashboard.noDataTitle')} icon={<Database size={30} aria-hidden />}
        action={
          <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
            <div className="row" style={{ justifyContent: 'center' }}>
              {canExec && st.data?.dataset_available && <Button variant="primary" loading={demo.isPending} onClick={() => demo.mutate()}><Database size={16} aria-hidden /> {t('dashboard.loadDemo')}</Button>}
              {canView && <Link className="btn" to="/ingestion"><Upload size={16} /> {t('dashboard.uploadLogFile')}</Link>}
            </div>
            {demo.isPending && <p className="small muted" role="status">{t('dashboard.demoLoading')}</p>}
          </div>
        }>
        <ol className="state-steps">
          <li>{t('dashboard.step1')}</li>
          <li>{t('dashboard.step2')}</li>
          <li>{t('dashboard.step3')}</li>
        </ol>
        {!canExec && !canView && <p>{t('dashboard.askAdminData')}</p>}
        {canView && st.data && !st.data.dataset_available && <p className="small">{t('dashboard.demoNotFound')}</p>}
      </EmptyState>
    </section>
  )
}

function Verdict({ s, range }: { s: DashboardSummary; range: RangeKey }) {
  const { t } = useTranslation()
  const sev = useGet<{ severity: Severity; count: number }[]>('/dashboard/findings-by-severity', { range })
  const health = useGet<Health>('/health', undefined, { retry: false })
  const f = useFmt()
  const worst: Severity | null = sev.data ? SEVERITIES.find((x) => (sev.data!.find((r) => r.severity === x)?.count ?? 0) > 0) ?? null : null
  const open = s.open_findings
  const headline = open === 0 ? t('dashboard.nothingToAttend') : t('dashboard.findingsToAttend', { count: open })
  return (
    <section className="panel" style={{ marginBottom: 16 }} aria-label={t('dashboard.title')}>
      <div className="verdict">
        <div className="verdict-main">
          {open === 0 ? <ShieldCheck size={36} color="var(--ok)" aria-hidden /> : <Gauge severity={worst ?? 'info'} large />}
          <div>
            <h2>{headline}</h2>
            <p>
              {open === 0
                ? t('dashboard.noOpenReal')
                : <>{s.critical_findings > 0 ? <><b style={{ color: 'var(--crit-ink)' }}>{t('dashboard.criticalCount', { count: s.critical_findings })}</b>. </> : t('dashboard.noneCritical')}
                  {t('dashboard.discardedNoise', { count: s.noise_filtered, pct: ratioPct(s.noise_ratio) })} <Link to="/findings">{t('dashboard.reviewFindings')}</Link></>}
            </p>
          </div>
        </div>
        <div className="verdict-side">
          <div><Database size={15} aria-hidden /> <span className="muted">{t('dashboard.lastIngest')}</span> <b title={f.dt(s.last_ingest_at)}>{relative(s.last_ingest_at)}</b></div>
          <div>
            <span className={`dot ${health.data ? (health.data.llm ? 'ok' : 'warn') : ''}`} />
            <span className="muted">{t('dashboard.aiEngine')}</span> <b>{health.data ? (health.data.llm ? t('dashboard.aiActive') : t('dashboard.aiFallback')) : '—'}</b>
          </div>
          <div><TriangleAlert size={15} aria-hidden /> <span className="muted">{t('dashboard.unackAlerts')}</span> <b>{num(s.alerts_unacknowledged)}</b></div>
        </div>
      </div>
      <dl className="kpis" style={{ margin: 0 }}>
        <div className="kpi"><dt>{t('dashboard.kpiLogs')}</dt><dd>{num(s.total_logs)}</dd><Delta v={s.deltas.total_logs} /></div>
        <div className="kpi"><dt>{t('dashboard.kpiDataOut')}</dt><dd>{bytes(s.total_bytes_out)}</dd><span className="delta flat">{t('dashboard.kpiDataIn', { val: bytes(s.total_bytes_in) })}</span></div>
        <div className="kpi"><dt>{t('dashboard.kpiHosts')}</dt><dd>{num(s.unique_sources)} <span className="muted" style={{ fontWeight: 400 }}>/</span> {num(s.unique_destinations)}</dd><Delta v={s.deltas.unique_destinations} /></div>
        <div className="kpi"><dt>{t('dashboard.kpiBlocked')}</dt><dd>{num(s.blocked_connections)}</dd><Delta v={s.deltas.blocked_connections} badWhenUp /></div>
        <div className="kpi"><dt>{t('dashboard.kpiOpen')}</dt><dd>{num(s.open_findings)}</dd><Delta v={s.deltas.open_findings} badWhenUp /></div>
        <div className="kpi"><dt>{t('dashboard.kpiNoise')}</dt><dd>{num(s.noise_filtered)}</dd><span className="delta flat">{t('dashboard.ofTotal', { pct: ratioPct(s.noise_ratio) })}</span></div>
      </dl>
    </section>
  )
}

function TopTalkers({ range }: { range: RangeKey }) {
  const { t } = useTranslation()
  const [metric, setMetric] = useState<'bytes' | 'connections' | 'destinations'>('bytes')
  const q = useGet<Talker[]>('/dashboard/top-talkers', { range, metric, limit: 10, direction: 'outbound' }, { keep: true })
  const val = (x: Talker) => (metric === 'bytes' ? x.bytes_out : metric === 'connections' ? x.connections : x.unique_destinations)
  const fmt = (x: Talker) => (metric === 'bytes' ? bytes(x.bytes_out) : num(val(x)))
  const sub = (x: Talker) => (
    metric === 'bytes'
      ? t('dashboard.subBytes', { conn: num(x.connections), dst: num(x.unique_destinations) })
      : metric === 'connections'
        ? t('dashboard.subConn', { bytes: bytes(x.bytes_out), dst: num(x.unique_destinations) })
        : t('dashboard.subDest', { conn: num(x.connections), bytes: bytes(x.bytes_out) })
  )
  return (
    <Panel title={t('dashboard.topTalkers')} hint={t('dashboard.topTalkersHint')} span="span-7"
      right={<Segmented label={t('dashboard.sortBy')} value={metric} onChange={setMetric} options={[
        { value: 'bytes', label: t('dashboard.bytes') },
        { value: 'connections', label: t('dashboard.connections') },
        { value: 'destinations', label: t('dashboard.destinations') },
      ]} />}>
      <DataState q={q} isEmpty={(d) => d.length === 0} empty={<EmptyState title={t('dashboard.noOutbound')} />}>
        {(rows) => {
          const max = Math.max(...rows.map(val), 1)
          return (
            <ol className="bar-list" aria-label={t('dashboard.topTalkers')}>
              {rows.map((x) => (
                <li key={x.ip} className="bar-row">
                  <div className="bar-label">
                    <Link className="a" to={`/logs?src_ip=${x.ip}`}>{x.ip}</Link>
                    <span className="b">{x.hostname || t('dashboard.unnamed')}{x.findings > 0 && <> · <b style={{ color: 'var(--crit-ink)' }}>{x.findings} {t('dashboard.findingWord', { count: x.findings })}</b></>}</span>
                  </div>
                  <div className="bar-track" aria-hidden><div className={`bar-fill${x.findings > 0 ? ' crit' : ''}`} style={{ width: `${(val(x) / max) * 100}%` }} /></div>
                  <div className="bar-val">{fmt(x)}<small>{sub(x)}</small></div>
                </li>
              ))}
            </ol>
          )
        }}
      </DataState>
    </Panel>
  )
}

function RecentFindings({ range }: { range: RangeKey }) {
  const { t } = useTranslation()
  const q = useGet<Finding[]>('/dashboard/recent-findings', { range, limit: 8 })
  const f = useFmt()
  return (
    <Panel title={t('dashboard.recentFindings')} hint={t('dashboard.recentFindingsHint')} span="span-5" right={<Link className="small" to="/findings">{t('dashboard.viewAll')}</Link>}>
      <DataState q={q} isEmpty={(d) => d.length === 0} empty={<EmptyState title={t('dashboard.noRealFindings')} icon={<ShieldCheck size={26} aria-hidden />}>{t('dashboard.noRealFindingsDesc')}</EmptyState>}>
        {(rows) => (
          <ul className="recent">
            {rows.map((r) => (
              <li key={r.id}>
                <Link to={`/findings/${r.id}`}>
                  <Gauge severity={r.severity} />
                  <span className="t">{r.title}</span>
                  <span className="m"><SeverityBadge severity={r.severity} /> <span>{tFindingType(r.finding_type)}</span> <span>{f.short(r.last_seen)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DataState>
    </Panel>
  )
}

const Chartish = ({ h = 280 }: { h?: number }) => <div style={{ padding: 16 }}><Skeleton h={h} /></div>

function Traffic({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const q = useGet<TrafficPoint[]>('/dashboard/traffic-timeseries', { ...p, bucket: 'auto' }, { keep: true })
  return (
    <DataState q={q} isEmpty={(d) => d.length === 0} skeleton={<Chartish />} empty={<EmptyState title={t('dashboard.noTraffic')} />}>
      {(d) => (
        <>
          <div className="legend" style={{ marginBottom: 8 }}>
            <span><i style={{ background: 'var(--c-out)' }} />{t('dashboard.outbound')}</span>
            <span><i style={{ background: 'var(--c-in)' }} />{t('dashboard.inbound')}</span>
            <span><i style={{ background: 'var(--c-blk)' }} />{t('dashboard.kpiBlocked')}</span>
          </div>
          <TrafficChart data={d} />
        </>
      )}
    </DataState>
  )
}
function RealNoise({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const q = useGet<{ ts: string; real: number; noise: number }[]>('/dashboard/findings-timeseries', p, { keep: true })
  return (
    <DataState q={q} isEmpty={(d) => d.length === 0} skeleton={<Chartish h={210} />} empty={<EmptyState title={t('dashboard.noFindingsRange')} />}>
      {(d) => (
        <>
          <div className="legend" style={{ marginBottom: 8 }}>
            <span><i style={{ background: 'var(--crit)' }} />{t('dashboard.real')}</span>
            <span><i style={{ background: 'var(--line-strong)' }} />{t('dashboard.kpiNoise')}</span>
          </div>
          <RealNoiseChart data={d} />
        </>
      )}
    </DataState>
  )
}

function TopDest({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const q = useGet<TopDestination[]>('/dashboard/top-destinations', { ...p, limit: 8 })
  return (
    <Panel title={t('dashboard.topDest')} hint={t('dashboard.topDestHint')} span="span-4 t6">
      <DataState q={q} isEmpty={(d) => d.length === 0} empty={<EmptyState title={t('dashboard.noDest')} />}>
        {(rows) => {
          const max = Math.max(...rows.map((r) => r.bytes), 1)
          return (
            <ol className="bar-list">
              {rows.map((r) => (
                <li key={r.ip} className="bar-row" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) auto' }}>
                  <div className="bar-label">
                    <Link className="a" to={`/logs?dst_ip=${r.ip}`}>{r.ip}</Link>
                    <span className="b">{r.in_denylist ? <span className="badge crit">{t('dashboard.denylist')}</span> : `${num(r.unique_sources)} ${t('dashboard.hostWord', { count: r.unique_sources })}`}</span>
                  </div>
                  <div className="bar-track" aria-hidden><div className={`bar-fill${r.in_denylist ? ' crit' : ''}`} style={{ width: `${(r.bytes / max) * 100}%` }} /></div>
                  <div className="bar-val" style={{ minWidth: 60 }}>{bytes(r.bytes)}</div>
                </li>
              ))}
            </ol>
          )
        }}
      </DataState>
    </Panel>
  )
}
function TopPorts({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const q = useGet<TopPort[]>('/dashboard/top-ports', { ...p, limit: 8 })
  return (
    <Panel title={t('dashboard.topPorts')} hint={t('dashboard.topPortsHint')} span="span-4 t6">
      <DataState q={q} isEmpty={(d) => d.length === 0} empty={<EmptyState title={t('dashboard.noPorts')} />}>
        {(rows) => {
          const max = Math.max(...rows.map((r) => r.connections), 1)
          return (
            <ol className="bar-list">
              {rows.map((r) => (
                <li key={`${r.proto}${r.port}`} className="bar-row" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) auto' }}>
                  <div className="bar-label">
                    <Link className="a" to={`/logs?dst_port=${r.port}`}>{r.port}/{r.proto}</Link>
                    <span className="b">{r.unusual ? <span className="badge high">{t('dashboard.unusual')}</span> : r.service || t('dashboard.unknownService')}</span>
                  </div>
                  <div className="bar-track" aria-hidden><div className={`bar-fill${r.unusual ? ' crit' : ''}`} style={{ width: `${(r.connections / max) * 100}%` }} /></div>
                  <div className="bar-val" style={{ minWidth: 60 }}>{num(r.connections)}</div>
                </li>
              ))}
            </ol>
          )
        }}
      </DataState>
    </Panel>
  )
}
function Breakdown({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const sev = useGet<{ severity: Severity; count: number }[]>('/dashboard/findings-by-severity', p)
  const typ = useGet<{ finding_type: FindingType; count: number; noise: number }[]>('/dashboard/findings-by-type', p)
  return (
    <Panel title={t('dashboard.breakdownTitle')} span="span-4 t6">
      <DataState q={sev} skeleton={<SkeletonRows rows={5} />}>
        {(rows) => {
          const by = new Map(rows.map((r) => [r.severity, r.count]))
          const max = Math.max(...rows.map((r) => r.count), 1)
          return (
            <ul className="bar-list" aria-label={t('dashboard.bySeverity')}>
              {SEVERITIES.map((s) => (
                <li key={s} className="bar-row" style={{ gridTemplateColumns: '115px minmax(0,1fr) 36px', padding: '6px 16px' }}>
                  <span className="row" style={{ gap: 6 }}><Gauge severity={s} /> {tSeverity(s)}</span>
                  <div className="bar-track" aria-hidden><div className="bar-fill" style={{ width: `${((by.get(s) ?? 0) / max) * 100}%`, background: `var(--${s === 'critical' ? 'crit' : s === 'medium' ? 'med' : s})` }} /></div>
                  <span className="bar-val" style={{ minWidth: 0 }}>{num(by.get(s) ?? 0)}</span>
                </li>
              ))}
            </ul>
          )
        }}
      </DataState>
      <div style={{ borderTop: '1px solid var(--line)' }}>
        <DataState q={typ} skeleton={<SkeletonRows rows={4} />} isEmpty={(d) => d.length === 0}>
          {(rows) => (
            <table className="t">
              <thead><tr><th>{t('common.type')}</th><th className="num">{t('dashboard.real')}</th><th className="num">{t('dashboard.noise')}</th></tr></thead>
              <tbody>
                {rows.map((r) => <tr key={r.finding_type}><td>{tFindingType(r.finding_type)}</td><td className="num">{num(r.count)}</td><td className="num muted">{num(r.noise)}</td></tr>)}
              </tbody>
            </table>
          )}
        </DataState>
      </div>
    </Panel>
  )
}
function Flows({ p }: { p: { range: RangeKey } }) {
  const { t } = useTranslation()
  const q = useGet<FlowRow[]>('/dashboard/flows', { ...p, limit: 30 })
  useAuth()
  return (
    <DataState q={q} isEmpty={(d) => d.length === 0} skeleton={<Chartish />} empty={<EmptyState title={t('dashboard.noFlows')} />}>
      {(rows) => <FlowSankey rows={[...rows].sort((a, b) => b.bytes - a.bytes)} />}
    </DataState>
  )
}
