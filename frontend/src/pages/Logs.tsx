import { useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGet } from '../api/hooks'
import type { FirewallLog, Page, Source } from '../api/types'
import { useFilters } from '../lib/useFilters'
import { PageHead, DataState, EmptyState, SkeletonRows } from '../ui/State'
import { Button } from '../ui/Button'
import { DemoDatasetButton } from '../ui/DemoDatasetButton'
import { SelectField, TextField } from '../ui/Fields'
import { TimeFilter } from '../ui/TimeFilter'
import { Pagination } from '../ui/Pagination'
import { Dialog } from '../ui/Dialog'
import { ActionBadge } from '../ui/Badges'
import { bytes, num, duration, useFmt } from '../lib/format'
import { DIRECTIONS, LOG_ACTIONS, LOG_TYPES, tAction, tDirection, tLogType } from '../lib/labels'

export default function Logs() {
  const { t } = useTranslation()
  const F = useFilters({ range: '24h' })
  const fmt = useFmt()
  const [sel, setSel] = useState<number | null>(null)
  const q = useGet<Page<FirewallLog>>('/logs', { ...F.params, sort: '-ts' }, { keep: true })
  const sources = useGet<Page<Source> | Source[]>('/sources', undefined, { retry: false })
  const srcList = Array.isArray(sources.data) ? sources.data : sources.data?.items ?? []
  const v = F.values
  const sf = (k: string) => (e: { target: { value: string } }) => F.set({ [k]: e.target.value })
  const active = ['q', 'src_ip', 'dst_ip', 'dst_port', 'proto', 'action', 'log_type', 'direction', 'source_id', 'from', 'to'].some((k) => v[k])
  const selected = q.data?.items.find((l) => l.id === sel)

  return (
    <div className="page">
      <PageHead title={t('logs.title')} desc={t('logs.desc')} />
      <section className="panel">
        <div className="filters" role="search" aria-label={t('logs.filtersAria')}>
          <TextField label={t('logs.text')} className="wide" value={v.q || ''} onChange={sf('q')} placeholder={t('logs.textPh')} />
          <TextField label={t('logs.srcIp')} mono value={v.src_ip || ''} onChange={sf('src_ip')} />
          <TextField label={t('logs.dstIp')} mono value={v.dst_ip || ''} onChange={sf('dst_ip')} />
          <TextField label={t('logs.dstPort')} className="narrow" inputMode="numeric" value={v.dst_port || ''} onChange={sf('dst_port')} />
          <SelectField label={t('logs.proto')} className="narrow" value={v.proto || ''} onChange={sf('proto')} placeholder={t('common.all')} options={['tcp', 'udp', 'icmp'].map((x) => ({ value: x, label: x.toUpperCase() }))} />
          <SelectField label={t('logs.action')} value={v.action || ''} onChange={sf('action')} placeholder={t('common.allF')} options={LOG_ACTIONS.map((value) => ({ value, label: tAction(value) }))} />
          <SelectField label={t('common.type')} value={v.log_type || ''} onChange={sf('log_type')} placeholder={t('common.all')} options={LOG_TYPES.map((value) => ({ value, label: tLogType(value) }))} />
          <SelectField label={t('logs.direction')} value={v.direction || ''} onChange={sf('direction')} placeholder={t('common.allF')} options={DIRECTIONS.map((value) => ({ value, label: tDirection(value) }))} />
          {srcList.length > 0 && <SelectField label={t('logs.source')} value={v.source_id || ''} onChange={sf('source_id')} placeholder={t('common.allF')} options={srcList.map((s) => ({ value: s.id, label: s.name }))} />}
          <TimeFilter values={v} set={F.set} />
          {active && <Button variant="ghost" onClick={() => F.set({ q: null, src_ip: null, dst_ip: null, dst_port: null, proto: null, action: null, log_type: null, direction: null, source_id: null, from: null, to: null })}><X size={15} /> {t('common.clear')}</Button>}
        </div>
        <DataState q={q} skeleton={<SkeletonRows rows={10} h={20} />} isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState title={t('logs.emptyTitle')} action={!active ? <DemoDatasetButton /> : undefined}>{active ? t('logs.emptyFiltered') : t('logs.emptyNone')}</EmptyState>}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr>
                    <th>{t('common.date')}</th><th>{t('logs.action')}</th><th>{t('findings.origin')}</th><th>{t('findings.destination')}</th><th>Proto</th><th>{t('logs.direction')}</th>
                    <th className="num">{t('dashboard.outbound')}</th><th className="num">{t('dashboard.inbound')}</th><th>{t('logs.colDetail')}</th>
                  </tr></thead>
                  <tbody>
                    {d.items.map((l) => (
                      <tr key={l.id} className={`clickable${sel === l.id ? ' sel' : ''}`} onClick={() => setSel(l.id)}>
                        <td className="nowrap">{fmt.dt(l.ts)}</td>
                        <td><ActionBadge action={l.action} /></td>
                        <td className="mono nowrap">{l.src_ip}{l.src_port ? `:${l.src_port}` : ''}</td>
                        <td className="mono nowrap">{l.dst_ip}{l.dst_port ? `:${l.dst_port}` : ''}</td>
                        <td>{l.proto?.toUpperCase()}</td>
                        <td>{tDirection(l.direction)}</td>
                        <td className="num">{bytes(l.bytes_out)}</td>
                        <td className="num">{bytes(l.bytes_in)}</td>
                        <td className="truncate" style={{ maxWidth: 240 }}>
                          <button className="btn sm ghost" onClick={(e) => { e.stopPropagation(); setSel(l.id) }}>
                            {l.signature || tLogType(l.log_type)}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} pageSize={d.page_size} total={d.total} onPage={(p) => F.set({ page: p }, true)} onSize={(s) => F.set({ page_size: s })} />
            </>
          )}
        </DataState>
      </section>
      <LogDrawer log={selected} onClose={() => setSel(null)} />
    </div>
  )
}

