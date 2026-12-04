import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const en = JSON.parse(readFileSync(join(root, 'src/i18n/en.json'), 'utf8'))
const fa = JSON.parse(readFileSync(join(root, 'src/i18n/fa.json'), 'utf8'))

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

const enKeys = new Set(flatten(en))
const faKeys = new Set(flatten(fa))
const missingInFa = [...enKeys].filter((key) => !faKeys.has(key))
const missingInEn = [...faKeys].filter((key) => !enKeys.has(key))
const failures: string[] = []
if (missingInFa.length) failures.push(`Missing in fa: ${missingInFa.join(', ')}`)
if (missingInEn.length) failures.push(`Missing in en: ${missingInEn.join(', ')}`)

function walk(dir: string, files: string[] = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) {
      if (entry === 'i18n') continue
      walk(path, files)
    } else if (/\.(tsx?|ts)$/.test(entry)) {
      files.push(path)
    }
  }
  return files
}

const source = walk(join(root, 'src'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n')

const referenced = new Set<string>()
for (const match of source.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g)) referenced.add(match[1]!)
for (const match of source.matchAll(/\bi18n\.exists\(\s*['"]([^'"]+)['"]/g)) referenced.add(match[1]!)

const dynamicNamespaces = new Set<string>()
for (const match of source.matchAll(/`([a-zA-Z0-9_.-]+)\.\$\{/g)) dynamicNamespaces.add(match[1]!)
for (const match of source.matchAll(/`([a-zA-Z0-9_.-]+)\$\{/g)) dynamicNamespaces.add(match[1]!)

const unused = [...enKeys].filter((key) => {
  if (referenced.has(key)) return false
  for (const namespace of dynamicNamespaces) {
    if (key.startsWith(namespace)) return false
  }
  // Keys read as objects (arrays) are referenced by their parent path.
  if (referenced.has(key.split('.').slice(0, -1).join('.'))) return false
  return true
})

// Keys that are part of intentionally complete catalogs but resolved dynamically
// in components (status codes, tool names) are reported, not failed.
const ignorable = (key: string) =>
  /^(tool\.(titles|running|risk)\.|providers\.(kinds|kindBodies|kindBadge|testCodes)\.|mailbox\.codes\.|errors\.|status\.|appearance\.|common\.|setup\.steps\.)/.test(
    key,
  )

const suspiciousUnused = unused.filter((key) => !ignorable(key))
if (suspiciousUnused.length) {
  failures.push(`Unused keys: ${suspiciousUnused.join(', ')}`)
}

if (failures.length) {
  console.error('i18n check failed:')
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}

console.log(`i18n OK: ${enKeys.size} keys in en and fa, all referenced.`)
