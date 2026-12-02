import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX, Plug } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { LlmSettings, LlmTestResult } from '../api/types'
import { useCan } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { SelectField, Switch, TextField } from '../ui/Fields'
import { DataState, PageHead, SkeletonRows } from '../ui/State'
import { useToast } from '../ui/Toast'
import { errMsg } from '../lib/utils'
import { dec } from '../lib/format'

function Form({ data, canEdit, canTest }: { data: LlmSettings; canEdit: boolean; canTest: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const [f, setF] = useState({
    provider: (data.provider ?? 'ollama') as 'ollama' | 'openai',
    enabled: data.enabled,
    base_url: data.base_url,
    model: data.model,
    temperature: String(data.temperature),
    timeout_seconds: String(data.timeout_seconds),
    noise: String(data.noise_confidence_threshold),
  })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [result, setResult] = useState<LlmTestResult | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  function changeProvider(p: 'ollama' | 'openai') {
    setF((x) => ({
      ...x,
      provider: p,
      base_url: p === 'openai' ? 'https://api.openai.com/v1' : 'http://ollama:11434',
      model: p === 'openai' ? 'gpt-6-luna' : 'llama3.2:3b',
    }))
  }

  const save = useMutation({
    mutationFn: (b: LlmSettings) => api.put<LlmSettings>('/settings/llm', b),
    onSuccess: () => { toast.ok(t('llm.saved')); void qc.invalidateQueries({ queryKey: ['/settings/llm'] }); void qc.invalidateQueries({ queryKey: ['/health'] }) },
    onError: (e) => toast.err(errMsg(e)),
  })
  const test = useMutation({
    mutationFn: () => api.post<LlmTestResult>('/settings/llm/test'),
    onSuccess: setResult,
    onError: (e) => setResult({ ok: false, model: f.model, latency_ms: 0, message: errMsg(e) }),
  })
  const rng = (v: string, a: number, b: number) => (v.trim() !== '' && !Number.isNaN(+v) && +v >= a && +v <= b ? null : t('llm.errRange', { a, b }))
  function submit(e: FormEvent) {
    e.preventDefault()
    const er: Record<string, string | null> = {
      base_url: /^https?:\/\/\S+$/.test(f.base_url) ? null : t('llm.errUrl'),
      model: f.model.trim() ? null : t('llm.errModel'),
      temperature: rng(f.temperature, 0, 2), timeout_seconds: rng(f.timeout_seconds, 1, 600), noise: rng(f.noise, 0, 1),
    }
    const clean = Object.fromEntries(Object.entries(er).filter(([, v]) => v)) as Record<string, string>
    setErrs(clean)
    if (Object.keys(clean).length) return
    save.mutate({
      provider: f.provider,
      enabled: f.enabled,
      base_url: f.base_url.trim(),
      model: f.model.trim(),
      temperature: +f.temperature,
      timeout_seconds: +f.timeout_seconds,
      noise_confidence_threshold: +f.noise,
    })
  }
  return (
    <div className="stack" style={{ gap: 16 }}>
      <form onSubmit={submit} noValidate className="panel">
        <div className="panel-head"><h2>{t('llm.connTitle')}</h2></div>
        <div className="panel-body stack">
          <Switch label={t('llm.enableSwitch')} checked={f.enabled} onChange={(c) => setF((x) => ({ ...x, enabled: c }))} disabled={!canEdit} />
          {!f.enabled && <div className="banner warn">{t('llm.disabledWarn')}</div>}
          {f.provider === 'openai' && <div className="banner">{t('llm.openaiKeyNote')}</div>}
          <div className="form-grid">
            <SelectField
              label={t('llm.provider')}
              value={f.provider}
              onChange={(e) => changeProvider(e.target.value as 'ollama' | 'openai')}
              disabled={!canEdit}
              options={[
                { value: 'openai', label: t('llm.providerOpenAI') },
                { value: 'ollama', label: t('llm.providerOllama') },
              ]}
            />
            <TextField label={t('llm.model')} mono value={f.model} onChange={set('model')} error={errs.model} disabled={!canEdit} />
            <TextField label={t('llm.baseUrl')} className="full" mono value={f.base_url} onChange={set('base_url')} error={errs.base_url} disabled={!canEdit} />
            <TextField label={t('llm.timeout')} inputMode="numeric" value={f.timeout_seconds} onChange={set('timeout_seconds')} error={errs.timeout_seconds} disabled={!canEdit} />
            <TextField label={t('llm.temperature')} inputMode="decimal" value={f.temperature} onChange={set('temperature')} error={errs.temperature} disabled={!canEdit} help={t('llm.temperatureHelp')} />
            <TextField label={t('llm.noiseThreshold')} className="full" inputMode="decimal" value={f.noise} onChange={set('noise')} error={errs.noise} disabled={!canEdit} help={t('llm.noiseHelp')} />
          </div>
          {canEdit && <div><Button variant="primary" type="submit" loading={save.isPending}>{t('common.save')}</Button></div>}
        </div>
      </form>
      {canTest && (
        <section className="panel">
          <div className="panel-head"><h2>{t('llm.testTitle')}</h2><span className="hint">{t('llm.testHint')}</span></div>
          <div className="panel-body stack">
            <div><Button onClick={() => { setResult(null); test.mutate() }} loading={test.isPending}><Plug size={15} /> {t('llm.testBtn')}</Button></div>
            {result && (
              <div className={`banner ${result.ok ? 'ok' : 'err'}`} role="status">
                {result.ok ? <CircleCheck size={18} aria-hidden /> : <CircleX size={18} aria-hidden />}
                <div><b>{result.ok ? t('llm.testOk') : t('llm.testFail')}</b>
                  <div>{result.message}</div>
                  {result.ok && <div className="small muted">{t('llm.testLatency', { model: result.model, sec: dec(result.latency_ms / 1000, 1) })}</div>}</div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

export default function Llm() {
  const { t } = useTranslation()
  const can = useCan('llm')
  const q = useGet<LlmSettings>('/settings/llm')
  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <PageHead title={t('llm.title')} desc={t('llm.desc')} />
      <DataState q={q} skeleton={<div className="panel"><SkeletonRows rows={6} /></div>}>{(d) => <Form data={d} canEdit={can.update} canTest={can.execute || can.update} />}</DataState>
    </div>
  )
}
