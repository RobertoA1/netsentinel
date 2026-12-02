import { useTranslation } from 'react-i18next'
import { CrudPage } from '../ui/CrudPage'
import type { Source } from '../api/types'
import { SOURCE_FORMATS, tFormat } from '../lib/labels'
import { num, useFmt } from '../lib/format'

export default function Sources() {
  const { t } = useTranslation()
  const fmt = useFmt()
  return (
    <CrudPage<Source>
      module="sources" path="/sources" noun={t('sources.noun')} title={t('sources.title')}
      desc={t('sources.desc')}
      emptyHelp={t('sources.emptyHelp')}
      blank={{ name: '', format: 'opnsense_filterlog', description: '', enabled: true }}
      deleteMessage={(s) => t('sources.deleteMsg', { name: s.name, count: num(s.log_count) })}
      columns={[
        { header: t('sources.colName'), cell: (s) => <span className="cell-main">{s.name}</span> },
        { header: t('sources.colFormat'), cell: (s) => tFormat(s.format) },
        { header: t('common.status'), cell: (s) => <span className={`badge ${s.enabled ? 'ok' : ''}`}>{s.enabled ? t('common.activeF') : t('common.inactiveF')}</span> },
        { header: t('sources.colLogs'), num: true, cell: (s) => num(s.log_count) },
        { header: t('sources.colLastIngest'), cell: (s) => fmt.dt(s.last_ingest_at) },
      ]}
      fields={[
        { key: 'name', label: t('sources.colName'), required: true },
        { key: 'format', label: t('sources.fieldFormat'), type: 'select', required: true, options: SOURCE_FORMATS.map((value) => ({ value, label: tFormat(value) })) },
        { key: 'description', label: t('sources.fieldDesc'), type: 'textarea', full: true },
        { key: 'enabled', label: t('sources.fieldEnabled'), type: 'switch', full: true },
      ]}
    />
  )
}
