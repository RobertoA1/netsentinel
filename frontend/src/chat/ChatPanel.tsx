import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Bot, Loader2, Mic, MicOff, Plus, Send, Sparkles, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api } from '../api/client'
import { useGet } from '../api/hooks'
import type { ChatMessage, ChatSession, ChatStatus, ChatTurn } from '../api/types'
import { useCan } from '../auth/AuthProvider'
import { useLang } from '../i18n'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'
import { errMsg } from '../lib/utils'

interface SpeechRecognitionInstance {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((ev: any) => void) | null
  onerror: ((ev: any) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as Record<string, any>
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

function stripMarkdownForSpeech(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~>#-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function ChatPanel({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { lang } = useLang()
  const loc = useLocation()
  const toast = useToast()
  const qc = useQueryClient()
  const can = useCan('assistant')

  const status = useGet<ChatStatus>('/chat/status', undefined, { retry: false })
  const sessions = useGet<ChatSession[]>('/chat/sessions', undefined, { retry: false })
  const [activeId, setActiveId] = useState<number | null>(null)
  const messagesQ = useGet<ChatMessage[]>(
    activeId ? `/chat/sessions/${activeId}/messages` : '/chat/sessions/0/messages',
    undefined,
    { enabled: activeId !== null, retry: false },
  )

  const [localMsgs, setLocalMsgs] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [voice, setVoice] = useState('nova')
  const [speakingId, setSpeakingId] = useState<number | null>(null)
  const [ttsLoadingId, setTtsLoadingId] = useState<number | null>(null)
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const recogRef = useRef<SpeechRecognitionInstance | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (status.data?.default_voice) setVoice(status.data.default_voice)
  }, [status.data?.default_voice])

  useEffect(() => {
    if (activeId === null && sessions.data && sessions.data.length > 0 && !compact) {
      setActiveId(sessions.data[0].id)
    }
  }, [sessions.data, activeId, compact])