export function LogDrawer({ log, onClose }: { log: FirewallLog | undefined; onClose: () => void }) {
  const { t } = useTranslation()
  const fmt = useFmt()
  return (
    <Dialog open={!!log} onClose={onClose} title={t('logs.drawerTitle')} drawer>
      {log && (
        <div className="stack">
          <dl className="dl">
            <dt>{t('common.date')}</dt><dd>{fmt.dt(log.ts)}</dd>
            <dt>{t('logs.source')}</dt><dd>{log.source_name} · {tLogType(log.log_type)}</dd>
            <dt>{t('logs.action')}</dt><dd><ActionBadge action={log.action} /></dd>
            <dt>{t('findings.origin')}</dt><dd className="mono">{log.src_ip}{log.src_port ? `:${log.src_port}` : ''}</dd>
            <dt>{t('findings.destination')}</dt><dd className="mono">{log.dst_ip}{log.dst_port ? `:${log.dst_port}` : ''}</dd>
            <dt>{t('logs.proto')}</dt><dd>{log.proto?.toUpperCase()}</dd>
            <dt>{t('logs.direction')}</dt><dd>{tDirection(log.direction)}</dd>
            <dt>Bytes</dt><dd>{t('logs.bytesDetail', { out: bytes(log.bytes_out), in: bytes(log.bytes_in) })}</dd>
            <dt>{t('logs.packets')}</dt><dd>{num(log.packets)}</dd>
            <dt>{t('logs.duration')}</dt><dd>{duration(log.duration)}</dd>
            {log.signature && <><dt>{t('logs.idsSig')}</dt><dd>{log.signature} <span className="muted">(#{log.signature_id})</span></dd></>}
            {log.category && <><dt>{t('logs.category')}</dt><dd>{log.category}</dd></>}
            {log.label && <><dt>{t('logs.label')}</dt><dd>{log.label}</dd></>}
          </dl>
          <div>
            <h3 style={{ marginBottom: 6 }}>{t('logs.rawLog')}</h3>
            <pre className="mono-block" tabIndex={0}>{JSON.stringify(log.raw, null, 2)}</pre>
          </div>
        </div>
      )}
    </Dialog>
  )
}
