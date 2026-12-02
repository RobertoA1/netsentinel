import { useState } from 'react'
import { Download, X } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { AuditEvent, AuditSummary, ModuleSession, Page, User } from '../api/types'
import { useFilters } from '../lib/useFilters'
import { useCan } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { Tabs } from '../ui/Controls'
import { SelectField, TextField } from '../ui/Fields'
import { TimeFilter } from '../ui/TimeFilter'
import { Pagination } from '../ui/Pagination'
import { Dialog } from '../ui/Dialog'
import { DataState, EmptyState, PageHead, SkeletonRows } from '../ui/State'
import { useToast } from '../ui/Toast'
import { duration, num, useFmt } from '../lib/format'
import { AUDIT_EVENT_TYPES, MODULES, moduleLabel, tEvent } from '../lib/labels'
import { download, errMsg } from '../lib/utils'

type Tab = 'events' | 'sessions' | 'summary'

export default function Audit() {
  const { t } = useTranslation()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('events')
  const F = useFilters({ range: '7d' })
  const canUsers = useCan('users')
  const canAudit = useCan('audit')
  const users = useGet<Page<User>>('/users', { page_size: 100 }, { enabled: canUsers.view, retry: false })
  const v = F.values

  const exp = useMutation({
    mutationFn: (format: 'csv' | 'json') => api.downloadGet('/audit/export', { ...F.params, page: undefined, page_size: undefined, format }),
    onSuccess: ({ blob, filename }, format) => {
      download(blob, filename)
      toast.ok(t('audit.exportedOk', { fmt: format.toUpperCase() }))
    },
    onError: (e) => toast.err(errMsg(e)),
  })

  const common = (
    <>
      {users.data && <SelectField label={t('audit.user')} value={v.user_id || ''} onChange={(e) => F.set({ user_id: e.target.value })} placeholder={t('common.all')} options={users.data.items.map((u) => ({ value: u.id, label: u.full_name }))} />}
      <SelectField label={t('audit.module')} value={v.module || ''} onChange={(e) => F.set({ module: e.target.value })} placeholder={t('common.all')} options={Object.keys(MODULES).map((value) => ({ value, label: moduleLabel(value) }))} />
    </>
  )
  const clear = (v.user_id || v.module || v.event_type || v.q) && <Button variant="ghost" onClick={() => F.set({ user_id: null, module: null, event_type: null, q: null })}><X size={15} /> {t('common.clear')}</Button>
  return (
    <div className="page">
      <PageHead title={t('audit.title')} desc={t('audit.desc')}>
        {canAudit.export && (
          <>
            <Button size="sm" onClick={() => exp.mutate('csv')} loading={exp.isPending}><Download size={14} /> {t('common.exportCsv')}</Button>
            <Button size="sm" onClick={() => exp.mutate('json')} loading={exp.isPending}><Download size={14} /> {t('common.exportJson')}</Button>
          </>
        )}
      </PageHead>
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'events', label: t('audit.tabEvents') },
        { value: 'sessions', label: t('audit.tabSessions') },
        { value: 'summary', label: t('audit.tabSummary') },
      ]} />
      <section className="panel">
        <div className="filters" role="search" aria-label={t('audit.filtersAria')}>
          {tab !== 'summary' && common}
          {tab === 'events' && (
            <>
              <SelectField label={t('audit.eventType')} value={v.event_type || ''} onChange={(e) => F.set({ event_type: e.target.value })} placeholder={t('common.all')} options={AUDIT_EVENT_TYPES.map((value) => ({ value, label: tEvent(value) }))} />
              <TextField label={t('audit.text')} className="wide" value={v.q || ''} onChange={(e) => F.set({ q: e.target.value })} placeholder={t('audit.textPh')} />
            </>
          )}
          <TimeFilter values={v} set={F.set} />
          {tab !== 'summary' && clear}
        </div>
        {tab === 'events' && <Events F={F} />}
        {tab === 'sessions' && <Sessions F={F} />}
        {tab === 'summary' && <Summary F={F} />}
      </section>
    </div>
  )
}
type FF = ReturnType<typeof useFilters>

