import { useTranslation } from 'react-i18next'
import type { FindingStatus, LogAction, LlmVerdict } from '../api/types'
import { tAction, tStatus, tVerdict } from '../lib/labels'

export function StatusBadge({ status }: { status: FindingStatus }) {
  useTranslation()
  const cls = status === 'new' ? 'accent' : status === 'in_review' ? 'med' : status === 'confirmed' ? 'crit' : status === 'false_positive' ? '' : 'ok'
  return <span className={`badge ${cls}`}>{tStatus(status)}</span>
}
export function ActionBadge({ action }: { action: LogAction }) {
  useTranslation()
  return <span className={`badge ${action === 'block' ? 'crit' : action === 'alert' ? 'med' : ''}`}>{tAction(action)}</span>
}
export function VerdictBadge({ verdict }: { verdict: LlmVerdict | null }) {
  const { t } = useTranslation()
  if (!verdict) return <span className="badge outline">{t('labels.verdict.none')}</span>
  return <span className={`badge ${verdict === 'real' ? 'crit' : verdict === 'noise' ? '' : 'med'}`}>{t('labels.verdict.prefix', { label: tVerdict(verdict) })}</span>
}
