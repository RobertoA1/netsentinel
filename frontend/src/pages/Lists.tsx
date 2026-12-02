import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CrudPage } from '../ui/CrudPage'
import type { ListEntry } from '../api/types'
import { useFmt } from '../lib/format'
import { Segmented } from '../ui/Controls'

const KIND_KEYS = ['ip', 'cidr', 'port', 'domain'] as const
const IP = /^(\d{1,3}\.){3}\d{1,3}$/

export default function Lists() {
  const { t } = useTranslation()
  const fmt = useFmt()
  const [lt, setLt] = useState<'allow' | 'deny'>('deny')

  const validate = (v: string, f: Record<string, any>) => {
    const x = String(v).trim()
    if (f.kind === 'ip') return IP.test(x) || x.includes(':') ? null : t('lists.badIp')
    if (f.kind === 'cidr') return /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(x) ? null : t('lists.badCidr')
    if (f.kind === 'port') return /^\d+$/.test(x) && +x <= 65535 ? null : t('lists.badPort')
    return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(x) ? null : t('lists.badDomain')
  }

  return (
    <CrudPage<ListEntry>
      key={lt}
      module="lists" path="/lists" paginated searchable noun={t('lists.noun')} nounPlural={t('lists.nounPlural')} title={t('lists.title')} editable={false}
      desc={t('lists.desc')}
      emptyHelp={lt === 'deny' ? t('lists.emptyDeny') : t('lists.emptyAllow')}
      queryParams={{ list_type: lt }}
      extraHeader={<Segmented label={t('lists.listTypeLabel')} value={lt} onChange={setLt} options={[{ value: 'deny', label: t('lists.deny') }, { value: 'allow', label: t('lists.allow') }]} />}
      blank={{ list_type: lt, kind: 'ip', value: '', note: '' }}
      columns={[
        { header: t('lists.colKind'), cell: (e) => t(`lists.kind.${e.kind}`) },
        { header: t('lists.colValue'), cell: (e) => <span className="mono cell-main">{e.value}</span> },
        { header: t('lists.colNote'), cell: (e) => e.note || <span className="muted">—</span> },
        { header: t('lists.colAdded'), cell: (e) => fmt.dt(e.created_at) },
      ]}
      fields={[
        { key: 'kind', label: t('lists.colKind'), type: 'select', required: true, options: KIND_KEYS.map((value) => ({ value, label: t(`lists.kind.${value}`) })) },
        { key: 'value', label: t('lists.colValue'), required: true, mono: true, validate },
        { key: 'note', label: t('lists.colNote'), full: true, help: t('lists.noteHelp') },
      ]}
    />
  )
}
