import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useGet } from '../api/hooks'
import type { Finding, Page } from '../api/types'
import { useFilters } from '../lib/useFilters'
import { DataState, EmptyState, PageHead, SkeletonRows } from '../ui/State'
import { Button } from '../ui/Button'
import { DemoDatasetButton } from '../ui/DemoDatasetButton'
import { Check, SelectField, TextField } from '../ui/Fields'
import { TimeFilter } from '../ui/TimeFilter'
import { Pagination } from '../ui/Pagination'
import { SeverityBadge } from '../ui/Gauge'
import { StatusBadge, VerdictBadge } from '../ui/Badges'
import { num, useFmt } from '../lib/format'
import { FINDING_STATUSES, FINDING_TYPES, SEVERITIES, tFindingType, tSeverity, tStatus } from '../lib/labels'

export default function Findings() {
  const { t } = useTranslation()
  const F = useFilters({ range: '30d', is_noise: 'false' })
  const fmt = useFmt()
  const nav = useNavigate()
  const v = F.values
  const q = useGet<Page<Finding>>('/findings', { ...F.params, sort: '-last_seen' }, { keep: true })
  const sf = (k: string) => (e: { target: { value: string } }) => F.set({ [k]: e.target.value })
  const showNoise = v.is_noise !== 'false'
  const active = ['q', 'finding_type', 'severity', 'status', 'src_ip', 'dst_ip', 'from', 'to'].some((k) => v[k]) || showNoise

  return (
    <div className="page">
      <PageHead title={t('findings.title')} desc={t('findings.desc')} />
      <section className="panel">
        <div className="filters" role="search" aria-label={t('findings.filtersAria')}>
          <TextField label={t('common.search')} className="wide" value={v.q || ''} onChange={sf('q')} placeholder={t('findings.searchPh')} />
          <SelectField label={t('common.type')} value={v.finding_type || ''} onChange={sf('finding_type')} placeholder={t('common.all')} options={FINDING_TYPES.map((value) => ({ value, label: tFindingType(value) }))} />
          <SelectField label={t('findings.severity')} value={v.severity || ''} onChange={sf('severity')} placeholder={t('common.allF')} options={SEVERITIES.map((s) => ({ value: s, label: tSeverity(s) }))} />
          <SelectField label={t('common.status')} value={v.status || ''} onChange={sf('status')} placeholder={t('common.all')} options={FINDING_STATUSES.map((value) => ({ value, label: tStatus(value) }))} />
          <TextField label={t('findings.srcIp')} mono value={v.src_ip || ''} onChange={sf('src_ip')} />
          <TimeFilter values={v} set={F.set} />
          <div className="field"><span className="label">&nbsp;</span><Check label={t('findings.showNoise')} checked={showNoise} onChange={(c) => F.set({ is_noise: c ? 'all' : 'false' })} /></div>
          {active && <Button variant="ghost" onClick={() => F.reset()}><X size={15} /> {t('common.reset')}</Button>}
        </div>
        <DataState q={q} skeleton={<SkeletonRows rows={8} h={22} />} isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState title={t('findings.emptyTitle')} action={!active ? <DemoDatasetButton /> : undefined}>{showNoise ? t('findings.emptyNoise') : t('findings.emptyNoNoise')}</EmptyState>}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr>
                    <th>{t('findings.severity')}</th><th>{t('findings.colFinding')}</th><th>{t('common.type')}</th><th>{t('common.status')}</th>
                    <th>{t('findings.colAi')}</th><th className="num">{t('findings.colScore')}</th><th className="num">{t('findings.colTimes')}</th>
                    <th>{t('findings.colLast')}</th><th>{t('findings.colAssigned')}</th>
                  </tr></thead>
                  <tbody>
                    {d.items.map((f) => (
                      <tr key={f.id} className="clickable" onClick={() => nav(`/findings/${f.id}`)} style={f.is_noise ? { opacity: 0.72 } : undefined}>
                        <td><SeverityBadge severity={f.severity} /></td>
                        <td style={{ maxWidth: 380, minWidth: 240 }}>
                          <a href={`/findings/${f.id}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); nav(`/findings/${f.id}`) }} className="cell-main" style={{ color: 'inherit', textDecoration: 'none' }}>{f.title}</a>
                          <div className="small muted mono">{f.src_ip ?? '—'}{f.dst_ip ? ` → ${f.dst_ip}${f.dst_port ? ':' + f.dst_port : ''}` : ''}</div>
                        </td>
                        <td>{tFindingType(f.finding_type)}</td>
                        <td><StatusBadge status={f.status} /></td>
                        <td>{f.is_noise ? <span className="badge">{t('dashboard.noise')}</span> : <VerdictBadge verdict={f.llm_verdict} />}</td>
                        <td className="num">{f.score.toFixed(0)}</td>
                        <td className="num">{num(f.occurrences)}</td>
                        <td className="nowrap">{fmt.short(f.last_seen)}</td>
                        <td>{f.assigned_to?.full_name ?? <span className="muted">{t('findings.unassigned')}</span>}</td>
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
    </div>
  )
}
