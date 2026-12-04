import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { useLogin } from '../../api/hooks'
import { ApiError } from '../../api/client'
import { useDocumentTitle } from '../../lib/hooks'
import { AuthLayout } from './AuthLayout'
import { Button } from '../../components/ui/button'
import { PasswordInput } from '../../components/ui/field'
import { Banner } from '../../components/ui/banner'

const schema = z.object({ password: z.string().min(1) })
type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('auth.signInTitle'))
  const login = useLogin()
  const location = useLocation()
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const signedOut = new URLSearchParams(location.search).get('reason') === 'signed_out'

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: '' } })

  useEffect(() => {
    passwordRef.current?.focus()
  }, [])

  const onSubmit = handleSubmit(async ({ password }) => {
    setErrorCode(null)
    try {
      await login.mutateAsync(password)
    } catch (error) {
      if (error instanceof ApiError) setErrorCode(error.code)
      else setErrorCode('unknown')
      requestAnimationFrame(() => passwordRef.current?.focus())
    }
  })

  const { ref: registerRef, ...passwordProps } = register('password')

  return (
    <AuthLayout width={400}>
      <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 sm:p-6">
        <h1 className="t-h1 text-ink">{t('auth.signInTitle')}</h1>
        <p className="mt-1 text-[0.875rem] leading-5 text-ink-2">{t('auth.signInPurpose')}</p>

        {signedOut ? (
          <Banner tone="info" className="mt-4">
            {t('auth.signedOut')}
          </Banner>
        ) : null}

        {errorCode ? (
          <Banner tone="error" className="mt-4">
            {errorCode === 'rate_limited' || errorCode === 'too_many_attempts'
              ? t('auth.tooMany')
              : errorCode === 'invalid_password'
                ? t('auth.wrongPassword')
                : t('common.errorGeneric')}
          </Banner>
        ) : null}

        <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
          <PasswordInput
            label={t('auth.password')}
            placeholder={t('auth.passwordPlaceholder')}
            autoComplete="current-password"
            error={errors.password ? t('common.required') : undefined}
            {...passwordProps}
            ref={(element) => {
              registerRef(element)
              passwordRef.current = element
            }}
          />
          <Button type="submit" variant="primary" className="w-full" loading={login.isPending}>
            <LogIn aria-hidden className="h-4 w-4" />
            {t('auth.signIn')}
          </Button>
        </form>
      </div>
    </AuthLayout>
  )
}
