import i18n from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import { es } from './es'
import { en } from './en'
import { api, tokens } from '../api/client'

export type Lang = 'es' | 'en'
const LANG_KEY = 'ns-lang'

function detectInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'es' || saved === 'en') return saved
  } catch { /* ignore */ }
  const nav = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'es'
  return nav.startsWith('en') ? 'en' : 'es'
}

const initial = detectInitialLang()

void i18n.use(initReactI18next).init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: initial,
  fallbackLng: 'es',
  interpolation: { escapeValue: false },
})

if (typeof document !== 'undefined') {
  document.documentElement.lang = initial === 'en' ? 'en-US' : 'es-PE'
}

export function applyLanguage(lang: Lang, persistServer = false) {
  const clean: Lang = lang === 'en' ? 'en' : 'es'
  void i18n.changeLanguage(clean)
  try { localStorage.setItem(LANG_KEY, clean) } catch { /* ignore */ }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = clean === 'en' ? 'en-US' : 'es-PE'
  }
  if (persistServer && tokens.access) {
    void api.put('/auth/me/profile', { language: clean }).catch(() => {})
  }
}

export function currentLang(): Lang {
  return i18n.language?.startsWith('en') ? 'en' : 'es'
}

export function useLang() {
  const { i18n: inst } = useTranslation()
  const lang: Lang = inst.language?.startsWith('en') ? 'en' : 'es'
  return {
    lang,
    setLang: (l: Lang, persistServer = true) => applyLanguage(l, persistServer),
    toggleLang: (persistServer = true) => applyLanguage(lang === 'es' ? 'en' : 'es', persistServer),
  }
}

export default i18n
