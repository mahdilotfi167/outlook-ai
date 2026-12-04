import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const css = readFileSync(resolve(root, 'src/styles/tokens.css'), 'utf8')

function block(selector: string) {
  const index = css.indexOf(selector)
  if (index === -1) throw new Error(`Missing ${selector} in tokens.css`)
  const start = css.indexOf('{', index)
  const end = css.indexOf('}', start)
  return css.slice(start + 1, end)
}

function readTokens(source: string) {
  const map: Record<string, string> = {}
  for (const match of source.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)) {
    map[match[1]!] = match[2]!
  }
  return map
}

const light = readTokens(block(':root'))
const dark = readTokens(block("[data-theme='dark']"))

function rgb(hex: string) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
}

function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function ratio(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1! + 0.05) / (l2! + 0.05)
}

interface Pair {
  fg: string
  bg: string
  min: number
  label: string
}

const pairs: Pair[] = [
  { fg: 'ink', bg: 'ground', min: 4.5, label: 'primary text on ground' },
  { fg: 'ink', bg: 'surface', min: 4.5, label: 'primary text on surface' },
  { fg: 'ink', bg: 'surface-2', min: 4.5, label: 'primary text on surface-2' },
  { fg: 'ink-2', bg: 'ground', min: 4.5, label: 'secondary text on ground' },
  { fg: 'ink-2', bg: 'surface', min: 4.5, label: 'secondary text on surface' },
  { fg: 'ink-2', bg: 'surface-2', min: 4.5, label: 'secondary text on surface-2' },
  { fg: 'ink-3', bg: 'surface', min: 4.5, label: 'tertiary text on surface' },
  { fg: 'ink-3', bg: 'ground', min: 4.5, label: 'tertiary text on ground' },
  { fg: 'accent-text', bg: 'surface', min: 4.5, label: 'link text on surface' },
  { fg: 'accent-text', bg: 'ground', min: 4.5, label: 'link text on ground' },
  { fg: 'accent-contrast', bg: 'accent', min: 4.5, label: 'button label on accent' },
  { fg: 'accent-soft-ink', bg: 'accent-soft', min: 4.5, label: 'selected text on accent-soft' },
  { fg: 'danger', bg: 'danger-soft', min: 4.5, label: 'danger on danger-soft' },
  { fg: 'danger', bg: 'surface', min: 4.5, label: 'danger on surface' },
  { fg: 'warn', bg: 'warn-soft', min: 4.5, label: 'warn on warn-soft' },
  { fg: 'warn', bg: 'surface', min: 4.5, label: 'warn on surface' },
  { fg: 'ok', bg: 'ok-soft', min: 4.5, label: 'ok on ok-soft' },
  { fg: 'ok', bg: 'surface', min: 4.5, label: 'ok on surface' },
  { fg: 'rail-ink', bg: 'rail', min: 4.5, label: 'rail text on rail' },
  { fg: 'rail-ink', bg: 'rail-active', min: 4.5, label: 'rail text on rail-active' },
  { fg: 'rail-muted', bg: 'rail', min: 4.5, label: 'rail muted on rail' },
  { fg: 'rail-muted', bg: 'rail-active', min: 4.5, label: 'rail muted on rail-active' },
  { fg: 'rail-edge', bg: 'rail-active', min: 3, label: 'rail indicator' },
  { fg: 'border-strong', bg: 'surface', min: 3, label: 'control boundary on surface' },
  { fg: 'border-strong', bg: 'ground', min: 3, label: 'control boundary on ground' },
]

function checkPalette(name: string, tokens: Record<string, string>, overrides: Record<string, string> = {}) {
  const palette = { ...tokens, ...overrides }
  const failures: string[] = []
  for (const pair of pairs) {
    const fg = palette[pair.fg]
    const bg = palette[pair.bg]
    if (!fg || !bg) {
      failures.push(`${name}: missing token for ${pair.label} (${pair.fg} / ${pair.bg})`)
      continue
    }
    if (pair.fg.startsWith('rail-') && name === 'brand' && !overrides[pair.fg]) continue
    const value = ratio(fg, bg)
    if (value + 0.005 < pair.min) {
      failures.push(`${name}: ${pair.label} is ${value.toFixed(2)}:1, needs ${pair.min}:1 (${fg} on ${bg})`)
    }
  }
  return failures
}

const failures = [
  ...checkPalette('light', light),
  ...checkPalette('dark', dark),
  // A representative brand override must also clear the same thresholds.
  ...checkPalette('brand', light, {
    accent: '#0b57d0',
    'accent-text': '#0b57d0',
    'accent-contrast': '#ffffff',
  }),
]

if (failures.length) {
  console.error('Contrast check failed:')
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}

console.log(`Contrast OK: ${pairs.length} pairs × light, dark and a brand override.`)
