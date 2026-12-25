import { ALL_AVATAR_IDS, mapAgentToAvatar, type AvatarId } from './agent-map.ts'
import { COLOR_THEMES, isValidThemeId, type ColorThemeId } from './apng-recolor.ts'

export type BotPreference = {
  avatarId?: AvatarId
  lockedAvatar?: boolean
  themeId?: ColorThemeId | 'auto'
}

export type BotPreferenceMap = Record<string, BotPreference>

export type BotBaseRecord = {
  key: string
  id: string | null
  name: string
  agent: string
}

export type BotRecommendation = {
  mappedAvatarId: AvatarId
  recommendedAvatarId: AvatarId
  recommendedThemeId: ColorThemeId
  assignedThemeId: ColorThemeId
  slotIndex: number
  groupSize: number
  lockedAvatar: boolean
  manualThemeId: ColorThemeId | 'auto'
}

const VALID_AVATAR_IDS = new Set<string>(ALL_AVATAR_IDS)

export function isValidAvatarId(id: unknown): id is AvatarId {
  return typeof id === 'string' && VALID_AVATAR_IDS.has(id)
}

export function normalizeBotPrefs(raw: unknown): BotPreferenceMap {
  if (!raw || typeof raw !== 'object') return {}
  const out: BotPreferenceMap = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue
    const rec = val as Record<string, unknown>
    const pref: BotPreference = {}
    if (isValidAvatarId(rec.avatarId)) pref.avatarId = rec.avatarId
    if (rec.lockedAvatar === true) pref.lockedAvatar = true
    if (rec.themeId === 'auto' || isValidThemeId(rec.themeId)) pref.themeId = rec.themeId
    if (pref.avatarId !== undefined || pref.lockedAvatar || pref.themeId !== undefined) {
      out[key] = pref
    }
  }
  return out
}

/**
 * Deterministically recommend a matching avatar and distinct 8-color theme
 * across local Orca Bots that share the same effective base avatar.
 */
export function computeBotRecommendations(
  bots: readonly BotBaseRecord[],
  botPrefs: BotPreferenceMap = {}
): Map<string, BotRecommendation> {
  const byEffectiveAvatar = new Map<AvatarId, Array<{ key: string; mappedAvatarId: AvatarId; recommendedAvatarId: AvatarId }>>()

  for (const bot of bots) {
    const mappedAvatarId = mapAgentToAvatar(bot.agent)
    const pref = botPrefs[bot.key]
    const recommendedAvatarId: AvatarId =
      pref?.lockedAvatar && pref.avatarId ? pref.avatarId : mappedAvatarId
    let group = byEffectiveAvatar.get(recommendedAvatarId)
    if (!group) {
      group = []
      byEffectiveAvatar.set(recommendedAvatarId, group)
    }
    group.push({ key: bot.key, mappedAvatarId, recommendedAvatarId })
  }

  const results = new Map<string, BotRecommendation>()
  const themeCount = COLOR_THEMES.length

  for (const group of byEffectiveAvatar.values()) {
    group.sort((a, b) => a.key.localeCompare(b.key))
    const groupSize = group.length
    for (let i = 0; i < group.length; i++) {
      const entry = group[i]
      const pref = botPrefs[entry.key]
      const recommendedThemeId = COLOR_THEMES[i % themeCount].id
      const manualThemeId: ColorThemeId | 'auto' =
        pref?.themeId && pref.themeId !== 'auto' ? pref.themeId : 'auto'
      const assignedThemeId: ColorThemeId =
        manualThemeId !== 'auto' ? manualThemeId : recommendedThemeId
      results.set(entry.key, {
        mappedAvatarId: entry.mappedAvatarId,
        recommendedAvatarId: entry.recommendedAvatarId,
        recommendedThemeId,
        assignedThemeId,
        slotIndex: i,
        groupSize,
        lockedAvatar: pref?.lockedAvatar === true,
        manualThemeId
      })
    }
  }

  return results
}
