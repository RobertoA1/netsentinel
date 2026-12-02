import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Power } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { Role, User } from '../api/types'
import { useAuth, useCan } from '../auth/AuthProvider'
import { CrudPage } from '../ui/CrudPage'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { TextField } from '../ui/Fields'
import { useToast } from '../ui/Toast'
import { validatePassword } from './ChangePassword'
import { useFmt } from '../lib/format'
import { errMsg, initials } from '../lib/utils'

export default function Users() {
  const { t } = useTranslation()
  const roles = useGet<Role[]>('/roles', undefined, { retry: false })
  const can = useCan('users')
  const { user: me } = useAuth()
  const fmt = useFmt()
  const toast = useToast()
  const qc = useQueryClient()
  const [reset, setReset] = useState<User | null>(null)
  const [pw, setPw] = useState('')
  const [pwErr, setPwErr] = useState<string | null>(null)

  const toggle = useMutation({
    mutationFn: (u: User) => api.put(`/users/${u.id}`, { username: u.username, email: u.email, full_name: u.full_name, role_id: u.role.id, is_active: !u.is_active, profile: u.profile }),
    onSuccess: (_d, u) => { toast.ok(u.is_active ? t('users.deactivated') : t('users.activated')); void qc.invalidateQueries({ queryKey: ['/users'] }) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const doReset = useMutation({
    mutationFn: (u: User) => api.post(`/users/${u.id}/reset-password`, { new_password: pw }),
    onSuccess: () => { toast.ok(t('users.resetDone')); setReset(null); setPw('') },
    onError: (e) => setPwErr(errMsg(e)),
  })
  function submitReset(e: FormEvent) {
    e.preventDefault()
    const m = validatePassword(pw)
    setPwErr(m)
    if (!m && reset) doReset.mutate(reset)
  }

  const roleOpts = (roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))

  return (
    <>
      <CrudPage<User>
        module="users" path="/users" paginated searchable noun={t('users.noun')} title={t('users.title')}
        desc={t('users.desc')}
        blank={{ username: '', full_name: '', email: '', password: '', role_id: roleOpts[0]?.value ?? '', is_active: true, job_title: '', department: '', phone: '' }}
        toForm={(u) => ({ username: u.username, full_name: u.full_name, email: u.email, role_id: u.role.id, is_active: u.is_active, job_title: u.profile?.job_title ?? '', department: u.profile?.department ?? '', phone: u.profile?.phone ?? '' })}
        toBody={(f, editing) => {
          const { job_title, department, phone, role_id, password, ...rest } = f
          const body: Record<string, unknown> = { ...rest, role_id: Number(role_id), profile: { ...(editing?.profile ?? {}), job_title, department, phone } }
          if (!editing) body.password = password
          return body
        }}
        canDelete={(u) => u.id !== me?.id}
        deleteMessage={(u) => t('users.deleteMsg', { name: u.full_name, username: u.username })}
        columns={[
          { header: t('users.colUser'), cell: (u) => (
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <span className="avatar" style={{ background: u.profile?.avatar_color || 'var(--accent)' }}>{initials(u.full_name)}</span>
              <span><span className="cell-main">{u.full_name}</span><br /><span className="small muted mono">{u.username}</span></span>
            </span>) },
          { header: t('users.colEmail'), cell: (u) => u.email },
          { header: t('users.colRole'), cell: (u) => <span className="badge accent">{u.role.name}</span> },
          { header: t('common.status'), cell: (u) => <span className={`badge ${u.is_active ? 'ok' : ''}`}>{u.is_active ? t('common.active') : t('common.inactive')}</span> },
          { header: t('users.colLastLogin'), cell: (u) => fmt.dt(u.last_login_at) },
        ]}
        fields={[
          { key: 'full_name', label: t('users.fieldFullName'), required: true },
          { key: 'username', label: t('users.fieldUsername'), required: true, mono: true, validate: (v) => (/^[a-zA-Z0-9._-]{3,}$/.test(v) ? null : t('users.badUsername')) },
          { key: 'email', label: t('users.colEmail'), type: 'email', required: true, validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? null : t('users.badEmail')) },
          { key: 'role_id', label: t('users.colRole'), type: 'select', required: true, options: roleOpts },
          { key: 'password', label: t('users.fieldPassword'), type: 'password', required: true, onlyOnCreate: true, help: t('users.fieldPasswordHelp'), validate: (v) => validatePassword(v) },
          { key: 'job_title', label: t('users.fieldJob') },
          { key: 'department', label: t('users.fieldDept') },
          { key: 'phone', label: t('users.fieldPhone') },
          { key: 'is_active', label: t('users.fieldActive'), type: 'switch', full: true },
        ]}
        rowActions={(u) => can.update && (
          <>
            <Button size="sm" variant="ghost" icon onClick={() => { setReset(u); setPw(''); setPwErr(null) }} aria-label={t('users.resetTitle')} title={t('users.resetTitle')}><KeyRound size={15} /></Button>
            {u.id !== me?.id && <Button size="sm" variant="ghost" icon onClick={() => toggle.mutate(u)} aria-label={u.is_active ? t('users.deactivate') : t('users.activate')} title={u.is_active ? t('users.deactivate') : t('users.activate')}><Power size={15} /></Button>}
          </>
        )}
      />
      <Dialog open={!!reset} onClose={() => setReset(null)} title={t('users.resetTitle')}
        footer={<><Button onClick={() => setReset(null)}>{t('common.cancel')}</Button><Button variant="primary" type="submit" form="reset-form" loading={doReset.isPending}>{t('users.resetBtn')}</Button></>}>
        <form id="reset-form" onSubmit={submitReset} noValidate className="stack">
          <p>{t('users.resetDesc', { name: reset?.full_name })}</p>
          <TextField label={t('users.tempPwd')} type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} error={pwErr} help={t('password.help')} />
        </form>
      </Dialog>
    </>
  )
}
