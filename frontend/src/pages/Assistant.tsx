import { useTranslation } from 'react-i18next'
import { PageHead } from '../ui/State'
import { ChatPanel } from '../chat/ChatPanel'

export default function Assistant() {
  const { t } = useTranslation()
  return (
    <div className="page">
      <PageHead title={t('chat.title')} desc={t('chat.subtitle')} />
      <ChatPanel />
    </div>
  )
}
