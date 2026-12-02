import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { num } from '../lib/format'

export function Pagination({ page, pageSize, total, onPage, onSize }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; onSize?: (s: number) => void }) {
  const { t } = useTranslation()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="pager">
      <span>{t('common.rangeOf', { from: num(from), to: num(to), total: num(total) })}</span>
      <div className="row">
        {onSize && (
          <label className="row small" style={{ gap: 6 }}>
            {t('common.rows')}
            <select className="select" style={{ width: 70, minHeight: 28, padding: '2px 6px' }} value={pageSize} onChange={(e) => onSize(Number(e.target.value))}>
              {[25, 50, 100].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        <Button size="sm" icon disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('common.prevPage')}><ChevronLeft size={16} /></Button>
        <span aria-live="polite">{t('common.pageOf', { page, pages })}</span>
        <Button size="sm" icon disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('common.nextPage')}><ChevronRight size={16} /></Button>
      </div>
    </div>
  )
}
