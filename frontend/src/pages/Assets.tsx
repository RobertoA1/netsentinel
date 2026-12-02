import { useTranslation } from 'react-i18next'
import { CrudPage } from '../ui/CrudPage'
import type { Asset } from '../api/types'
import { ASSET_TYPE_KEYS, CRITICALITIES, tAssetType, tCriticality } from '../lib/labels'
import { parseNumList } from '../ui/Fields'

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/

export default function Assets() {
  const { t } = useTranslation()
  const crit = (c: Asset['criticality']) => (
    <span className={`badge ${c === 'critical' ? 'crit' : c === 'high' ? 'high' : c === 'medium' ? 'med' : 'low'}`}>{tCriticality(c)}</span>
  )
  return (
    <CrudPage<Asset>
      module="assets" path="/assets" paginated searchable noun={t('assets.noun')} title={t('assets.title')}
      desc={t('assets.desc')}
      emptyHelp={t('assets.emptyHelp')}
      blank={{ ip: '', hostname: '', owner: '', asset_type: 'workstation', criticality: 'medium', expected_ports: '', notes: '' }}
      toForm={(a) => ({ ...a, expected_ports: a.expected_ports.join(', ') })}
      toBody={(f) => ({ ...f, expected_ports: typeof f.expected_ports === 'string' ? parseNumList(f.expected_ports) : f.expected_ports })}
      columns={[
        { header: 'IP', cell: (a) => <span className="mono cell-main">{a.ip}</span> },
        { header: t('assets.colName'), cell: (a) => a.hostname || <span className="muted">—</span> },
        { header: t('common.type'), cell: (a) => tAssetType(a.asset_type) },
        { header: t('assets.colCrit'), cell: (a) => crit(a.criticality) },
        { header: t('assets.colOwner'), cell: (a) => a.owner || <span className="muted">—</span> },
        { header: t('assets.colPorts'), cell: (a) => <span className="mono small">{a.expected_ports.join(', ') || '—'}</span> },
      ]}
      fields={[
        { key: 'ip', label: t('assets.fieldIp'), required: true, mono: true, validate: (v) => (IPV4.test(String(v).trim()) || String(v).includes(':') ? null : t('assets.badIp')) },
        { key: 'hostname', label: t('assets.fieldHostname') },
        { key: 'asset_type', label: t('common.type'), type: 'select', required: true, options: ASSET_TYPE_KEYS.map((value) => ({ value, label: tAssetType(value) })) },
        { key: 'criticality', label: t('assets.colCrit'), type: 'select', required: true, options: CRITICALITIES.map((value) => ({ value, label: tCriticality(value) })) },
        { key: 'owner', label: t('assets.colOwner') },
        { key: 'expected_ports', label: t('assets.colPorts'), help: t('assets.fieldPortsHelp'), validate: (v) => (String(v).split(/[,\s]+/).filter(Boolean).every((x) => /^\d+$/.test(x) && +x <= 65535) ? null : t('assets.badPorts')) },
        { key: 'notes', label: t('assets.fieldNotes'), type: 'textarea', full: true },
      ]}
    />
  )
}
