import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { TextField } from '../ui/Fields'
import { ThemeLangControls } from '../ui/ThemeLangControls'
import { Logo } from '../Layout'
import { errMsg } from '../lib/utils'

export function Login() {
  const { t } = useTranslation()
  const { user, login } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const from = (loc.state as { from?: string } | null)?.from || '/'

  if (user) return <Navigate to={user.must_change_password ? '/change-password' : from} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!u.trim() || !p) { setErr(t('login.missingFields')); return }
    setBusy(true); setErr(null)
    try {
      const me = await login(u.trim(), p)
      nav(me.must_change_password ? '/change-password' : from, { replace: true })
    } catch (x) { setErr(errMsg(x)) } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <section className="login-aside">
        <div className="brand" style={{ padding: 0 }}><Logo size={32} /> NetSentinel</div>
        <div>
          <h1>{t('login.headline')}</h1>
          <p>{t('login.description')}</p>
        </div>
        <div className="scale" aria-hidden>
          <div><span className="gauge lg"><i className="on" /><i className="on" /><i className="on" /><i className="on" /><i className="on" /></span> {t('login.scaleCrit')}</div>
          <div><span className="gauge lg"><i className="on" /><i className="on" /><i className="on" /><i /><i /></span> {t('login.scaleMed')}</div>
          <div><span className="gauge lg"><i className="on" /><i /><i /><i /><i /></span> {t('login.scaleInfo')}</div>
        </div>
      </section>
      <form className="login-form" onSubmit={submit} noValidate>
        <div className="login-controls">
          <ThemeLangControls />
        </div>
        <div>
          <h2 style={{ fontSize: '1.375rem' }}>{t('login.title')}</h2>
          <p className="muted">{t('login.subtitle')}</p>
        </div>
        {err && <div className="banner err" role="alert">{err}</div>}
        <TextField label={t('login.username')} autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} autoFocus />
        <TextField label={t('login.password')} type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
        <Button variant="primary" type="submit" loading={busy}>{t('login.submit')}</Button>
        <p className="small muted">{t('login.lockoutHint')}</p>
      </form>
    </div>
  )
}