  useEffect(() => {
    if (activeId === null) setLocalMsgs([])
    else if (messagesQ.data) setLocalMsgs(messagesQ.data)
  }, [activeId, messagesQ.data])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [localMsgs.length])

  const stopSpeech = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpeakingId(null)
    setTtsLoadingId(null)
  }, [])

  useEffect(() => stopSpeech, [stopSpeech])

  const speakBrowserFallback = useCallback((msgId: number, text: string, msgLang: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text))
    utter.lang = msgLang === 'en' ? 'en-US' : 'es-PE'
    utter.onend = () => setSpeakingId((cur) => (cur === msgId ? null : cur))
    utter.onerror = () => setSpeakingId((cur) => (cur === msgId ? null : cur))
    setSpeakingId(msgId)
    window.speechSynthesis.speak(utter)
  }, [])

  const speakMessage = useCallback(async (msg: ChatMessage) => {
    if (speakingId === msg.id || ttsLoadingId === msg.id) {
      stopSpeech()
      return
    }
    stopSpeech()
    const msgLang = msg.language === 'en' ? 'en' : lang
    const clean = stripMarkdownForSpeech(msg.content)
    if (!clean) return

    if (status.data?.configured === false) {
      speakBrowserFallback(msg.id, clean, msgLang)
      return
    }

    setTtsLoadingId(msg.id)
    try {
      const blob = await api.postBlob('/chat/tts', { text: clean, language: msgLang, voice })
      const url = URL.createObjectURL(blob)
      audioUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => stopSpeech()
      audio.onerror = () => {
        stopSpeech()
        speakBrowserFallback(msg.id, clean, msgLang)
      }
      setTtsLoadingId(null)
      setSpeakingId(msg.id)
      await audio.play()
    } catch {
      setTtsLoadingId(null)
      speakBrowserFallback(msg.id, clean, msgLang)
    }
  }, [lang, speakBrowserFallback, speakingId, status.data?.configured, stopSpeech, ttsLoadingId, voice])

  const sendMut = useMutation({
    mutationFn: ({ text, mode }: { text: string; mode: 'text' | 'voice' }) =>
      api.post<ChatTurn>('/chat/message', {
        session_id: activeId,
        message: text,
        language: lang,
        input_mode: mode,
        page_context: loc.pathname,
      }),
    onSuccess: (turn, vars) => {
      setActiveId(turn.session.id)
      setLocalMsgs((prev) => [...prev.filter((m) => m.id > 0), turn.user_message, turn.assistant_message])
      void qc.invalidateQueries({ queryKey: ['/chat/sessions'] })
      if (autoSpeak || vars.mode === 'voice') {
        void speakMessage(turn.assistant_message)
      }
    },
    onError: (e) => {
      setLocalMsgs((prev) => prev.filter((m) => m.id > 0))
      toast.err(errMsg(e))
    },
  })

  const delSession = useMutation({
    mutationFn: (id: number) => api.del(`/chat/sessions/${id}`),
    onSuccess: (_d, id) => {
      if (activeId === id) { setActiveId(null); setLocalMsgs([]) }
      void qc.invalidateQueries({ queryKey: ['/chat/sessions'] })
    },
    onError: (e) => toast.err(errMsg(e)),
  })

  const dispatchMessage = useCallback((rawText: string, mode: 'text' | 'voice') => {
    const clean = rawText.trim()
    if (!clean || sendMut.isPending || !can.execute) return
    stopSpeech()
    setInput('')
    const optimistic: ChatMessage = {
      id: -Date.now(),
      session_id: activeId ?? 0,
      role: 'user',
      content: clean,
      input_mode: mode,
      language: lang,
      model: null,
      latency_ms: null,
      created_at: new Date().toISOString(),
    }
    setLocalMsgs((prev) => [...prev, optimistic])
    sendMut.mutate({ text: clean, mode })
  }, [activeId, can.execute, lang, sendMut, stopSpeech])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    dispatchMessage(input, 'text')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      dispatchMessage(input, 'text')
    }
  }

  const stopVoiceCapture = useCallback(() => {
    if (recogRef.current) {
      try { recogRef.current.stop() } catch { /* ignore */ }
      recogRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    setListening(false)
  }, [])

  const startVoiceCapture = useCallback(async () => {
    if (listening) {
      stopVoiceCapture()
      return
    }
    stopSpeech()
    const Ctor = getSpeechRecognitionCtor()
    if (Ctor) {
      try {
        const rec = new Ctor()
        rec.lang = lang === 'en' ? 'en-US' : 'es-PE'
        rec.interimResults = true
        rec.continuous = false
        let finalTranscript = ''
        rec.onresult = (ev: any) => {
          let interim = ''
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const chunk = ev.results[i][0]?.transcript ?? ''
            if (ev.results[i].isFinal) finalTranscript += chunk
            else interim += chunk
          }
          setInput((finalTranscript || interim).trim())
        }
        rec.onerror = () => {
          setListening(false)
          recogRef.current = null
          toast.err(t('chat.micDenied'))
        }
        rec.onend = () => {
          setListening(false)
          recogRef.current = null
          if (finalTranscript.trim()) dispatchMessage(finalTranscript.trim(), 'voice')
        }
        recogRef.current = rec
        setListening(true)
        rec.start()
        return
      } catch {
        setListening(false)
      }
    }

    // Fallback: MediaRecorder -> backend OpenAI STT (/chat/stt)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data) }
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop())
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
        if (blob.size === 0) return
        setTranscribing(true)
        try {
          const fd = new FormData()
          fd.append('file', blob, 'voice.webm')
          fd.append('language', lang)
          const res = await api.upload<{ text: string }>('/chat/stt', fd)
          if (res.text.trim()) dispatchMessage(res.text.trim(), 'voice')
        } catch (err) {
          toast.err(errMsg(err))
        } finally {
          setTranscribing(false)
        }
      }
      recorderRef.current = mr
      setListening(true)
      mr.start()
    } catch {
      toast.err(t('chat.micDenied'))
    }
  }, [dispatchMessage, lang, listening, stopSpeech, stopVoiceCapture, t, toast])

  const prompts = t('chat.prompts', { returnObjects: true }) as string[]
  const voices = status.data?.voices ?? ['nova', 'alloy', 'coral', 'echo', 'onyx', 'shimmer']
  const modelName = status.data?.model ?? 'gpt-6-luna'

  const conversationBox = (
    <div className="chat-box" style={compact ? { border: 0, borderRadius: 0, flex: 1 } : undefined}>
      <div className="chat-head">
        <div className="row" style={{ gap: 6 }}>
          <Sparkles size={15} color="var(--ai)" aria-hidden />
          <span className="mono small" style={{ fontWeight: 650 }}>{modelName}</span>
          {status.data && (
            <span className={`badge ${status.data.configured ? 'ok' : 'med'}`}>
              {status.data.configured ? 'OpenAI' : 'Config'}
            </span>
          )}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => { if (autoSpeak) stopSpeech(); setAutoSpeak((v) => !v) }}
            title={t('chat.autoSpeak')}
            aria-pressed={autoSpeak}
          >
            {autoSpeak ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span className="small">{t('chat.autoSpeak')}</span>
          </button>
          <select
            className="select"
            aria-label={t('chat.voiceLabel')}
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
            style={{ width: 92, minHeight: 28, padding: '2px 6px', fontSize: '0.78rem' }}
          >
            {voices.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {compact && (
            <Button size="sm" variant="ghost" icon onClick={() => { stopSpeech(); setActiveId(null); setLocalMsgs([]) }} title={t('chat.newChat')} aria-label={t('chat.newChat')}>
              <Plus size={15} />
            </Button>
          )}
        </div>
      </div>

      {status.data && !status.data.configured && (
        <div className="banner warn" style={{ margin: '10px 12px 0', fontSize: '0.8rem' }}>
          {t('chat.notConfiguredWarn')}
        </div>
      )}

      <div className="chat-messages" aria-live="polite">
        {localMsgs.length === 0 ? (
          <div className="state" style={{ margin: 'auto 0', padding: '18px 10px' }}>
            <Bot size={30} color="var(--accent)" aria-hidden />
            <h3>{t('chat.emptyTitle')}</h3>
            <p className="small">{t('chat.emptyDesc')}</p>
            {can.execute && (
              <div className="chat-prompts">
                {prompts.map((pr) => (
                  <button key={pr} type="button" className="chat-prompt-btn" onClick={() => dispatchMessage(pr, 'text')}>
                    {pr}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          localMsgs.map((m) => (
            <div key={m.id} className={`chat-msg ${m.role}`}>
              <div className="chat-bubble">
                {m.role === 'assistant' ? (
                  <div className="chat-md">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                  </div>
                ) : (
                  <span>{m.content}</span>
                )}
              </div>
              <div className="chat-meta">
                <span>{m.input_mode === 'voice' ? t('chat.voiceBadge') : t('chat.textBadge')}</span>
                {m.model && <span className="mono">{m.model}</span>}
                {m.latency_ms != null && <span>{(m.latency_ms / 1000).toFixed(1)} s</span>}
                {m.role === 'assistant' && m.id > 0 && (
                  <button
                    type="button"
                    className="btn sm ghost"
                    style={{ minHeight: 22, padding: '1px 6px', fontSize: '0.74rem' }}
                    onClick={() => void speakMessage(m)}
                    aria-label={speakingId === m.id ? t('chat.stopSpeak') : t('chat.speak')}
                  >
                    {ttsLoadingId === m.id ? (
                      <><Loader2 size={12} className="spin" /> {t('chat.synthesizing')}</>
                    ) : speakingId === m.id ? (
                      <><Square size={12} /> {t('chat.stopSpeak')}</>
                    ) : (
                      <><Volume2 size={12} /> {t('chat.speak')}</>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        {sendMut.isPending && (
          <div className="chat-msg assistant">
            <div className="chat-bubble row" style={{ gap: 8 }}>
              <Loader2 size={15} className="spin" aria-hidden />
              <span className="small muted">{t('chat.sending')}</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {can.execute && (
        <form className="chat-composer" onSubmit={onSubmit}>
          {(listening || transcribing) && (
            <div className="small" style={{ color: 'var(--crit-ink)', fontWeight: 600 }}>
              {listening ? t('chat.listening') : t('chat.transcribing')}
            </div>
          )}
          <div className="chat-composer-row">
            <Button
              type="button"
              icon
              className={`chat-mic${listening ? ' recording' : ''}`}
              onClick={() => void startVoiceCapture()}
              disabled={sendMut.isPending || transcribing}
              aria-label={listening ? t('chat.stopRecording') : t('chat.voiceInput')}
              title={listening ? t('chat.stopRecording') : t('chat.voiceInput')}
            >
              {listening ? <MicOff size={17} /> : <Mic size={17} />}
            </Button>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('chat.placeholder')}
              disabled={sendMut.isPending}
              aria-label={t('chat.placeholder')}
            />
            <Button type="submit" variant="primary" icon disabled={!input.trim() || sendMut.isPending} loading={sendMut.isPending} aria-label={t('chat.send')}>
              <Send size={16} />
            </Button>
          </div>
        </form>
      )}
    </div>
  )

  if (compact) return conversationBox

  return (
    <div className="chat-layout">
      <aside className="chat-sessions" aria-label={t('chat.sessions')}>
        <div className="panel-head">
          <h2 style={{ fontSize: '0.875rem' }}>{t('chat.sessions')}</h2>
          {can.execute && (
            <Button size="sm" variant="primary" onClick={() => { stopSpeech(); setActiveId(null); setLocalMsgs([]) }}>
              <Plus size={14} /> {t('chat.newChat')}
            </Button>
          )}
        </div>
        <ul className="chat-session-list">
          {(sessions.data ?? []).length === 0 ? (
            <li className="small muted" style={{ padding: 12 }}>{t('chat.noSessions')}</li>
          ) : (
            (sessions.data ?? []).map((s) => (
              <li
                key={s.id}
                className={`chat-session-item${activeId === s.id ? ' active' : ''}`}
                onClick={() => { stopSpeech(); setActiveId(s.id) }}
              >
                <span className="chat-session-title" title={s.title}>{s.title}</span>
                {can.execute && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon
                    aria-label={t('chat.deleteSession')}
                    onClick={(e) => { e.stopPropagation(); delSession.mutate(s.id) }}
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </li>
            ))
          )}
        </ul>
      </aside>
      {conversationBox}
    </div>
  )
}
