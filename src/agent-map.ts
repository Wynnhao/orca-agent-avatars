export const ALL_AVATAR_IDS = [
  'claude',
  'codex',
  'kimi',
  'gemini',
  'deepseek',
  'grok',
  'cursor',
  'minimax',
  'trae',
  'copilot',
  'qwen',
  'zcode',
  'qoder',
  'codebuddy',
  'orca'
] as const

export type AvatarId = (typeof ALL_AVATAR_IDS)[number]

const EXACT_MAP: Record<string, AvatarId> = {
  claude: 'claude',
  'claude-code': 'claude',
  'claude-agent-teams': 'claude',
  anthropic: 'claude',
  codex: 'codex',
  openai: 'codex',
  gpt: 'codex',
  kimi: 'kimi',
  'kimi-code': 'kimi',
  moonshot: 'kimi',
  gemini: 'gemini',
  antigravity: 'gemini',
  agy: 'gemini',
  google: 'gemini',
  deepseek: 'deepseek',
  dsh: 'deepseek',
  reasonix: 'deepseek',
  ds: 'deepseek',
  grok: 'grok',
  xai: 'grok',
  cursor: 'cursor',
  minimax: 'minimax',
  'minimax-code': 'minimax',
  hailuo: 'minimax',
  trae: 'trae',
  'trae-cn': 'trae',
  copilot: 'copilot',
  'github-copilot': 'copilot',
  qwen: 'qwen',
  'qwen-code': 'qwen',
  tongyi: 'qwen',
  zcode: 'zcode',
  glm: 'zcode',
  zhipu: 'zcode',
  qoder: 'qoder',
  'qoder-cn': 'qoder',
  codebuddy: 'codebuddy',
  workbuddy: 'codebuddy',
  orca: 'orca'
}

const SUBSTRING_RULES: Array<[string, AvatarId]> = [
  ['claude', 'claude'],
  ['codex', 'codex'],
  ['openai', 'codex'],
  ['kimi', 'kimi'],
  ['moonshot', 'kimi'],
  ['antigravity', 'gemini'],
  ['gemini', 'gemini'],
  ['deepseek', 'deepseek'],
  ['reasonix', 'deepseek'],
  ['grok', 'grok'],
  ['cursor', 'cursor'],
  ['minimax', 'minimax'],
  ['trae', 'trae'],
  ['copilot', 'copilot'],
  ['qwen', 'qwen'],
  ['zcode', 'zcode'],
  ['qoder', 'qoder'],
  ['codebuddy', 'codebuddy'],
  ['workbuddy', 'codebuddy'],
  ['orca', 'orca']
]

export function mapAgentToAvatar(agentName: string | null | undefined): AvatarId {
  if (!agentName) return 'orca'
  const norm = String(agentName).toLowerCase().trim()
  if (!norm) return 'orca'
  if (norm in EXACT_MAP) return EXACT_MAP[norm]
  for (const [needle, avatarId] of SUBSTRING_RULES) {
    if (norm.includes(needle)) return avatarId
  }
  return 'orca'
}
