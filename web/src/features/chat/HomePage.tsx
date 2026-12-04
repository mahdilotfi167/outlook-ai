import { useTranslation } from 'react-i18next'
import { useDocumentTitle } from '../../lib/hooks'
import { ChatScreen } from './ChatScreen'

export function HomePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('nav.newChat'))
  return <ChatScreen />
}
