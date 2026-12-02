import { useTranslation } from 'react-i18next'
import { Field } from './Fields'

export function TimeFilter({ values, set }: { values: Record<string, string>; set: (p: Record<string, string | null>) => void }) {
  const { t } = useTranslation()
  const custom = !!(values.from || values.to)
  return (
    <>
      <Field label={t('common.range')}>
        {(p) => (
          <select className="select" {...p} value={custom ? 'custom' : values.range || ''}
            onChange={(e) => {
              const v = e.target.value
              if (v === 'custom') set({ range: null, from: new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10) })
              else set({ range: v || null, from: null, to: null })
            }}>
            <option value="">{t('common.rangeAll')}</option>
            <option value="1h">{t('common.range1h')}</option>
            <option value="24h">{t('common.range24h')}</option>
            <option value="7d">{t('common.range7d')}</option>
            <option value="30d">{t('common.range30d')}</option>
            <option value="custom">{t('common.rangeCustom')}</option>
          </select>
        )}
      </Field>
      {custom && (
        <>
          <Field label={t('common.from')} className="narrow">{(p) => <input className="input" type="date" {...p} value={values.from || ''} onChange={(e) => set({ from: e.target.value || null })} style={{ width: 150 }} />}</Field>
          <Field label={t('common.to')} className="narrow">{(p) => <input className="input" type="date" {...p} value={values.to || ''} onChange={(e) => set({ to: e.target.value || null })} style={{ width: 150 }} />}</Field>
        </>
      )}
    </>
  )
}
