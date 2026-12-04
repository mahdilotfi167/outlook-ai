import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const src = join(root, 'src')

const allowlist = new Set<string>([
  // The switch uses logical inset-inline-start; nothing needs a physical rule.
])

const patterns: Array<{ name: string; regex: RegExp }> = [
  { name: 'physical margin', regex: /\b(?:ml|mr)-[a-z0-9[]/ },
  { name: 'physical padding', regex: /\b(?:pl|pr)-[a-z0-9[]/ },
  { name: 'physical text align', regex: /\btext-(?:left|right)\b/ },
  { name: 'physical border side', regex: /\bborder-(?:l|r)(?:-|\b)/ },
  { name: 'physical radius side', regex: /\brounded-(?:l|r)(?:-|\b)/ },
  { name: 'physical inset', regex: /\b(?:left|right)-(?:0|\[|[a-z0-9])/ },
  { name: 'physical css property', regex: /(?:^|[\s;{])(?:margin|padding)-(?:left|right)\s*:/ },
  { name: 'physical css inset', regex: /(?:^|[\s;{])(?:left|right)\s*:\s*(?!auto)/ },
]

function walk(dir: string, files: string[] = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, files)
    else if (/\.(tsx?|css)$/.test(entry)) files.push(path)
  }
  return files
}

const failures: string[] = []
for (const file of walk(src)) {
  const rel = relative(root, file)
  if (allowlist.has(rel)) continue
  const content = readFileSync(file, 'utf8')
  const lines = content.split('\n')
  lines.forEach((line, index) => {
    if (line.trim().startsWith('*') || line.trim().startsWith('//') || line.trim().startsWith('/*')) return
    for (const pattern of patterns) {
      if (pattern.regex.test(line)) {
        failures.push(`${rel}:${index + 1} ${pattern.name}: ${line.trim().slice(0, 120)}`)
      }
    }
  })
}

if (failures.length) {
  console.error('Logical CSS check failed (use logical utilities instead):')
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}

console.log('Logical CSS OK: no physical margin, padding, border, radius or inset utilities in src/.')
