import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const ROOT = join(import.meta.dirname, '..')
export const CONTENT = join(ROOT, 'content')

export function walkJson(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walkJson(p))
    else if (name.endsWith('.json')) out.push(p)
  }
  return out
}

export const rel = (p: string) => relative(ROOT, p).replace(/\\/g, '/')
export const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'))

export function courseFiles() {
  return walkJson(CONTENT).filter((f) => !/[\\/](manifests|characters|office)[\\/]/.test(f))
}
