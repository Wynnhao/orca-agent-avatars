import assert from 'node:assert/strict'
import test from 'node:test'
import { mapAgentToAvatar } from './agent-map.ts'
import { COLOR_THEMES } from './apng-recolor.ts'
import {
  computeBotRecommendations,
  normalizeBotPrefs,
  type BotBaseRecord
} from './recommendations.ts'

test('mapAgentToAvatar maps all mainstream agents accurately', () => {
  assert.equal(mapAgentToAvatar('antigravity'), 'gemini')
  assert.equal(mapAgentToAvatar('gemini'), 'gemini')
  assert.equal(mapAgentToAvatar('codex'), 'codex')
  assert.equal(mapAgentToAvatar('kimi'), 'kimi')
  assert.equal(mapAgentToAvatar('claude'), 'claude')
  assert.equal(mapAgentToAvatar('claude-agent-teams'), 'claude')
  assert.equal(mapAgentToAvatar('grok'), 'grok')
  assert.equal(mapAgentToAvatar('cursor'), 'cursor')
  assert.equal(mapAgentToAvatar('minimax-code'), 'minimax')
  assert.equal(mapAgentToAvatar('trae'), 'trae')
  assert.equal(mapAgentToAvatar('copilot'), 'copilot')
  assert.equal(mapAgentToAvatar('qwen-code'), 'qwen')
  assert.equal(mapAgentToAvatar('zcode'), 'zcode')
  assert.equal(mapAgentToAvatar('qoder'), 'qoder')
  assert.equal(mapAgentToAvatar('qoder-cn'), 'qoder')
  assert.equal(mapAgentToAvatar('codebuddy'), 'codebuddy')
  assert.equal(mapAgentToAvatar('dsh'), 'deepseek')
  assert.equal(mapAgentToAvatar('reasonix'), 'deepseek')
  assert.equal(mapAgentToAvatar('unknown-agent-xyz'), 'orca')
  assert.equal(mapAgentToAvatar(null), 'orca')
})

test('computeBotRecommendations assigns deterministic distinct 8-color themes for same-base bots', () => {
  const bots: BotBaseRecord[] = [
    { key: 'bot-c', id: '3', name: 'C', agent: 'antigravity' },
    { key: 'bot-a', id: '1', name: 'A', agent: 'antigravity' },
    { key: 'bot-b', id: '2', name: 'B', agent: 'antigravity' },
    { key: 'bot-d', id: '4', name: 'D', agent: 'codex' }
  ]

  const recs = computeBotRecommendations(bots)
  assert.equal(recs.get('bot-a')?.recommendedAvatarId, 'gemini')
  assert.equal(recs.get('bot-a')?.recommendedThemeId, 'default')
  assert.equal(recs.get('bot-a')?.slotIndex, 0)
  assert.equal(recs.get('bot-a')?.groupSize, 3)

  assert.equal(recs.get('bot-b')?.recommendedAvatarId, 'gemini')
  assert.equal(recs.get('bot-b')?.recommendedThemeId, 'emerald')
  assert.equal(recs.get('bot-b')?.slotIndex, 1)

  assert.equal(recs.get('bot-c')?.recommendedAvatarId, 'gemini')
  assert.equal(recs.get('bot-c')?.recommendedThemeId, 'amber')
  assert.equal(recs.get('bot-c')?.slotIndex, 2)

  assert.equal(recs.get('bot-d')?.recommendedAvatarId, 'codex')
  assert.equal(recs.get('bot-d')?.recommendedThemeId, 'default')
  assert.equal(recs.get('bot-d')?.groupSize, 1)
})

test('computeBotRecommendations cycles cleanly past 8 same-base bots and respects per-bot lock and color overrides', () => {
  const bots: BotBaseRecord[] = Array.from({ length: 10 }, (_, idx) => ({
    key: `bot-${String(idx).padStart(2, '0')}`,
    id: `id-${idx}`,
    name: `Bot ${idx}`,
    agent: 'antigravity'
  }))

  const prefs = normalizeBotPrefs({
    'bot-01': { themeId: 'violet' },
    'bot-02': { lockedAvatar: true, avatarId: 'deepseek' },
    'bot-03': { avatarId: 'not-real' as never, themeId: 'invalid' as never }
  })

  assert.equal(prefs['bot-03'], undefined)

  const recs = computeBotRecommendations(bots, prefs)
  assert.equal(recs.get('bot-01')?.assignedThemeId, 'violet')
  assert.equal(recs.get('bot-01')?.manualThemeId, 'violet')
  assert.equal(recs.get('bot-01')?.recommendedThemeId, COLOR_THEMES[1].id)

  // bot-02 is locked to deepseek so it moves into its own group (slot 0 -> default)
  assert.equal(recs.get('bot-02')?.mappedAvatarId, 'gemini')
  assert.equal(recs.get('bot-02')?.recommendedAvatarId, 'deepseek')
  assert.equal(recs.get('bot-02')?.lockedAvatar, true)
  assert.equal(recs.get('bot-02')?.slotIndex, 0)
  assert.equal(recs.get('bot-02')?.groupSize, 1)

  // 9 remaining gemini bots cycle through all 8 palettes cleanly (index 8 -> slot 0 'default')
  assert.equal(recs.get('bot-09')?.slotIndex, 8)
  assert.equal(recs.get('bot-09')?.recommendedThemeId, COLOR_THEMES[0].id)
})
