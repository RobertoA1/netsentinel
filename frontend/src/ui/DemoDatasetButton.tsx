import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Database } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { IngestRun, IngestStatus } from '../api/types'
import { useCan } from '../auth/AuthProvider'
import { errMsg } from '../lib/utils'
import { Button } from './Button'
import { useToast } from './Toast'

export function DemoDatasetButton({
  variant = 'primary',
  onlyWhenEmpty = true,
  onLoaded,
}: {
  variant?: 'primary' | 'default'
  onlyWhenEmpty?: boolean
  onLoaded?: (r: IngestRun) => void
}) {
  const { t } = useTranslation()
  const can = useCan('ingestion')
  const st = useGet<IngestStatus>('/ingest/status', undefined, { enabled: can.execute, retry: false })
  const qc = useQueryClient()
  const toast = useToast()
  const demo = useMutation({
    mutationFn: () => api.post<IngestRun>('/ingest/dataset', { rebase_time: true }),
    onSuccess: (r) => {
      toast.ok(t('dashboard.demoLoaded'))
      onLoaded?.(r)
      void qc.invalidateQueries()
    },
    onError: (e) => toast.err(errMsg(e)),
  })

  if (!can.execute || !st.data?.dataset_available) return null
  if (onlyWhenEmpty && st.data.dataset_loaded) return null

  return (
    <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
      <Button variant={variant} loading={demo.isPending} onClick={() => demo.mutate()}>
        <Database size={16} aria-hidden /> {t('dashboard.loadDemo')}
      </Button>
      {demo.isPending && <p className="small muted" role="status">{t('dashboard.demoLoading')}</p>}
    </div>
  )
}
