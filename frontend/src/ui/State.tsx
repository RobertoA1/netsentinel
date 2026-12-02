import type { ReactNode } from 'react'
import { AlertCircle, Inbox } from 'lucide-react'
import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ApiError } from '../api/client'
import { errMsg } from '../lib/utils'

export function Skeleton({ h = 14, w = '100%' }: { h?: number; w?: string | number }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden />
}
export function SkeletonRows({ rows = 6, h = 18 }: { rows?: number; h?: number }) {
  const { t } = useTranslation()
  return (
    <div className="panel-body stack" role="status" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={h} w={`${100 - (i % 3) * 8}%`} />)}
    </div>
  )
}
export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="state">
      {icon ?? <Inbox size={28} aria-hidden />}
      <h3>{title}</h3>
      {children && <div className="muted" style={{ maxWidth: '56ch' }}>{children}</div>}
      {action}
    </div>
  )
}
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation()
  const forbidden = error instanceof ApiError && error.status === 403
  return (
    <div className="state err" role="alert">
      <AlertCircle size={28} aria-hidden />
      <h3>{forbidden ? t('common.noPermission') : t('common.loadError')}</h3>
      <p>{errMsg(error)}</p>
      {onRetry && !forbidden && <Button onClick={onRetry}>{t('common.retry')}</Button>}
    </div>
  )
}

interface DSProps<T> {
  q: UseQueryResult<T>
  children: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  skeleton?: ReactNode
}
export function DataState<T>({ q, children, isEmpty, empty, skeleton }: DSProps<T>) {
  const { t } = useTranslation()
  if (q.isPending) return <>{skeleton ?? <SkeletonRows />}</>
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  if (isEmpty?.(q.data as T)) return <>{empty ?? <EmptyState title={t('common.noData')} />}</>
  return <>{children(q.data as T)}</>
}

export function PageHead({ title, desc, children }: { title: string; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  )
}
