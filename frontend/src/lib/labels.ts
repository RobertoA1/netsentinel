import type {
  Severity, FindingType, FindingStatus, LlmVerdict, LogAction, Direction,
  SourceFormat, AuditEventType, AlertChannel, RangeKey,
} from '../api/types'
import i18n from '../i18n'

export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low', 'info']
export const FINDING_TYPES: FindingType[] = ['beaconing', 'unusual_port', 'exfiltration', 'ids_alert', 'talker_anomaly']
export const FINDING_STATUSES: FindingStatus[] = ['new', 'in_review', 'confirmed', 'false_positive', 'closed']
export const AUDIT_EVENT_TYPES: AuditEventType[] = [
  'login', 'logout', 'login_failed', 'module_enter', 'module_exit', 'create', 'update', 'delete', 'export', 'execute',
]
export const ALERT_CHANNELS: AlertChannel[] = ['in_app', 'email', 'webhook']
export const LOG_ACTIONS: LogAction[] = ['pass', 'block', 'alert']
export const DIRECTIONS: Direction[] = ['outbound', 'inbound', 'internal']
export const LOG_TYPES = ['firewall', 'ids', 'flow'] as const
export const SOURCE_FORMATS: SourceFormat[] = ['opnsense_filterlog', 'suricata_eve', 'ctu13_binetflow']
export const CRITICALITIES = ['low', 'medium', 'high', 'critical'] as const
export const ASSET_TYPE_KEYS = ['workstation', 'server', 'network', 'printer', 'iot', 'other'] as const

/** Peldaños de la regla de intensidad (1 a 5). */
export const SEVERITY_STEPS: Record<Severity, number> = { critical: 5, high: 4, medium: 3, low: 2, info: 1 }

export const tSeverity = (s: Severity) => i18n.t(`labels.severity.${s}`)
export const tFindingType = (t: FindingType) => i18n.t(`labels.findingType.${t}`)
export const tFindingPlain = (t: FindingType) => i18n.t(`labels.findingPlain.${t}`)
export const tStatus = (s: FindingStatus) => i18n.t(`labels.findingStatus.${s}`)
export const tVerdict = (v: LlmVerdict) => i18n.t(`labels.verdict.${v}`)
export const tAction = (a: LogAction) => i18n.t(`labels.logAction.${a}`)
export const tDirection = (d: Direction) => i18n.t(`labels.direction.${d}`)
export const tFormat = (f: SourceFormat) => i18n.t(`labels.format.${f}`)
export const tLogType = (t: 'firewall' | 'ids' | 'flow') => i18n.t(`labels.logType.${t}`)
export const tEvent = (e: AuditEventType | string) => i18n.t(`labels.eventType.${e}`, { defaultValue: e })
export const tChannel = (c: AlertChannel) => i18n.t(`labels.channel.${c}`)
export const tRange = (r: RangeKey) => i18n.t(`labels.range.${r}`)
export const tCriticality = (c: 'low' | 'medium' | 'high' | 'critical') => i18n.t(`labels.criticality.${c}`)
export const tAssetType = (a: string) => i18n.t(`labels.assetType.${a}`, { defaultValue: a })
export const tActionPerm = (a: string) => i18n.t(`labels.actionPerm.${a}`, { defaultValue: a })

export const MODULES: Record<string, { label: string; path: string }> = {
  dashboard: { label: 'Panel', path: '/dashboard' },
  findings: { label: 'Hallazgos', path: '/findings' },
  alerts: { label: 'Alertas', path: '/alerts' },
  logs: { label: 'Registros', path: '/logs' },
  reports: { label: 'Reportes', path: '/reports' },
  assistant: { label: 'Chatbot IA', path: '/assistant' },
  ingestion: { label: 'Ingesta', path: '/ingestion' },
  assets: { label: 'Activos', path: '/assets' },
  sources: { label: 'Fuentes', path: '/sources' },
  lists: { label: 'Listas', path: '/lists' },
  detection: { label: 'Detección', path: '/detection' },
  llm: { label: 'Motor IA', path: '/llm' },
  users: { label: 'Usuarios', path: '/users' },
  roles: { label: 'Roles', path: '/roles' },
  audit: { label: 'Bitácora', path: '/audit' },
  ml_data: { label: 'ML · Datos', path: '/ml/datos' },
  ml_training: { label: 'ML · Entrenamiento', path: '/ml/entrenamiento' },
  ml_evaluation: { label: 'ML · Evaluación', path: '/ml/evaluacion' },
  ml_explain: { label: 'ML · Explicabilidad', path: '/ml/explicabilidad' },
  ml_inference: { label: 'ML · Inferencia', path: '/ml/inferencia' },
  ml_optuna: { label: 'ML · Optuna', path: '/ml/optuna' },
}

export function moduleOfRoute(pathname: string): string | null {
  let best: string | null = null
  for (const [code, m] of Object.entries(MODULES)) {
    if ((pathname === m.path || pathname.startsWith(m.path + '/')) && (!best || m.path.length > MODULES[best].path.length)) best = code
  }
  return best
}

export const moduleLabel = (code: string | null | undefined) =>
  (code ? i18n.t(`modules.${code}`, { defaultValue: MODULES[code]?.label ?? code }) : '—')

// Legacy exports kept for any remaining references (e.g. ML pages)
export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Crítica', high: 'Alta', medium: 'Media', low: 'Baja', info: 'Informativa',
}
export const FINDING_TYPE_LABEL: Record<FindingType, string> = {
  beaconing: 'Beaconing', unusual_port: 'Puerto inusual', exfiltration: 'Exfiltración',
  ids_alert: 'Alerta IDS', talker_anomaly: 'Anomalía de talker',
}
export const FORMAT_LABEL: Record<SourceFormat, string> = {
  opnsense_filterlog: 'OPNsense filterlog', suricata_eve: 'Suricata EVE', ctu13_binetflow: 'CTU-13 binetflow',
}
