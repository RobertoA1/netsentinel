import { useTranslation } from 'react-i18next'
import type { Severity } from '../api/types'
import { SEVERITY_STEPS, tSeverity } from '../lib/labels'

const CLS: Record<Severity, string> = { critical: 'crit', high: 'high', medium: 'med', low: 'low', info: 'info' }

export function Gauge({ severity, large }: { severity: Severity; large?: boolean }) {
  const { t } = useTranslation()
  const n = SEVERITY_STEPS[severity]
  const lbl = tSeverity(severity)
  return (
    <span className={`gauge sev-${CLS[severity]}${large ? ' lg' : ''}`} role="img" aria-label={t('labels.severityAria', { label: lbl.toLowerCase(), n })}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  useTranslation()
  return (
    <span className={`badge ${CLS[severity]}`}>
      <Gauge severity={severity} />
      {tSeverity(severity)}
    </span>
  )
}
