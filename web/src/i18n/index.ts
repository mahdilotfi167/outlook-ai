import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import fa from './fa.json'
import { qpsRtl } from './qps-rtl'

function initialLanguage(): 'en' | 'fa' {
  try {
    const stored = localStorage.getItem('ui.lang')
    if (stored === 'en' || stored === 'fa') return stored
  } catch {
    /* ignore */
  }
  return navigator.language?.toLowerCase().startsWith('fa') ? 'fa' : 'en'
}

let qps = false
try {
  qps = localStorage.getItem('ui.qps') === 'rtl'
} catch {
  /* ignore */
}

void i18n
  .use(initReactI18next)
  .use(qpsRtl)
  .init({
    resources: {
      en: { translation: en },
      fa: { translation: fa },
    },
    lng: initialLanguage(),
    fallbackLng: 'en',
    supportedLngs: ['en', 'fa'],
    interpolation: { escapeValue: false },
    returnNull: false,
    postProcess: qps ? ['qps'] : [],
  })

export default i18n
export type { TranslationKey } from './keys'
