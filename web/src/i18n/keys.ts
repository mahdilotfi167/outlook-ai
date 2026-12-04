import type en from './en.json'

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? Prefix extends ''
      ? K
      : `${Prefix}.${K}`
    : T[K] extends readonly string[]
      ? Prefix extends ''
        ? K
        : `${Prefix}.${K}`
      : Leaves<T[K], Prefix extends '' ? K : `${Prefix}.${K}`>
}[keyof T & string]

export type TranslationKey = Leaves<typeof en>
