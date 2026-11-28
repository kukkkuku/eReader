// 이 기기(브라우저)에만 저장하는 설정. 서버로 보내지 않는다.
const KEY = 'er-settings-v1'

export interface Settings {
  /** Google AI Studio에서 받은 무료 Gemini API 키(없으면 무료 자동번역 사용) */
  geminiKey: string
  geminiModel: string
}

export const DEFAULT_MODEL = 'gemini-flash-latest'

export function getSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Settings>
    return {
      geminiKey: (raw.geminiKey ?? '').trim(),
      geminiModel: (raw.geminiModel ?? '').trim() || DEFAULT_MODEL,
    }
  } catch {
    return { geminiKey: '', geminiModel: DEFAULT_MODEL }
  }
}

export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ geminiKey: s.geminiKey.trim(), geminiModel: s.geminiModel.trim() || DEFAULT_MODEL }))
    return true
  } catch {
    return false
  }
}

// ---- 읽기 화면 설정(글자 크기 · 화면 테마 · 원본 줄바꿈 유지). 읽기 화면과 같은 저장 칸을 쓴다.
/** 글자 크기는 3단계(작게 · 보통 · 크게). 읽기 화면의 「가」 버튼에서 바꾼다 */
export const FONT_LEVELS = ['작게', '보통', '크게'] as const
/** 줄 길이에 맞춤을 안 쓸 때의 단계별 글자 크기(px) */
export const FONT_PX = [16, 19, 24]
/** 줄 길이에 맞춤을 쓸 때: 맞춤 크기에서 단계마다 더하는 px(작게 = 원본 줄이 안 꺾이는 크기) */
export const FIT_STEP = 4
export const FS_MAX = 30
const LEVEL_KEY = 'reader-font-level'
const THEME_KEY = 'reader-theme'
const KEEP_KEY = 'reader-keep-lines'
const FIT_KEY = 'reader-fit-lines'

export type ReadTheme = 'default' | 'bw' | 'warm' | 'cool'

export interface ReadTheme_ {
  label: string
  /** 읽기 화면 바탕 · 글자 · 책상(원본 쪽 뒤) · 원본 쪽 색 */
  bg: string
  fg: string
  desk: string
  page: string
  /** 완전 흑백이면 화면 전체를 회색조로 */
  gray: boolean
}

export const READ_THEMES: Record<ReadTheme, ReadTheme_> = {
  default: { label: '기본', bg: '#fffcf4', fg: '#1e2b34', desk: '#e4e1dc', page: '#ffffff', gray: false },
  bw: { label: '흑백', bg: '#ffffff', fg: '#000000', desk: '#d9d9d9', page: '#ffffff', gray: true },
  warm: { label: '웜톤', bg: '#f6ecd9', fg: '#3a2e22', desk: '#e3d3b4', page: '#f6ecd9', gray: false },
  cool: { label: '쿨톤', bg: '#e9f0f7', fg: '#1d2a38', desk: '#cfdbe7', page: '#e9f0f7', gray: false },
}

function readItem(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function writeItem(k: string, v: string): void {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* 저장소를 못 쓰면 이번 한 번만 적용 */
  }
}

export interface ReadPrefs {
  /** 0~2, 아직 고른 적이 없으면 null(원본 줄 그대로 보기면 「작게」, 아니면 「보통」) */
  fontLevel: number | null
  theme: ReadTheme
  keepLines: boolean
  /** 원본 줄바꿈을 유지할 때, 줄이 화면에서 꺾이지 않도록 글자를 줄 길이에 맞춰 줄인다 */
  fitLines: boolean
}

export function getReadPrefs(): ReadPrefs {
  const lv = readItem(LEVEL_KEY)
  const th = readItem(THEME_KEY) as ReadTheme | null
  return {
    fontLevel: lv === '0' || lv === '1' || lv === '2' ? Number(lv) : null,
    theme: th && th in READ_THEMES ? th : 'default',
    keepLines: readItem(KEEP_KEY) !== '0', // 기본: 원본 줄바꿈 유지
    fitLines: readItem(FIT_KEY) !== '0', // 기본: 줄 길이에 맞춰 글자 자동 맞춤
  }
}

export function saveReadPrefs(p: Partial<ReadPrefs>): void {
  if (p.fontLevel !== undefined && p.fontLevel !== null) writeItem(LEVEL_KEY, String(Math.max(0, Math.min(2, Math.round(p.fontLevel)))))
  if (p.theme !== undefined) writeItem(THEME_KEY, p.theme)
  if (p.keepLines !== undefined) writeItem(KEEP_KEY, p.keepLines ? '1' : '0')
  if (p.fitLines !== undefined) writeItem(FIT_KEY, p.fitLines ? '1' : '0')
}
