import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { DetectionSettings, RetentionSettings } from '../api/types'
import { useCan } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { Switch, TextField } from '../ui/Fields'
import { DataState, PageHead, SkeletonRows } from '../ui/State'
import { useToast } from '../ui/Toast'
import { errMsg } from '../lib/utils'

const nStr = (n: number | undefined) => (n === undefined ? '' : String(n))
const list = (s: string) => s.split(/[,\s]+/).filter(Boolean)

function numErr(v: string, min: number, max: number, int = false, rngMsg?: (a: number, b: number) => string): string | null {
  if (v.trim() === '' || Number.isNaN(Number(v))) return rngMsg ? rngMsg(min, max) : `${min}..${max}`
  const n = Number(v)
  if (int && !Number.isInteger(n)) return rngMsg ? rngMsg(min, max) : `${min}..${max}`
  if (n < min || n > max) return rngMsg ? rngMsg(min, max) : `${min}..${max}`
  return null
}

function DetectionForm({ data, canEdit }: { data: DetectionSettings; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState(() => ({
    beacon_min_connections: nStr(data.beacon_min_connections), beacon_max_cv: nStr(data.beacon_max_cv), beacon_min_score: nStr(data.beacon_min_score),
    exfil_zscore: nStr(data.exfil_zscore), exfil_min_mb: nStr(Math.round(data.exfil_min_bytes / 1048576)),
    common_ports: data.common_ports.join(', '), unusual_port_min_connections: nStr(data.unusual_port_min_connections),
    internal_cidrs: data.internal_cidrs.join(', '), detection_window_hours: nStr(data.detection_window_hours),
  }))
  const [errs, setErrs] = useState<Record<string, string>>({})
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = useMutation({
    mutationFn: (b: DetectionSettings) => api.put<DetectionSettings>('/settings/detection', b),
    onSuccess: () => { toast.ok(t('detection.saved')); void qc.invalidateQueries({ queryKey: ['/settings/detection'] }) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const rng = (a: number, b: number) => t('llm.errRange', { a, b })
  function submit(e: FormEvent) {
    e.preventDefault()
    const er: Record<string, string | null> = {
      beacon_min_connections: numErr(f.beacon_min_connections, 3, 10000, true, rng),
      beacon_max_cv: numErr(f.beacon_max_cv, 0.01, 2, false, rng),
      beacon_min_score: numErr(f.beacon_min_score, 0, 100, false, rng),
      exfil_zscore: numErr(f.exfil_zscore, 0.5, 20, false, rng),
      exfil_min_mb: numErr(f.exfil_min_mb, 0, 1_000_000, false, rng),
      unusual_port_min_connections: numErr(f.unusual_port_min_connections, 1, 10000, true, rng),
      detection_window_hours: numErr(f.detection_window_hours, 1, 720, true, rng),
      common_ports: list(f.common_ports).every((x) => /^\d+$/.test(x) && +x <= 65535) ? null : t('assets.badPorts'),
      internal_cidrs: list(f.internal_cidrs).length && list(f.internal_cidrs).every((x) => /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(x)) ? null : t('lists.badCidr'),
    }
    const clean = Object.fromEntries(Object.entries(er).filter(([, v]) => v)) as Record<string, string>
    setErrs(clean)
    if (Object.keys(clean).length) return
    save.mutate({
      beacon_min_connections: +f.beacon_min_connections, beacon_max_cv: +f.beacon_max_cv, beacon_min_score: +f.beacon_min_score,
      exfil_zscore: +f.exfil_zscore, exfil_min_bytes: Math.round(+f.exfil_min_mb * 1048576),
      common_ports: list(f.common_ports).map(Number), unusual_port_min_connections: +f.unusual_port_min_connections,
      internal_cidrs: list(f.internal_cidrs), detection_window_hours: +f.detection_window_hours,
    })
  }
  const dis = !canEdit
  return (
    <form onSubmit={submit} noValidate className="stack" style={{ gap: 16 }}>
      <section className="panel">
        <div className="panel-head"><h2>{t('detection.beaconing')}</h2><span className="hint">{t('detection.beaconingHint')}</span></div>
        <div className="panel-body form-grid">
          <TextField label={t('detection.minConn')} inputMode="numeric" value={f.beacon_min_connections} onChange={set('beacon_min_connections')} error={errs.beacon_min_connections} disabled={dis} help={t('detection.minConnHelp')} />
          <TextField label={t('detection.maxCv')} inputMode="decimal" value={f.beacon_max_cv} onChange={set('beacon_max_cv')} error={errs.beacon_max_cv} disabled={dis} help={t('detection.maxCvHelp')} />
          <TextField label={t('detection.minScore')} inputMode="numeric" value={f.beacon_min_score} onChange={set('beacon_min_score')} error={errs.beacon_min_score} disabled={dis} help={t('detection.minScoreHelp')} />
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><h2>{t('detection.exfil')}</h2><span className="hint">{t('detection.exfilHint')}</span></div>
        <div className="panel-body form-grid">
          <TextField label={t('detection.zscore')} inputMode="decimal" value={f.exfil_zscore} onChange={set('exfil_zscore')} error={errs.exfil_zscore} disabled={dis} help={t('detection.zscoreHelp')} />
          <TextField label={t('detection.minVol')} inputMode="numeric" value={f.exfil_min_mb} onChange={set('exfil_min_mb')} error={errs.exfil_min_mb} disabled={dis} help={t('detection.minVolHelp')} />
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><h2>{t('detection.portsNet')}</h2></div>
        <div className="panel-body form-grid">
          <TextField label={t('detection.commonPorts')} className="full" mono value={f.common_ports} onChange={set('common_ports')} error={errs.common_ports} disabled={dis} help={t('detection.commonPortsHelp')} />
          <TextField label={t('detection.unusualMinConn')} inputMode="numeric" value={f.unusual_port_min_connections} onChange={set('unusual_port_min_connections')} error={errs.unusual_port_min_connections} disabled={dis} />
          <TextField label={t('detection.windowHours')} inputMode="numeric" value={f.detection_window_hours} onChange={set('detection_window_hours')} error={errs.detection_window_hours} disabled={dis} />
          <TextField label={t('detection.internalCidrs')} className="full" mono value={f.internal_cidrs} onChange={set('internal_cidrs')} error={errs.internal_cidrs} disabled={dis} help={t('detection.internalCidrsHelp')} />
        </div>
      </section>
      {canEdit && <div><Button variant="primary" type="submit" loading={save.isPending}>{t('detection.saveParams')}</Button></div>}
    </form>
  )
}

function RetentionForm({ data, canEdit }: { data: RetentionSettings; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState({ logs_days: nStr(data.logs_days), findings_days: nStr(data.findings_days), audit_days: nStr(data.audit_days) })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: (b: RetentionSettings) => api.put<RetentionSettings>('/settings/retention', b),
    onSuccess: () => { toast.ok(t('detection.retentionSaved')); void qc.invalidateQueries({ queryKey: ['/settings/retention'] }) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const rng = (a: number, b: number) => t('llm.errRange', { a, b })
  function submit(e: FormEvent) {
    e.preventDefault()
    const er = Object.fromEntries(Object.entries({
      logs_days: numErr(f.logs_days, 1, 3650, true, rng),
      findings_days: numErr(f.findings_days, 1, 3650, true, rng),
      audit_days: numErr(f.audit_days, 30, 3650, true, rng),
    }).filter(([, v]) => v)) as Record<string, string>
    setErrs(er)
    if (Object.keys(er).length) return
    save.mutate({ logs_days: +f.logs_days, findings_days: +f.findings_days, audit_days: +f.audit_days })
  }
  return (
    <form onSubmit={submit} noValidate className="panel">
      <div className="panel-head"><h2>{t('detection.retentionTitle')}</h2><span className="hint">{t('detection.retentionHint')}</span></div>
      <div className="panel-body form-grid">
        <TextField label={t('detection.logsDays')} inputMode="numeric" value={f.logs_days} onChange={set('logs_days')} error={errs.logs_days} disabled={!canEdit} />
        <TextField label={t('detection.findingsDays')} inputMode="numeric" value={f.findings_days} onChange={set('findings_days')} error={errs.findings_days} disabled={!canEdit} />
        <TextField label={t('detection.auditDays')} inputMode="numeric" value={f.audit_days} onChange={set('audit_days')} error={errs.audit_days} disabled={!canEdit} help={t('detection.auditDaysHelp')} />
        {canEdit && <div className="full"><Button variant="primary" type="submit" loading={save.isPending}>{t('detection.saveRetention')}</Button></div>}
      </div>
    </form>
  )
}

function MlToggle({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const q = useGet<{ model: { name: string } | null; pipeline_enabled: boolean }>('/ml/inference/active', undefined, { retry: false })
  const toast = useToast()
  const qc = useQueryClient()
  const sw = useMutation({ mutationFn: (enabled: boolean) => api.put('/ml/inference/pipeline', { enabled }), onSuccess: () => { toast.ok(t('detection.settingSaved')); void qc.invalidateQueries({ queryKey: ['/ml/inference/active'] }) }, onError: (e) => toast.err(errMsg(e)) })
  if (q.isError || !q.data) return null
  return (
    <section className="panel" aria-label={t('detection.mlTitle')}>
      <div className="panel-head"><h2>{t('detection.mlTitle')}</h2><span className="hint">{t('detection.mlHint')}</span></div>
      <div className="panel-body stack">
        <Switch label={t('detection.mlSwitch')} checked={q.data.pipeline_enabled} disabled={!canEdit || !q.data.model || sw.isPending} onChange={(v) => sw.mutate(v)} />
        <p className="small muted">{q.data.model ? <>Active model: <b>{q.data.model.name}</b>.</> : <Link to="/ml/evaluacion">ML · Evaluation</Link>}</p>
      </div>
    </section>
  )
}

export default function Detection() {
  const { t } = useTranslation()
  const can = useCan('detection')
  const d = useGet<DetectionSettings>('/settings/detection')
  const r = useGet<RetentionSettings>('/settings/retention', undefined, { retry: false })
  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <PageHead title={t('detection.title')} desc={t('detection.desc')} />
      <DataState q={d} skeleton={<div className="panel"><SkeletonRows rows={8} /></div>}>{(data) => <DetectionForm data={data} canEdit={can.update} />}</DataState>
      <div style={{ height: 16 }} />
      <MlToggle canEdit={can.update} />
      <div style={{ height: 16 }} />
      {r.isError ? null : <DataState q={r} skeleton={<div className="panel"><SkeletonRows rows={3} /></div>}>{(data) => <RetentionForm data={data} canEdit={can.update} />}</DataState>}
    </div>
  )
}
