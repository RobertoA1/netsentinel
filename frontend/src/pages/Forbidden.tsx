import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../ui/State'

export function Forbidden() {
  const { t } = useTranslation()
  return (
    <div className="page">
      <EmptyState title={t('forbidden.title')} icon={<ShieldOff size={30} aria-hidden />} action={<Link className="btn" to="/">{t('common.goHome')}</Link>}>
        {t('forbidden.desc')}
      </EmptyState>
    </div>
  )
}
export function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="page">
      <EmptyState title={t('forbidden.notFoundTitle')} action={<Link className="btn" to="/">{t('common.goHome')}</Link>}>
        {t('forbidden.notFoundDesc')}
      </EmptyState>
    </div>
  )
}
