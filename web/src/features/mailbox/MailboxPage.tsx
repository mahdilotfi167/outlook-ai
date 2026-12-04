import { useTranslation } from 'react-i18next'
import { SettingsPage, SettingsSection } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { MailboxForm } from './MailboxForm'
import { useMailbox } from '../../api/hooks'
import { StatusDot } from '../../components/ui/feedback'

export function MailboxPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('mailbox.title'))
  const mailbox = useMailbox()

  const status = mailbox.data?.status ?? 'unknown'
  const label =
    status === 'connected' ? t('status.connected') : status === 'error' ? t('status.problem') : t('status.notTested')

  return (
    <SettingsPage title={t('mailbox.title')} purpose={t('mailbox.purpose')}>
      <SettingsSection
        title={t('mailbox.configured')}
        description={
          <span className="inline-flex items-center gap-1.5">
            <StatusDot tone={status === 'connected' ? 'ok' : status === 'error' ? 'danger' : 'neutral'} />
            {label}
          </span>
        }
      >
        <MailboxForm />
      </SettingsSection>
    </SettingsPage>
  )
}
