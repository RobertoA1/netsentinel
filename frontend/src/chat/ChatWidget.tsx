import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bot, Maximize2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/Button'
import { ChatPanel } from './ChatPanel'

/** Widget flotante del Chatbot IA (voz y escritura) accesible desde cualquier módulo. */
export function ChatWidget() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const loc = useLocation()
  const [open, setOpen] = useState(false)

  if (!can('assistant:view') || loc.pathname === '/assistant') return null

  return (
    <>
      {!open && (
        <button
          type="button"
          className="chat-fab"
          onClick={() => setOpen(true)}
          aria-label={t('chat.fabLabel')}
        >
          <Bot size={18} aria-hidden />
          <span>{t('modules.assistant')}</span>
        </button>
      )}
      {open && (
        <section className="chat-drawer-panel" aria-label={t('chat.drawerTitle')}>
          <div className="panel-head" style={{ padding: '10px 14px' }}>
            <div className="row" style={{ gap: 8 }}>
              <Bot size={18} color="var(--accent)" aria-hidden />
              <h2 style={{ fontSize: '0.9375rem' }}>{t('chat.drawerTitle')}</h2>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <Link
                to="/assistant"
                className="btn sm ghost icon"
                onClick={() => setOpen(false)}
                title={t('chat.openFull')}
                aria-label={t('chat.openFull')}
              >
                <Maximize2 size={15} />
              </Link>
              <Button size="sm" variant="ghost" icon onClick={() => setOpen(false)} aria-label={t('common.close')}>
                <X size={16} />
              </Button>
            </div>
          </div>
          <ChatPanel compact />
        </section>
      )}
    </>
  )
}
