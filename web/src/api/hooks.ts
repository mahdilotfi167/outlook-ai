import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type {
  CodexStart,
  Conversation,
  ConversationDetail,
  Health,
  Mailbox,
  MailboxTestResult,
  MailboxUpdate,
  ModelInfo,
  Provider,
  ProviderCreate,
  ProviderTestResult,
  ProviderUpdate,
  Settings,
  ToolInfo,
} from './types'

export const queryKeys = {
  auth: ['auth', 'me'] as const,
  health: ['health'] as const,
  mailbox: ['mailbox'] as const,
  providers: ['providers'] as const,
  models: (id: string) => ['providers', id, 'models'] as const,
  settings: ['settings'] as const,
  tools: ['tools'] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversations', id] as const,
}

const POLL = { refetchInterval: 60_000, refetchIntervalInBackground: false, staleTime: 30_000 }

export function useAuthMe() {
  return useQuery({
    queryKey: queryKeys.auth,
    queryFn: () => unwrap(api.GET('/api/auth/me')),
    staleTime: 10_000,
    retry: 1,
  })
}

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: () => unwrap(api.GET('/api/health')),
    staleTime: 5 * 60_000,
    retry: 1,
  })
}

export function useMailbox() {
  return useQuery({ queryKey: queryKeys.mailbox, queryFn: () => unwrap(api.GET('/api/mailbox')), ...POLL })
}

export function useProviders() {
  return useQuery({ queryKey: queryKeys.providers, queryFn: () => unwrap(api.GET('/api/providers')), ...POLL })
}

export function useProvider(id: string | undefined) {
  const providers = useProviders()
  return { ...providers, data: providers.data?.find((provider) => provider.id === id) }
}

export function useModels(providerId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.models(providerId ?? 'none'),
    queryFn: () => unwrap(api.GET('/api/providers/{id}/models', { params: { path: { id: providerId! } } })),
    enabled: Boolean(providerId) && enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  })
}

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: () => unwrap(api.GET('/api/settings')), staleTime: 30_000 })
}

export function useTools() {
  return useQuery({ queryKey: queryKeys.tools, queryFn: () => unwrap(api.GET('/api/tools')), staleTime: 30_000 })
}

export function useConversations() {
  return useQuery({
    queryKey: queryKeys.conversations,
    queryFn: () => unwrap(api.GET('/api/conversations')),
    staleTime: 15_000,
  })
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.conversation(id ?? 'none'),
    queryFn: () => unwrap(api.GET('/api/conversations/{id}', { params: { path: { id: id! } } })),
    enabled: Boolean(id),
    staleTime: 15_000,
  })
}

export function useSetup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (password: string) =>
      unwrap<undefined>(api.POST('/api/auth/setup', { body: { password } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.auth }),
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (password: string) =>
      unwrap<undefined>(api.POST('/api/auth/login', { body: { password } })),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap<undefined>(api.POST('/api/auth/logout')),
    onSuccess: () => queryClient.removeQueries(),
  })
}

export function useSaveMailbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: MailboxUpdate) => unwrap(api.PUT('/api/mailbox', { body })),
    onSuccess: (data: Mailbox) => queryClient.setQueryData(queryKeys.mailbox, data),
  })
}

export function useTestMailbox() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const result = await unwrap(api.POST('/api/mailbox/test'))
      return {
        ...result,
        code: result.code as MailboxTestResult['code'],
        detail: result.detail ?? null,
      }
    },
    onSuccess: (data: MailboxTestResult) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.mailbox })
      return data
    },
  })
}

export function useCreateProvider() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ProviderCreate) => unwrap(api.POST('/api/providers', { body })),
    onSuccess: (data: Provider) => {
      queryClient.setQueryData<Provider[]>(queryKeys.providers, (old) => [...(old ?? []), data])
      void queryClient.invalidateQueries({ queryKey: queryKeys.providers })
    },
  })
}

export function useUpdateProvider() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ProviderUpdate }) =>
      unwrap(api.PATCH('/api/providers/{id}', { params: { path: { id } }, body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.providers }),
  })
}

export function useDeleteProvider() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap<undefined>(api.DELETE('/api/providers/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.providers })
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings })
    },
  })
}

export function useTestProvider() {
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST('/api/providers/{id}/test', { params: { path: { id } } })),
  })
}

export function useStartCodex() {
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/providers/codex/oauth/start')),
  })
}

export function useCompleteCodex() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { state: string; callback_url: string }) =>
      unwrap(api.POST('/api/providers/codex/oauth/complete', { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.providers })
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings })
    },
  })
}

export function useSaveSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Settings) => unwrap(api.PUT('/api/settings', { body })),
    onSuccess: (data: Settings) => queryClient.setQueryData(queryKeys.settings, data),
  })
}

export function useToggleTool() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, enabled }: { name: string; enabled: boolean }) =>
      unwrap(api.PUT('/api/tools/{name}', { params: { path: { name } }, body: { enabled } })),
    onSuccess: (data: ToolInfo) =>
      queryClient.setQueryData<ToolInfo[]>(queryKeys.tools, (old) =>
        old?.map((tool) => (tool.name === data.name ? data : tool)),
      ),
  })
}

export function useCreateConversation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { provider_id?: string | null; model?: string | null }) =>
      unwrap(api.POST('/api/conversations', { body })),
    onSuccess: (data: Conversation) => {
      queryClient.setQueryData<Conversation[]>(queryKeys.conversations, (old) => [data, ...(old ?? [])])
    },
  })
}

export function useUpdateConversation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string
      body: { title?: string; provider_id?: string | null; model?: string | null }
    }) => unwrap(api.PATCH('/api/conversations/{id}', { params: { path: { id } }, body })),
    onSuccess: (data: Conversation) => {
      queryClient.setQueryData<Conversation[]>(queryKeys.conversations, (old) =>
        old?.map((conversation) => (conversation.id === data.id ? data : conversation)),
      )
      queryClient.setQueryData<ConversationDetail>(queryKeys.conversation(data.id), (old) =>
        old ? { ...old, ...data } : old,
      )
    },
  })
}

export function useDeleteConversation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      unwrap<undefined>(api.DELETE('/api/conversations/{id}', { params: { path: { id } } })),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<Conversation[]>(queryKeys.conversations, (old) =>
        old?.filter((conversation) => conversation.id !== id),
      )
      queryClient.removeQueries({ queryKey: queryKeys.conversation(id) })
    },
  })
}

export type { ConversationDetail, Health, MailboxTestResult, ModelInfo, ProviderTestResult, CodexStart }
