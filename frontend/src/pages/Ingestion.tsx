import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Database, Play, ScanSearch, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { DetectResult, IngestRun, IngestStatus, Page, Source } from '../api/types'
import { useCan } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { Check, Field, SelectField } from '../ui/Fields'
import { Pagination } from '../ui/Pagination'
import { DataState, EmptyState, PageHead, SkeletonRows } from '../ui/State'
import { useToast } from '../ui/Toast'
import { duration, num, relative, useFmt } from '../lib/format'
import { tFormat } from '../lib/labels'
import { errMsg } from '../lib/utils'

const STATUS_CLS: Record<IngestRun['status'], string> = { running: 'accent', success: 'ok', error: 'crit' }

export default function Ingestion() {
  const { t } = useTranslation()
  const can = useCan('ingestion')
  const fmt = useFmt()
  const toast = useToast()
  const qc = useQueryClient()
  const status = useGet<IngestStatus>('/ingest/status', undefined, { refetchInterval: 10_000 })
  const [page, setPage] = useState(1)
  const runs = useGet<Page<IngestRun>>('/ingest/runs', { page, page_size: 15, sort: '-started_at' }, { keep: true, refetchInterval: (q) => ((q.state.data as Page<IngestRun> | undefined)?.items.some((r) => r.status === 'running') ? 3000 : false) })
  const sources = useGet<Page<Source> | Source[]>('/sources', undefined, { retry: false })
  const srcList = (Array.isArray(sources.data) ? sources.data : sources.data?.items ?? []).filter((s) => s.enabled)

  const [sourceId, setSourceId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [runDet, setRunDet] = useState(true)
  const [uploadErr, setUploadErr] = useState<string | null>(null)
  const [last, setLast] = useState<IngestRun | null>(null)
  const [lastDet, setLastDet] = useState<DetectResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const done = (msg: string) => { toast.ok(msg); void qc.invalidateQueries() }

  const upload = useMutation({
    mutationFn: () => { const fd = new FormData(); fd.append('file', file!); fd.append('source_id', sourceId); fd.append('run_detection', String(runDet)); return api.upload<IngestRun>('/ingest/upload', fd) },
    onSuccess: (r) => { setLast(r); setFile(null); if (fileRef.current) fileRef.current.value = ''; done(t('ingestion.fileDone', { n: num(r.logs_inserted) })) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const runIngest = useMutation({
    mutationFn: () => api.post<IngestRun>('/ingest/run', sourceId ? { source_id: Number(sourceId) } : {}),
    onSuccess: (r) => { setLast(r); done(t('ingestion.ingestDone', { n: num(r.logs_inserted) })) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const detect = useMutation({
    mutationFn: () => api.post<DetectResult>('/detect/run', {}),
    onSuccess: (r) => { setLastDet(r); done(t('ingestion.detectDone', { created: r.findings_created, noise: r.findings_noise })) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const dataset = useMutation({
    mutationFn: () => api.post<IngestRun>('/ingest/dataset', { rebase_time: true }),
    onSuccess: (r) => { setLast(r); done(t('dashboard.demoLoaded')) },
    onError: (e) => toast.err(errMsg(e)),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!sourceId) { setUploadErr(t('ingestion.pickSourceErr')); return }
    if (!file) { setUploadErr(t('ingestion.pickFileErr')); return }
    setUploadErr(null); upload.mutate()
  }
  const src = srcList.find((s) => String(s.id) === sourceId)

  return (
    <div className="page">
      <PageHead title={t('ingestion.title')} desc={t('ingestion.desc')} />

      <div className="grid">
        <section className="panel span-7" aria-labelledby="up">
          <div className="panel-head"><h2 id="up">{t('ingestion.uploadTitle')}</h2></div>
          {can.execute ? (
            <form className="panel-body stack" onSubmit={submit} noValidate>
              <SelectField label={t('logs.source')} value={sourceId} onChange={(e) => setSourceId(e.target.value)} placeholder={t('ingestion.chooseSource')} options={srcList.map((s) => ({ value: s.id, label: `${s.name} · ${tFormat(s.format)}` }))}
                help={srcList.length === 0 ? t('ingestion.noActiveSources') : src ? t('ingestion.willParseAs', { fmt: tFormat(src.format) }) : undefined} />
              <Field label={t('ingestion.file')} error={uploadErr && !file ? uploadErr : null}>
                {(p) => <input ref={fileRef} className="input" type="file" {...p} onChange={(e) => setFile(e.target.files?.[0] ?? null)} accept=".log,.txt,.json,.jsonl,.csv,.binetflow,.gz" />}
              </Field>
              {uploadErr && file && <p className="small" role="alert" style={{ color: 'var(--crit-ink)' }}>{uploadErr}</p>}
              <Check label={t('ingestion.runDetAfter')} checked={runDet} onChange={setRunDet} />
              <div><Button variant="primary" type="submit" loading={upload.isPending}><Upload size={15} /> {t('ingestion.uploadBtn')}</Button></div>
              {upload.isPending && <p className="small muted" role="status">{t('ingestion.processing')}</p>}
            </form>
          ) : <div className="panel-body"><p className="muted">{t('ingestion.noUploadPerm')}</p></div>}
        </section>

        <section className="panel span-5" aria-labelledby="est">
          <div className="panel-head"><h2 id="est">{t('ingestion.statusTitle')}</h2></div>
          <DataState q={status} skeleton={<SkeletonRows rows={4} />}>
            {(s) => (
              <div className="panel-body stack">
                <dl className="dl">
                  <dt>{t('ingestion.lastRun')}</dt><dd>{s.last_run ? <>{relative(s.last_run.started_at)} <span className={`badge ${STATUS_CLS[s.last_run.status]}`}>{t(`ingestion.runStatus.${s.last_run.status}`)}</span></> : t('common.none')}</dd>
                  <dt>{t('ingestion.pendingFiles')}</dt><dd>{num(s.pending_files)}</dd>
                  <dt>{t('ingestion.demoDataset')}</dt><dd>{s.dataset_available ? (s.dataset_loaded ? t('ingestion.availableLoaded') : t('ingestion.available')) : t('ingestion.notOnServer')}</dd>
                </dl>
                {can.execute && (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="row">
                      <Button onClick={() => runIngest.mutate()} loading={runIngest.isPending}><Play size={15} /> {t('ingestion.runIngest')}</Button>
                      <Button onClick={() => detect.mutate()} loading={detect.isPending}><ScanSearch size={15} /> {t('ingestion.runDetect')}</Button>
                      {s.dataset_available && <Button variant={s.dataset_loaded ? undefined : 'primary'} onClick={() => dataset.mutate()} loading={dataset.isPending}><Database size={15} /> {s.dataset_loaded ? t('ingestion.reloadDemo') : t('ingestion.loadDemo')}</Button>}
                    </div>
                    {dataset.isPending && <p className="small muted" role="status">{t('dashboard.demoLoading')}</p>}
                  </div>
                )}
              </div>
            )}
          </DataState>
        </section>
      </div>

      {(last || lastDet) && (
        <div className="banner ok" role="status" style={{ marginBottom: 16 }}>
          <div>
            {last && <div><b>{t('ingestion.lastActionSummary')}</b> {t('ingestion.lastActionText', { lines: num(last.lines_read), logs: num(last.logs_inserted), errs: num(last.parse_errors), findings: num(last.findings_created), noise: num(last.findings_noise) })}</div>}
            {lastDet && <div><b>{t('ingestion.detectSummary')}</b> {t('ingestion.detectText', { created: lastDet.findings_created, updated: lastDet.findings_updated, noise: lastDet.findings_noise, dur: duration(lastDet.duration_ms / 1000) })}</div>}
          </div>
        </div>
      )}

      <section className="panel" aria-labelledby="hist">
        <div className="panel-head"><h2 id="hist">{t('ingestion.historyTitle')}</h2></div>
        <DataState q={runs} skeleton={<SkeletonRows rows={6} />} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('ingestion.noRuns')}>{t('ingestion.noRunsDesc')}</EmptyState>}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr>
                    <th>{t('ingestion.colStart')}</th><th>{t('ingestion.colTrigger')}</th><th>{t('ingestion.colSourceFile')}</th><th>{t('common.status')}</th>
                    <th className="num">{t('ingestion.colLines')}</th><th className="num">{t('ingestion.colLogs')}</th><th className="num">{t('ingestion.colErrors')}</th>
                    <th className="num">{t('ingestion.colFindings')}</th><th className="num">{t('ingestion.colNoise')}</th><th className="num">{t('ingestion.colDuration')}</th>
                  </tr></thead>
                  <tbody>{d.items.map((r) => (
                    <tr key={r.id}>
                      <td className="nowrap">{fmt.dt(r.started_at)}</td><td>{t(`ingestion.trigger.${r.trigger}`)}</td>
                      <td>{r.source_name ?? '—'}{r.filename && <div className="small muted mono">{r.filename}</div>}</td>
                      <td><span className={`badge ${STATUS_CLS[r.status]}`}>{t(`ingestion.runStatus.${r.status}`)}</span>{r.error && <div className="small" style={{ color: 'var(--crit-ink)', maxWidth: 280 }}>{r.error}</div>}</td>
                      <td className="num">{num(r.lines_read)}</td><td className="num">{num(r.logs_inserted)}</td>
                      <td className="num" style={r.parse_errors ? { color: 'var(--high-ink)' } : undefined}>{num(r.parse_errors)}</td>
                      <td className="num">{num(r.findings_created)}</td><td className="num muted">{num(r.findings_noise)}</td>
                      <td className="num">{r.finished_at ? duration((new Date(r.finished_at).getTime() - new Date(r.started_at).getTime()) / 1000) : '—'}</td>
                    </tr>))}</tbody>
                </table>
              </div>
              <Pagination page={d.page} pageSize={d.page_size} total={d.total} onPage={setPage} />
            </>
          )}
        </DataState>
      </section>
    </div>
  )
}
