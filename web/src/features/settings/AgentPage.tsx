import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { useModels, useProviders, useSaveSettings, useSettings } from '../../api/hooks'
import type { ApprovalMode } from '../../api/types'
import { SettingsPage, SettingsSection, StickySaveBar } from '../../components/layout/SettingsLayout'
import { useDocumentTitle } from '../../lib/hooks'
import { Field, Textarea } from '../../components/ui/field'
import { Select } from '../../components/ui/select'
import { Combobox } from '../../components/ui/combobox'
import { RadioCard, RadioCardGroup } from '../../components/ui/radio-card'
import { Banner } from '../../components/ui/banner'
import { Button } from '../../components/ui/button'
import { Skeleton } from '../../components/ui/feedback'
import { toast } from 'sonner'

interface AgentValues {
  default_provider_id: string
  default_model: string
  approval_mode: ApprovalMode
  user_instructions: string
  timezone: string
}

export function AgentPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('agent.title'))
  const settings = useSettings()
  const providers = useProviders()
  const save = useSaveSettings()
  const [values, setValues] = useState<AgentValues | null>(null)

  const initial = useMemo<AgentValues | null>(() => {
    if (!settings.data) return null
    return {
      default_provider_id: settings.data.default_provider_id ?? '',
      default_model: settings.data.default_model ?? '',
      approval_mode: settings.data.approval_mode,
      user_instructions: settings.data.user_instructions,
      timezone: settings.data.timezone,
    }
  }, [settings.data])

  useEffect(() => {
    if (initial) setValues(initial)
  }, [initial])

  const provider = providers.data?.find((item) => item.id === values?.default_provider_id)
  const models = useModels(values?.default_provider_id || undefined)
  const modelOptions = (models.data ?? []).map((model) => ({
    value: model.id,
    label: model.label,
    description: model.context_window ? String(model.context_window) : undefined,
  }))

  const timezones = useMemo(() => {
    const zones = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone')
    return (zones ?? ['Asia/Tehran', 'UTC']).map((zone) => ({ value: zone, label: zone }))
  }, [])

  const dirty = Boolean(values && initial && JSON.stringify(values) !== JSON.stringify(initial))

  const update = <K extends keyof AgentValues>(key: K, value: AgentValues[K]) => {
    setValues((current) => (current ? { ...current, [key]: value } : current))
  }

  if (!values) {
    return (
      <SettingsPage title={t('agent.title')} purpose={t('agent.purpose')}>
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage title={t('agent.title')} purpose={t('agent.purpose')}>
      <SettingsSection title={t('agent.defaultModel')}>
        {!providers.data?.length ? (
          <Banner
            tone="warn"
            action={
              <Button asChild size="sm" variant="secondary">
                <Link to="/settings/providers/new">{t('chat.addProvider')}</Link>
              </Button>
            }
          >
            {t('agent.noProvider')}
          </Banner>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('agent.provider')}>
            {({ id }) => (
              <Select
                id={id}
                ariaLabel={t('agent.provider')}
                value={values.default_provider_id}
                onChange={(next) => {
                  const nextProvider = providers.data?.find((item) => item.id === next)
                  update('default_provider_id', next)
                  update('default_model', nextProvider?.default_model ?? '')
                }}
                options={(providers.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                  description: item.default_model ?? undefined,
                }))}
                placeholder={t('agent.chooseProvider')}
              />
            )}
          </Field>
          <Field label={t('agent.model')} help={provider ? undefined : t('agent.noModels')}>
            {({ id }) => (
              <Combobox
                id={id}
                ariaLabel={t('agent.model')}
                value={values.default_model}
                onChange={(value) => update('default_model', value)}
                options={modelOptions}
                placeholder={t('chat.chooseModel')}
                searchPlaceholder={t('providers.searchModels')}
                emptyLabel={t('chat.noModels')}
                allowFreeText
                loading={models.isLoading}
              />
            )}
          </Field>
        </div>
      </SettingsSection>

      <SettingsSection title={t('agent.askBefore')}>
        <RadioCardGroup
          value={values.approval_mode}
          onChange={(value) => update('approval_mode', value as ApprovalMode)}
          ariaLabel={t('agent.askBefore')}
        >
          <RadioCard
            value="destructive_only"
            title={t('agent.approval.destructive_only')}
            description={t('agent.approval.destructive_onlyBody')}
          />
          <RadioCard
            value="all_writes"
            title={t('agent.approval.all_writes')}
            description={t('agent.approval.all_writesBody')}
          />
          <RadioCard
            value="off"
            title={t('agent.approval.off')}
            description={t('agent.approval.offBody')}
          />
        </RadioCardGroup>
        {values.approval_mode === 'off' ? (
          <Banner tone="warn" title={t('agent.approvalWarning')} />
        ) : null}
      </SettingsSection>

      <SettingsSection title={t('agent.instructions')}>
        <Textarea
          label={t('agent.instructionsLabel')}
          placeholder={t('agent.instructionsPlaceholder')}
          help={t('agent.instructionsHelp')}
          maxLength={2000}
          rows={5}
          value={values.user_instructions}
          onChange={(event) => update('user_instructions', event.currentTarget.value)}
        />
        <p className="text-[0.75rem] text-ink-3">
          {t('common.charCount', { count: values.user_instructions.length, max: 2000 })}
        </p>
      </SettingsSection>

      <SettingsSection title={t('agent.timezone')} description={t('agent.timezoneHelp')}>
        <Combobox
          ariaLabel={t('agent.timezone')}
          value={values.timezone}
          onChange={(value) => update('timezone', value)}
          options={timezones}
          placeholder={t('agent.timezone')}
          searchPlaceholder={t('common.search')}
          emptyLabel={t('common.unknown')}
        />
      </SettingsSection>

      <StickySaveBar
        dirty={dirty}
        saving={save.isPending}
        saveLabel={t('common.save')}
        discardLabel={t('common.discard')}
        onDiscard={() => initial && setValues(initial)}
        onSave={async () => {
          if (!settings.data) return
          await save.mutateAsync({
            default_provider_id: values.default_provider_id || null,
            default_model: values.default_model || null,
            approval_mode: values.approval_mode,
            user_instructions: values.user_instructions,
            timezone: values.timezone,
          })
          toast.success(t('agent.saved'))
        }}
      />
      {values.approval_mode === 'off' ? (
        <p className="flex items-start gap-1.5 text-[0.75rem] leading-4 text-ink-3">
          <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('agent.approvalWarning')}
        </p>
      ) : null}
    </SettingsPage>
  )
}
