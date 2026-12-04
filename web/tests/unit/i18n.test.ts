import { describe, expect, it } from 'vitest'
import en from '../../src/i18n/en.json'
import fa from '../../src/i18n/fa.json'

function flatten(value: unknown, prefix = '', output: string[] = []) {
  if (Array.isArray(value)) {
    output.push(prefix)
    return output
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, output)
    }
    return output
  }
  output.push(prefix)
  return output
}

describe('i18n catalogs', () => {
  it('have exactly the same key sets', () => {
    const enKeys = flatten(en).sort()
    const faKeys = flatten(fa).sort()
    expect(faKeys).toEqual(enKeys)
  })

  it('has no empty strings', () => {
    const empty = flatten(en).filter((key) => {
      const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en)
      return value === ''
    })
    expect(empty).toEqual([])
  })

  it('keeps the four chat suggestions in both languages', () => {
    expect(en.chat.chips).toHaveLength(4)
    expect(fa.chat.chips).toHaveLength(4)
  })
})
