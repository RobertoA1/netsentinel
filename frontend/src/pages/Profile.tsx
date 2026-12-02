import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import type { UserMe } from '../api/types'
import { Button } from '../ui/Button'
import { TextField, SelectField } from '../ui/Fields'
import { PageHead } from '../ui/State'
import { useToast } from '../ui/Toast'
import { useTheme, type ThemePref } from '../lib/theme'
import { useLang, type Lang } from '../i18n'
import { Segmented } from '../ui/Controls'
import { PasswordForm } from './ChangePassword'
import { errMsg } from '../lib/utils'
import { useFmt } from '../lib/format'

const TZ = ['America/Lima', 'America/Bogota', 'America/Guayaquil', 'America/Santiago', 'America/Mexico_City', 'America/Argentina/Buenos_Aires', 'America/New_York', 'Europe/Madrid', 'UTC']
const COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#c2410c', '#be185d', '#475569']

export default function Profile() {
  const { t } = useTranslation()
  const { user, setUser } = useAuth()
  const { pref, setPref } = useTheme()
  const { lang, setLang } = useLang()
  const toast = useToast()
  const fmt = useFmt()
  const [f, setF] = useState(() => ({
    full_name: user!.full_name, email: user!.email, job_title: user!.profile.job_title, department: user!.profile.department,
    phone: user!.profile.phone, timezone: user!.profile.timezone, avatar_color: user!.profile.avatar_color, theme: user!.profile.theme,
  }))
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (!f.full_name.trim()) er.full_name = t('profile.enterName')
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = t('profile.enterEmail')
    setErrs(er)
    if (Object.keys(er).length) return
    setBusy(true)
    try {
      const me = await api.put<UserMe>('/auth/me/profile', { ...f, theme: pref, language: lang })
      setUser(me)
      toast.ok(t('profile.updated'))
    } catch (x) { toast.err(errMsg(x)) } finally { setBusy(false) }
  }

  return (
    <div className="page">
      <PageHead title={t('profile.title')} desc={t('profile.desc')} />
      <div className="grid">
        <section className="panel span-8" aria-labelledby="p-datos">
          <div className="panel-head"><h2 id="p-datos">{t('profile.personalData')}</h2></div>
          <form className="panel-body stack" onSubmit={submit} noValidate>
            <div className="form-grid">
              <TextField label={t('profile.fullName')} value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
              <TextField label={t('profile.email')} type="email" value={f.email} onChange={set('email')} error={errs.email} />
              <TextField label={t('profile.jobTitle')} value={f.job_title} onChange={set('job_title')} />
              <TextField label={t('profile.department')} value={f.department} onChange={set('department')} />
              <TextField label={t('profile.phone')} value={f.phone} onChange={set('phone')} />
              <SelectField label={t('profile.timezone')} value={f.timezone} onChange={set('timezone')} options={(TZ.includes(f.timezone) ? TZ : [f.timezone, ...TZ]).map((z) => ({ value: z, label: z }))} help={t('profile.nowTime', { t: fmt.dt(new Date().toISOString()) })} />
            </div>
            <div className="field">
              <span className="label">{t('profile.avatarColor')}</span>
              <div className="row" role="radiogroup" aria-label={t('profile.avatarColor')}>
                {COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={f.avatar_color === c} aria-label={c}
                    onClick={() => setF((x) => ({ ...x, avatar_color: c }))}
                    style={{ width: 28, height: 28, borderRadius: '50%', background: c, border: f.avatar_color === c ? '3px solid var(--ink)' : '2px solid var(--surface)', cursor: 'pointer', boxShadow: '0 0 0 1px var(--line-strong)' }} />
                ))}
              </div>
            </div>
            <div className="row" style={{ gap: 24 }}>
              <div className="field">
                <span className="label">{t('theme.label')}</span>
                <Segmented<ThemePref>
                  label={t('theme.label')}
                  value={pref}
                  onChange={(v) => setPref(v, true)}
                  options={[
                    { value: 'light', label: t('theme.light') },
                    { value: 'dark', label: t('theme.dark') },
                    { value: 'system', label: t('theme.system') },
                  ]}
                />
              </div>
              <div className="field">
                <span className="label">{t('lang.label')}</span>
                <Segmented<Lang>
                  label={t('lang.label')}
                  value={lang}
                  onChange={(v) => setLang(v, true)}
                  options={[
                    { value: 'es', label: t('lang.es') },
                    { value: 'en', label: t('lang.en') },
                  ]}
                />
              </div>
            </div>
            <div><Button variant="primary" type="submit" loading={busy}>{t('common.saveChanges')}</Button></div>
          </form>
        </section>
        <aside className="span-4 stack">
          <section className="panel">
            <div className="panel-head"><h2>{t('profile.account')}</h2></div>
            <dl className="panel-body dl">
              <dt>{t('login.username')}</dt><dd className="mono">{user!.username}</dd>
              <dt>{t('common.roleLabel')}</dt><dd>{user!.role.name}</dd>
              <dt>{t('profile.lastLogin')}</dt><dd>{fmt.dt(user!.last_login_at)}</dd>
              <dt>{t('profile.permissions')}</dt><dd>{user!.permissions.length}</dd>
            </dl>
          </section>
        </aside>
      </div>
      <section className="panel" style={{ maxWidth: 560 }} aria-labelledby="p-pass">
        <div className="panel-head"><h2 id="p-pass">{t('profile.changePassword')}</h2></div>
        <div className="panel-body"><PasswordForm onDone={() => toast.ok(t('password.updated'))} /></div>
      </section>
    </div>
  )
}
