import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { validateApng } from './apng-encoder.ts'

const SAFE_ID = /^[a-z0-9-]+$/

export function getMasterCacheRoot(): string {
  const override = process.env.ORCA_AVATAR_CACHE_DIR?.trim()
  if (override) return override
  const orcaHome = process.env.ORCA_HOME?.trim() || join(homedir(), '.orca')
  return join(orcaHome, 'agent-avatars-cache', 'v1')
}

export function isSafeAvatarId(avatarId: string): boolean {
  return SAFE_ID.test(avatarId)
}

export function getMasterPath(avatarId: string, cacheRoot = getMasterCacheRoot()): string {
  if (!isSafeAvatarId(avatarId)) throw new Error(`Invalid avatarId: ${avatarId}`)
  return join(cacheRoot, `${avatarId}.apng`)
}

export function hasMaster(avatarId: string, cacheRoot = getMasterCacheRoot()): boolean {
  if (!isSafeAvatarId(avatarId)) return false
  return existsSync(getMasterPath(avatarId, cacheRoot))
}

export function listCachedMasters(cacheRoot = getMasterCacheRoot()): string[] {
  if (!existsSync(cacheRoot)) return []
  return readdirSync(cacheRoot)
    .filter((f) => f.endsWith('.apng'))
    .map((f) => f.slice(0, -5))
    .filter((id) => isSafeAvatarId(id))
    .sort()
}

export function readMaster(avatarId: string, cacheRoot = getMasterCacheRoot()): Buffer | null {
  if (!isSafeAvatarId(avatarId)) return null
  const p = getMasterPath(avatarId, cacheRoot)
  if (!existsSync(p)) return null
  try {
    return readFileSync(p)
  } catch {
    return null
  }
}

export function writeMaster(avatarId: string, apngBuffer: Buffer, cacheRoot = getMasterCacheRoot()): string {
  if (!isSafeAvatarId(avatarId)) throw new Error(`Invalid avatarId: ${avatarId}`)
  const validation = validateApng(apngBuffer)
  if (!validation.valid) {
    throw new Error(`Refusing to cache invalid APNG for '${avatarId}': ${validation.errors.join('; ')}`)
  }
  mkdirSync(cacheRoot, { recursive: true })
  const dest = getMasterPath(avatarId, cacheRoot)
  const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, apngBuffer)
  renameSync(tmp, dest)
  return dest
}
