import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../lib/theme'
import { useLang } from '../i18n'

/** Controles rápidos de idioma (ES / EN) y tema (Claro / Oscuro). */
export function ThemeLangControls({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const { resolved, toggle } = useTheme()
  const { lang, setLang } = useLang()
  const isDark = resolved === 'dark'

  return (
    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <div className="lang-seg" role="group" aria-label={t('lang.label')}>
        <button
          type="button"
          aria-pressed={lang === 'es'}
          aria-label={t('lang.switchAria', { target: 'Español' })}
          onClick={() => setLang('es', true)}
        >
          ES
        </button>
        <button
          type="button"
          aria-pressed={lang === 'en'}
          aria-label={t('lang.switchAria', { target: 'English' })}
          onClick={() => setLang('en', true)}
        >
          EN
        </button>
      </div>
      <button
        type="button"
        className="topbar-pill"
        onClick={toggle}
        aria-label={isDark ? t('theme.switchToLight') : t('theme.switchToDark')}
        title={isDark ? t('theme.switchToLight') : t('theme.switchToDark')}
      >
        {isDark ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
        {!compact && <span>{isDark ? t('theme.light') : t('theme.dark')}</span>}
      </button>
    </div>
  )
}
