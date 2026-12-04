import { forwardRef, useId, useState } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useTranslation } from 'react-i18next'

interface BaseProps {
  label: string
  help?: string
  error?: string
  required?: boolean
  optionalLabel?: string
  className?: string
  id?: string
  children: (props: { id: string; describedBy: string | undefined; invalid: boolean }) => React.ReactNode
}

export function Field({ label, help, error, required, optionalLabel, className, id, children }: BaseProps) {
  const generated = useId()
  const fieldId = id ?? generated
  const helpId = `${fieldId}-help`
  const errorId = `${fieldId}-error`
  const describedBy = error ? errorId : help ? helpId : undefined

  return (
    <div className={cn('field', className)}>
      <label htmlFor={fieldId} className="field-label">
        {label}
        {required ? (
          <span aria-hidden className="text-danger">
            {' '}
            *
          </span>
        ) : optionalLabel ? (
          <span className="ms-1.5 font-normal text-ink-3">({optionalLabel})</span>
        ) : null}
      </label>
      {children({ id: fieldId, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={errorId} className="field-error" role="alert">
          <AlertCircle aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : help ? (
        <p id={helpId} className="field-help">
          {help}
        </p>
      ) : null}
    </div>
  )
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  help?: string
  error?: string
  optionalLabel?: string
  containerClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, help, error, optionalLabel, containerClassName, className, required, ...props },
  ref,
) {
  return (
    <Field
      label={label}
      help={help}
      error={error}
      required={required}
      optionalLabel={optionalLabel}
      className={containerClassName}
    >
      {({ id, describedBy, invalid }) => (
        <input
          ref={ref}
          id={id}
          className={cn('input', className)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          required={required}
          {...props}
        />
      )}
    </Field>
  )
})

type PasswordInputProps = Omit<InputProps, 'type'>

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { label, help, error, optionalLabel, containerClassName, className, required, ...props },
  ref,
) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <Field
      label={label}
      help={help}
      error={error}
      required={required}
      optionalLabel={optionalLabel}
      className={containerClassName}
    >
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            className={cn('input pe-10', className)}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            required={required}
            {...props}
          />
          <button
            type="button"
            className="absolute end-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
            onClick={() => setVisible((value) => !value)}
            aria-pressed={visible}
            aria-label={visible ? t('common.hide') : t('common.reveal')}
          >
            {visible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
          </button>
        </div>
      )}
    </Field>
  )
})

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  help?: string
  error?: string
  optionalLabel?: string
  containerClassName?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, help, error, optionalLabel, containerClassName, className, required, ...props },
  ref,
) {
  return (
    <Field
      label={label}
      help={help}
      error={error}
      required={required}
      optionalLabel={optionalLabel}
      className={containerClassName}
    >
      {({ id, describedBy, invalid }) => (
        <textarea
          ref={ref}
          id={id}
          className={cn('input min-h-[88px] resize-y py-2', className)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          required={required}
          {...props}
        />
      )}
    </Field>
  )
})