function Events({ F }: { F: FF }) {
  const { t } = useTranslation()
  const fmt = useFmt()
  const [sel, setSel] = useState<AuditEvent | null>(null)
  const q = useGet<Page<AuditEvent>>('/audit/events', { ...F.params, sort: '-ts' }, { keep: true })
  return (
    <DataState q={q} skeleton={<SkeletonRows rows={10} h={20} />} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('audit.noEvents')} />}>
      {(d) => (
        <>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>{t('common.date')}</th><th>{t('audit.user')}</th><th>{t('audit.colEvent')}</th><th>{t('audit.module')}</th><th>{t('audit.colDesc')}</th><th>IP</th></tr></thead>
              <tbody>{d.items.map((e) => (
                <tr key={e.id} className="clickable" onClick={() => setSel(e)} tabIndex={0} onKeyDown={(k) => { if (k.key === 'Enter') setSel(e) }}>
                  <td className="nowrap">{fmt.dt(e.ts)}</td><td className="cell-main">{e.username || '—'}</td>
                  <td><span className={`badge ${e.event_type === 'login_failed' ? 'crit' : e.event_type === 'delete' ? 'high' : e.event_type === 'export' || e.event_type === 'execute' ? 'accent' : ''}`}>{tEvent(e.event_type)}</span></td>
                  <td>{moduleLabel(e.module)}</td><td style={{ maxWidth: 420 }}>{e.description}</td><td className="mono small">{e.ip}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <Pagination page={d.page} pageSize={d.page_size} total={d.total} onPage={(p) => F.set({ page: p }, true)} onSize={(s) => F.set({ page_size: s })} />
          <Dialog open={!!sel} onClose={() => setSel(null)} title={t('audit.detailTitle')} drawer>
            {sel && (
              <div className="stack">
                <dl className="dl">
                  <dt>{t('common.date')}</dt><dd>{fmt.dt(sel.ts)}</dd><dt>{t('audit.user')}</dt><dd>{sel.username}</dd><dt>{t('audit.colEvent')}</dt><dd>{tEvent(sel.event_type)}</dd>
                  <dt>{t('audit.module')}</dt><dd>{moduleLabel(sel.module)}</dd>
                  {sel.entity && <><dt>{t('audit.entity')}</dt><dd>{sel.entity} {sel.entity_id != null && `#${sel.entity_id}`}</dd></>}
                  <dt>{t('audit.colDesc')}</dt><dd>{sel.description}</dd><dt>IP</dt><dd className="mono">{sel.ip}</dd><dt>{t('audit.browser')}</dt><dd className="small">{sel.user_agent}</dd>
                </dl>
                {sel.details && Object.keys(sel.details).length > 0 && <div><h3 style={{ marginBottom: 6 }}>{t('audit.details')}</h3><pre className="mono-block" tabIndex={0}>{JSON.stringify(sel.details, null, 2)}</pre></div>}
              </div>
            )}
          </Dialog>
        </>
      )}
    </DataState>
  )
}

function Sessions({ F }: { F: FF }) {
  const { t } = useTranslation()
  const fmt = useFmt()
  const q = useGet<Page<ModuleSession>>('/audit/module-sessions', { ...F.params, sort: '-entered_at' }, { keep: true })
  return (
    <DataState q={q} skeleton={<SkeletonRows rows={10} h={20} />} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('audit.noSessions')} />}>
      {(d) => (
        <>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>{t('audit.user')}</th><th>{t('audit.module')}</th><th>{t('audit.colEntered')}</th><th>{t('audit.colExited')}</th><th className="num">{t('audit.colDuration')}</th><th>{t('audit.colExitReason')}</th><th>IP</th></tr></thead>
              <tbody>{d.items.map((s) => (
                <tr key={s.id}>
                  <td className="cell-main">{s.username}</td><td>{moduleLabel(s.module)}</td><td className="nowrap">{fmt.dt(s.entered_at)}</td>
                  <td className="nowrap">{s.exited_at ? fmt.dt(s.exited_at) : <span className="badge accent">{t('audit.inProgress')}</span>}</td>
                  <td className="num">{duration(s.duration_seconds)}</td><td>{s.exit_reason ? t(`audit.exitReason.${s.exit_reason}`, { defaultValue: s.exit_reason }) : '—'}</td><td className="mono small">{s.ip}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <Pagination page={d.page} pageSize={d.page_size} total={d.total} onPage={(p) => F.set({ page: p }, true)} onSize={(s) => F.set({ page_size: s })} />
        </>
      )}
    </DataState>
  )
}

function Summary({ F }: { F: FF }) {
  const { t } = useTranslation()
  const fmt = useFmt()
  const q = useGet<AuditSummary>('/audit/summary', { ...F.params, page: undefined, page_size: undefined }, { keep: true })
  return (
    <DataState q={q} skeleton={<SkeletonRows rows={8} />} isEmpty={(d) => d.by_module.length + d.by_user.length + d.by_event_type.length === 0} empty={<EmptyState title={t('audit.noActivity')} />}>
      {(s) => {
        const maxT = Math.max(...s.by_module.map((m) => m.total_seconds), 1)
        const maxE = Math.max(...s.by_event_type.map((m) => m.count), 1)
        return (
          <div className="grid" style={{ padding: 16, marginBottom: 0 }}>
            <section className="span-6" aria-label={t('audit.timeByModule')}>
              <h3 style={{ marginBottom: 8 }}>{t('audit.timeByModule')}</h3>
              <ol className="bar-list" style={{ border: '1px solid var(--line)', borderRadius: 8 }}>
                {s.by_module.map((m) => (
                  <li key={m.module} className="bar-row" style={{ gridTemplateColumns: '130px minmax(0,1fr) 110px' }}>
                    <span className="cell-main">{moduleLabel(m.module)}</span>
                    <div className="bar-track" aria-hidden><div className="bar-fill" style={{ width: `${(m.total_seconds / maxT) * 100}%` }} /></div>
                    <span className="bar-val">{duration(m.total_seconds)}<small>{num(m.visits)} {t('audit.visit', { count: m.visits })}</small></span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="span-6" aria-label={t('audit.eventsByType')}>
              <h3 style={{ marginBottom: 8 }}>{t('audit.eventsByType')}</h3>
              <ol className="bar-list" style={{ border: '1px solid var(--line)', borderRadius: 8 }}>
                {s.by_event_type.map((m) => (
                  <li key={m.event_type} className="bar-row" style={{ gridTemplateColumns: '150px minmax(0,1fr) 60px' }}>
                    <span>{tEvent(m.event_type)}</span>
                    <div className="bar-track" aria-hidden><div className="bar-fill in" style={{ width: `${(m.count / maxE) * 100}%` }} /></div>
                    <span className="bar-val" style={{ minWidth: 0 }}>{num(m.count)}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="span-12" aria-label={t('audit.activityByUser')}>
              <h3 style={{ marginBottom: 8 }}>{t('audit.activityByUser')}</h3>
              <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 8 }}>
                <table className="t">
                  <thead><tr><th>{t('audit.user')}</th><th className="num">{t('audit.moduleVisits')}</th><th className="num">{t('audit.totalTime')}</th><th>{t('audit.lastActivity')}</th></tr></thead>
                  <tbody>{s.by_user.map((u) => <tr key={u.username}><td className="cell-main">{u.username}</td><td className="num">{num(u.visits)}</td><td className="num">{duration(u.total_seconds)}</td><td>{fmt.dt(u.last_seen)}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          </div>
        )
      }}
    </DataState>
  )
}
