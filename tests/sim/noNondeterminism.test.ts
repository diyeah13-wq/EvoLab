import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..')
const simRoot = join(repoRoot, 'src', 'sim')

/** Files (repo-relative, forward slashes) exempt from the scan. */
const ALLOWLIST = new Set<string>(['src/sim/hallOfFame/storage.ts'])

const MIN_FILES_SCANNED = 10

const FORBIDDEN_TOKENS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Math.random', pattern: /\bMath\s*\.\s*random\b/ },
  { name: 'Date.now', pattern: /\bDate\s*\.\s*now\b/ },
  { name: 'performance.now', pattern: /\bperformance\s*\.\s*now\b/ },
  { name: 'new Date(', pattern: /\bnew\s+Date\s*\(/ },
  { name: 'window.', pattern: /\bwindow\s*\./ },
  { name: 'document.', pattern: /\bdocument\s*\./ },
  { name: 'requestAnimationFrame', pattern: /\brequestAnimationFrame\b/ },
  { name: 'localStorage', pattern: /\blocalStorage\b/ },
]

const IMPORT_SPECIFIER_PATTERNS: RegExp[] = [
  /\bfrom\s*(['"])([^'"]+)\1/g,
  /\bimport\s*(['"])([^'"]+)\1/g,
  /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
  /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
]

function isForbiddenModule(spec: string): string | null {
  if (spec === 'react' || spec.startsWith('react/')) return 'react import'
  if (spec === 'react-dom' || spec.startsWith('react-dom/')) return 'react-dom import'
  if (/(^|\/)(ui|host|app)(\/|$)/.test(spec)) return `import of ui/host/app path "${spec}"`
  return null
}

/**
 * Removes // and block comments while leaving string/template/regex-free
 * literal contents intact (so `'http://x'` is not mistaken for a comment).
 * Newlines are preserved so reported line numbers stay accurate.
 */
export function stripComments(src: string): string {
  let out = ''
  let i = 0
  const n = src.length
  while (i < n) {
    const c = src[i]
    const d = src[i + 1]
    if (c === '/' && d === '/') {
      while (i < n && src[i] !== '\n') i++
    } else if (c === '/' && d === '*') {
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n'
        i++
      }
      i += 2
    } else if (c === '"' || c === "'" || c === '`') {
      const quote = c
      out += c
      i++
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          out += src[i] + src[i + 1]
          i += 2
          continue
        }
        if (quote !== '`' && src[i] === '\n') break
        out += src[i]
        i++
      }
      if (i < n && src[i] === quote) {
        out += quote
        i++
      }
    } else {
      out += c
      i++
    }
  }
  return out
}

export function findViolations(src: string): string[] {
  const lines = stripComments(src).split('\n')
  const found: string[] = []
  lines.forEach((line, idx) => {
    for (const { name, pattern } of FORBIDDEN_TOKENS) {
      if (pattern.test(line)) found.push(`line ${idx + 1}: ${name}`)
    }
    for (const re of IMPORT_SPECIFIER_PATTERNS) {
      re.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = re.exec(line)) !== null) {
        const reason = isForbiddenModule(m[2])
        if (reason) found.push(`line ${idx + 1}: ${reason}`)
      }
    }
  })
  return found
}

function listTsFiles(dir: string): string[] {
  const result: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) result.push(...listTsFiles(full))
    else if (entry.endsWith('.ts')) result.push(full)
  }
  return result
}

describe('src/sim has no sources of nondeterminism or UI/host coupling', () => {
  it('scanner detects forbidden snippets in memory', () => {
    const bad = [
      'const a = Math.random()',
      'const t = Date.now()',
      'const t = performance.now()',
      'const d = new Date(0)',
      'window.alert(1)',
      'document.title',
      'requestAnimationFrame(f)',
      'localStorage.getItem("k")',
      "import React from 'react'",
      "import { createRoot } from 'react-dom/client'",
      "import { x } from '../ui/foo'",
      "import { x } from '../../host/loop'",
      "const m = await import('../app/store')",
    ]
    for (const snippet of bad) {
      expect(findViolations(snippet), snippet).not.toEqual([])
    }
  })

  it('scanner ignores comments and benign code', () => {
    const ok = [
      '// Math.random is forbidden here',
      '/* Date.now()\n window.x \n import x from "react" */ const a = 1',
      "import { rng } from './rng'",
      'const s = a / b // new Date( in a comment',
    ]
    for (const snippet of ok) {
      expect(findViolations(snippet), snippet).toEqual([])
    }
  })

  it('scanner keeps line numbers after block comments', () => {
    expect(findViolations('/* a\nb */\nMath.random()')).toEqual(['line 3: Math.random'])
  })

  it('scans a non-trivial number of files and finds no violations', () => {
    const files = listTsFiles(simRoot)
    expect(files.length).toBeGreaterThanOrEqual(MIN_FILES_SCANNED)

    const report: string[] = []
    let scanned = 0
    for (const file of files) {
      const rel = relative(repoRoot, file).split(sep).join('/')
      if (ALLOWLIST.has(rel)) continue
      scanned++
      for (const v of findViolations(readFileSync(file, 'utf8'))) {
        report.push(`${rel} ${v}`)
      }
    }
    expect(scanned).toBeGreaterThanOrEqual(MIN_FILES_SCANNED)
    expect(report, report.join('\n')).toEqual([])
  })
})
