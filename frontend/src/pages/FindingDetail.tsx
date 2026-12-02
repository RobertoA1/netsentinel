import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, ChevronRight, RefreshCw, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { Finding, FindingStatus, FirewallLog, Page, Severity, User } from '../api/types'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { Check, SelectField, TextArea } from '../ui/Fields'
import { DataState, EmptyState, PageHead, Skeleton, SkeletonRows } from '../ui/State'
import { SeverityBadge } from '../ui/Gauge'
import { ActionBadge, StatusBadge } from '../ui/Badges'
import { Pagination } from '../ui/Pagination'
import { useToast } from '../ui/Toast'
import { BaselineGauge, IntervalStrip } from '../charts/Charts'
import { bytes, dec, duration, num, ratioPct, useFmt } from '../lib/format'
import { FINDING_STATUSES, SEVERITIES, tDirection, tFindingPlain, tFindingType, tSeverity, tStatus, tVerdict } from '../lib/labels'
import { errMsg } from '../lib/utils'
import { LogDrawer } from './Logs'

function Metric({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return <div className="metric"><dt>{label}</dt><dd>{value}{unit && <> <small>{unit}</small></>}</dd></div>
}

function Evidence({ f }: { f: Finding }) {
  const { t } = useTranslation()
  const e = f.evidence as any
  switch (f.finding_type) {
    case 'beaconing': {
      const regular = e.cv <= 0.25
      return (
        <div className="stack">
          <dl className="metrics">
            <Metric label={t('findings.ev.connections')} value={num(e.connections)} />
            <Metric label={t('findings.ev.meanInterval')} value={duration(e.mean_interval_s)} />
            <Metric label={t('findings.ev.stdev')} value={duration(e.stdev_interval_s)} />
            <Metric label={t('findings.ev.regularity')} value={dec(e.cv, 2)} />
            <Metric label={t('findings.ev.bytesPerConn')} value={bytes(e.mean_bytes)} />
            <Metric label={t('findings.ev.observedDur')} value={duration(e.duration_h * 3600)} />
          </dl>
          {Array.isArray(e.intervals_sample) && e.intervals_sample.length > 0 && <IntervalStrip samples={e.intervals_sample} mean={e.mean_interval_s} stdev={e.stdev_interval_s} />}
          <p className="small muted">
            {t('findings.ev.cvNote')}{' '}
            <b style={{ color: regular ? 'var(--crit-ink)' : 'var(--ink-2)' }}>{regular ? t('findings.ev.cvRegular', { cv: dec(e.cv, 2) }) : t('findings.ev.cvIrregular', { cv: dec(e.cv, 2) })}</b>
            {e.bytes_cv != null && <> {t('findings.ev.sizeVar', { v: dec(e.bytes_cv, 2) })}</>}
          </p>
        </div>
      )
    }
    case 'exfiltration':
      return (
        <div className="stack">
          <dl className="metrics">
            <Metric label={t('findings.ev.bytesSent')} value={bytes(e.bytes_out)} />
            <Metric label={t('findings.ev.baseline')} value={bytes(e.baseline_mean)} />
            <Metric label={t('findings.ev.deviations')} value={dec(e.zscore, 1)} />
            <Metric label={t('findings.ev.outInRatio')} value={`${dec(e.ratio_out_in, 1)}×`} />
          </dl>
          <BaselineGauge value={e.bytes_out} mean={e.baseline_mean} stdev={e.baseline_stdev} zscore={e.zscore} />
          {e.top_destinations?.length > 0 && (
            <table className="t" aria-label={t('findings.ev.topDest')}>
              <thead><tr><th>{t('findings.destination')}</th><th className="num">Bytes</th><th className="num">{t('findings.ev.shareOfTotal')}</th></tr></thead>
              <tbody>{e.top_destinations.map((d: { ip: string; bytes: number }) => (
                <tr key={d.ip}><td><Link className="mono" to={`/logs?dst_ip=${d.ip}`}>{d.ip}</Link></td><td className="num">{bytes(d.bytes)}</td><td className="num">{ratioPct(d.bytes / e.bytes_out)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )
    case 'unusual_port':
      return (
        <dl className="metrics">
          <Metric label={t('findings.ev.port')} value={e.port} />
          <Metric label={t('findings.ev.service')} value={e.service || t('findings.ev.unknown')} />
          <Metric label={t('findings.ev.connections')} value={num(e.connections)} />
          <Metric label={t('findings.ev.data')} value={bytes(e.bytes)} />
          <Metric label={t('findings.ev.distinctSources')} value={num(e.distinct_sources)} />
          <Metric label={t('findings.ev.inBaseline')} value={e.in_baseline ? t('common.yes') : t('common.no')} />
        </dl>
      )
    case 'ids_alert':
      return (
        <dl className="metrics">
          <Metric label={t('findings.ev.signature')} value={<span style={{ fontSize: '0.9rem' }}>{e.signature}</span>} />
          <Metric label={t('findings.ev.signatureId')} value={e.signature_id} />
          <Metric label={t('findings.ev.category')} value={<span style={{ fontSize: '0.9rem' }}>{e.category}</span>} />
          <Metric label={t('findings.ev.idsSeverity')} value={e.ids_severity} unit={t('findings.ev.mostSevere')} />
          <Metric label={t('findings.ev.events')} value={num(e.count)} />
          <Metric label={t('findings.ev.distinctSources')} value={num(e.distinct_sources)} />
        </dl>
      )
    case 'talker_anomaly':
      return (
        <div className="stack">
          <dl className="metrics">
            <Metric label={t('findings.ev.metric')} value={<span style={{ fontSize: '0.9rem' }}>{e.metric}</span>} />
            <Metric label={t('findings.ev.observedVal')} value={num(e.value)} />
            <Metric label={t('findings.ev.baselineLabel')} value={num(e.baseline_mean)} />
            <Metric label={t('findings.ev.deviations')} value={dec(e.zscore, 1)} />
            <Metric label={t('findings.ev.distinctDest')} value={num(e.unique_destinations)} />
          </dl>
        </div>
      )
    default:
      return <pre className="mono-block">{JSON.stringify(f.evidence, null, 2)}</pre>
  }
}

function AiBox({ f }: { f: Finding }) {
  const { t } = useTranslation()
  if (!f.llm_verdict) {
    return (
      <section className="ai-box" aria-label={t('findings.templateBoxTitle')}>
        <div className="ai-head"><Bot size={16} aria-hidden /> {t('findings.templateBoxTitle')} <span className="badge outline">{t('findings.noAiBadge')}</span></div>
        <div className="ai-body">
          <p>{t('findings.templateBoxNote')}</p>
          {f.llm_explanation && <div><h4>{t('findings.explanation')}</h4><p>{f.llm_explanation}</p></div>}
          {f.llm_recommendation && <div><h4>{t('findings.recommendation')}</h4><p>{f.llm_recommendation}</p></div>}
        </div>
      </section>
    )
  }
  const conf = f.llm_confidence ?? 0
  return (
    <section className="ai-box" aria-label={t('findings.aiBoxTitle')}>
      <div className="ai-head">
        <Sparkles size={16} aria-hidden /> {t('findings.aiBoxTitle')}
        <span className="small" style={{ fontWeight: 400, color: 'var(--ink-3)' }}>{t('findings.aiBoxHint')}</span>
      </div>
      <div className="ai-body">
        <div className="row" style={{ gap: 20 }}>
          <div><h4>{t('findings.verdict')}</h4><span className={`badge ${f.llm_verdict === 'real' ? 'crit' : f.llm_verdict === 'noise' ? '' : 'med'}`}>{tVerdict(f.llm_verdict)}</span></div>
          <div><h4>{t('findings.confidence')}</h4><span className="conf"><span className="conf-bar"><i style={{ width: `${conf * 100}%` }} /></span>{ratioPct(conf)}</span></div>
          {f.llm_model && <div><h4>{t('findings.model')}</h4><span className="mono small">{f.llm_model}</span></div>}
        </div>
        {f.llm_explanation && <div><h4>{t('findings.explanation')}</h4><p>{f.llm_explanation}</p></div>}
        {f.llm_recommendation && <div><h4>{t('findings.recommendation')}</h4><p>{f.llm_recommendation}</p></div>}
      </div>
    </section>
  )
}

function RelatedLogs({ id }: { id: number }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<number | null>(null)
  const fmt = useFmt()
  const q = useGet<Page<FirewallLog>>(`/findings/${id}/related-logs`, { page, page_size: 10 }, { keep: true })
  return (
    <section className="panel" aria-labelledby="rl">
      <div className="panel-head"><h2 id="rl">{t('findings.relatedLogs')}</h2><span className="hint">{t('findings.relatedLogsHint')}</span></div>
      <DataState q={q} skeleton={<SkeletonRows rows={5} />} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('findings.noRelatedLogs')} />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th>{t('common.date')}</th><th>{t('logs.action')}</th><th>{t('findings.origin')}</th><th>{t('findings.destination')}</th><th>{t('logs.direction')}</th><th className="num">{t('dashboard.outbound')}</th></tr></thead>
                <tbody>{d.items.map((l) => (
                  <tr key={l.id} className="clickable" onClick={() => setSel(l.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSel(l.id) }}>
                    <td className="nowrap">{fmt.dt(l.ts)}</td><td><ActionBadge action={l.action} /></td>
                    <td className="mono">{l.src_ip}</td><td className="mono">{l.dst_ip}{l.dst_port ? `:${l.dst_port}` : ''}</td>
                    <td>{tDirection(l.direction)}</td><td className="num">{bytes(l.bytes_out)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <Pagination page={d.page} pageSize={d.page_size} total={d.total} onPage={setPage} />
            <LogDrawer log={d.items.find((l) => l.id === sel)} onClose={() => setSel(null)} />
          </>
        )}
      </DataState>
    </section>
  )
}

export default function FindingDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { can, user } = useAuth()
  const fmt = useFmt()
  const toast = useToast()
  const qc = useQueryClient()
  const path = `/findings/${id}`
  const q = useGet<Finding>(path)
  const canUpdate = can('findings:update')
  const canRe = can('findings:execute') || canUpdate
  const users = useGet<Page<User>>('/users', { page_size: 100 }, { enabled: canUpdate && can('users:view'), retry: false })
  const [body, setBody] = useState('')

  const patch = useMutation({
    mutationFn: (b: Partial<{ status: FindingStatus; severity: Severity; assigned_to_id: number | null; is_noise: boolean }>) => api.patch<Finding>(path, b),
    onSuccess: (f) => { qc.setQueryData([path, {}], f); void qc.invalidateQueries({ queryKey: ['/findings'] }); toast.ok(t('findings.updated')) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const comment = useMutation({
    mutationFn: (b: string) => api.post<Finding>(`${path}/comments`, { body: b }),
    onSuccess: (f) => { qc.setQueryData([path, {}], f); setBody(''); toast.ok(t('findings.commentAdded')) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const reanalyze = useMutation({
    mutationFn: () => api.post<Finding>(`${path}/reanalyze`),
    onSuccess: (f) => { qc.setQueryData([path, {}], f); toast.ok(t('findings.reanalyzed')) },
    onError: (e) => toast.err(errMsg(e)),
  })

  if (q.isPending) return <div className="page"><Skeleton h={30} w="50%" /><div style={{ height: 16 }} /><SkeletonRows rows={8} h={22} /></div>
  if (q.isError) return <div className="page"><div className="panel"><DataState q={q}>{() => null}</DataState></div></div>
  const f = q.data

  const assignees = new Map<number, string>()
  if (user) assignees.set(user.id, user.full_name)
  if (f.assigned_to) assignees.set(f.assigned_to.id, f.assigned_to.full_name)
  users.data?.items.filter((u) => u.is_active).forEach((u) => assignees.set(u.id, u.full_name))

  function addComment(e: FormEvent) { e.preventDefault(); if (body.trim()) comment.mutate(body.trim()) }

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/findings">{t('findings.title')}</Link><ChevronRight size={14} aria-hidden /><span>#{f.id}</span></nav>
      <PageHead title={f.title}>
        {canRe && <Button onClick={() => reanalyze.mutate()} loading={reanalyze.isPending}><RefreshCw size={15} /> {t('findings.reanalyze')}</Button>}
      </PageHead>
      <div className="row" style={{ marginBottom: 16, marginTop: -8 }}>
        <SeverityBadge severity={f.severity} /> <StatusBadge status={f.status} />
        <span className="badge outline">{tFindingType(f.finding_type)}</span>
        {f.is_noise && <span className="badge">{t('findings.markedNoise')}</span>}
        <span className="small muted">{t('findings.scoreSeen', { score: f.score.toFixed(0), count: num(f.occurrences), unit: t('findings.timeUnit', { count: f.occurrences }) })}</span>
      </div>

      <div className="detail-grid">
        <div className="stack" style={{ gap: 16 }}>
          <section className="panel">
            <div className="panel-head"><h2>{t('findings.whatItMeans')}</h2></div>
            <div className="panel-body"><p>{tFindingPlain(f.finding_type)}</p></div>
          </section>

          <section className="panel" aria-labelledby="ev">
            <div className="panel-head"><h2 id="ev">{t('findings.measuredEvidence')}</h2><span className="hint">{t('findings.measuredEvidenceHint')}</span></div>
            <div className="panel-body"><Evidence f={f} /></div>
          </section>

          <AiBox f={f} />

          <RelatedLogs id={f.id} />

          <section className="panel" aria-labelledby="cm">
            <div className="panel-head"><h2 id="cm">{t('findings.comments')}</h2></div>
            <div className="panel-body">
              {f.comments && f.comments.length > 0 ? f.comments.map((c) => (
                <div className="comment" key={c.id}><div className="who">{c.author} <span className="muted" style={{ fontWeight: 400 }}>· {fmt.dt(c.created_at)}</span></div><p>{c.body}</p></div>
              )) : <p className="muted">{t('findings.noComments')}</p>}
              {canUpdate && (
                <form onSubmit={addComment} className="stack" style={{ marginTop: 12 }}>
                  <TextArea label={t('findings.addComment')} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('findings.commentPh')} />
                  <div><Button type="submit" variant="primary" disabled={!body.trim()} loading={comment.isPending}>{t('findings.commentBtn')}</Button></div>
                </form>
              )}
            </div>
          </section>
        </div>

        <aside className="stack" style={{ gap: 16 }}>
          <section className="panel" aria-labelledby="gest">
            <div className="panel-head"><h2 id="gest">{t('findings.management')}</h2></div>
            <div className="panel-body stack">
              <SelectField label={t('common.status')} value={f.status} disabled={!canUpdate || patch.isPending} onChange={(e) => patch.mutate({ status: e.target.value as FindingStatus })} options={FINDING_STATUSES.map((value) => ({ value, label: tStatus(value) }))} />
              <SelectField label={t('findings.severity')} value={f.severity} disabled={!canUpdate || patch.isPending} onChange={(e) => patch.mutate({ severity: e.target.value as Severity })} options={SEVERITIES.map((s) => ({ value: s, label: tSeverity(s) }))} />
              <SelectField label={t('findings.assignedTo')} value={f.assigned_to?.id ?? ''} disabled={!canUpdate || patch.isPending} placeholder={t('findings.unassigned')}
                onChange={(e) => patch.mutate({ assigned_to_id: e.target.value ? Number(e.target.value) : null })}
                options={[...assignees].map(([value, label]) => ({ value, label }))} />
              <Check label={t('findings.isNoiseCheck')} checked={f.is_noise} disabled={!canUpdate || patch.isPending} onChange={(c) => patch.mutate({ is_noise: c })} />
              {!canUpdate && <p className="small muted">{t('findings.readOnlyHint')}</p>}
            </div>
          </section>
          <section className="panel">
            <div className="panel-head"><h2>{t('findings.context')}</h2></div>
            <dl className="panel-body dl">
              {f.src_ip && <><dt>{t('findings.origin')}</dt><dd><Link className="mono" to={`/logs?src_ip=${f.src_ip}`}>{f.src_ip}</Link></dd></>}
              {f.dst_ip && <><dt>{t('findings.destination')}</dt><dd><Link className="mono" to={`/logs?dst_ip=${f.dst_ip}`}>{f.dst_ip}{f.dst_port ? `:${f.dst_port}` : ''}</Link></dd></>}
              {f.proto && <><dt>{t('findings.protocol')}</dt><dd>{f.proto.toUpperCase()}</dd></>}
              <dt>{t('findings.firstSeen')}</dt><dd>{fmt.dt(f.first_seen)}</dd>
              <dt>{t('findings.lastSeen')}</dt><dd>{fmt.dt(f.last_seen)}</dd>
              {f.window_start && <><dt>{t('findings.window')}</dt><dd>{fmt.dt(f.window_start)} – {fmt.dt(f.window_end)}</dd></>}
              <dt>{t('findings.created')}</dt><dd>{fmt.dt(f.created_at)}</dd>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  )
}
