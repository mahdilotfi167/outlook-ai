import { Link, useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useConversation } from '../../api/hooks'
import { useDocumentTitle } from '../../lib/hooks'
import { Skeleton } from '../../components/ui/feedback'
import { Banner } from '../../components/ui/banner'
import { Button } from '../../components/ui/button'
import { ChatScreen } from './ChatScreen'

export function ConversationPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const conversation = useConversation(id)
  const location = useLocation()
  const pendingMessage = (location.state as { pendingMessage?: string } | null)?.pendingMessage
  useDocumentTitle(conversation.data?.title ?? t('nav.newChat'))

  if (conversation.isPending) {
    return (
      <div className="mx-auto w-full max-w-[46rem] space-y-5 px-4 py-8">
        <Skeleton className="h-6 w-48" />
        <div className="space-y-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-24 w-full" />
        </div>
        <p className="sr-only">{t('chat.historyLoading')}</p>
      </div>
    )
  }

  if (conversation.isError || !conversation.data) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-10">
        <Banner tone="error">{t('chat.historyFailed')}</Banner>
        <Button asChild variant="secondary" className="mt-3">
          <Link to="/">{t('errors.goToChat')}</Link>
        </Button>
      </div>
    )
  }

  return (
    <ChatScreen
      key={conversation.data.id}
      conversation={conversation.data}
      initialPending={pendingMessage}
    />
  )
}
