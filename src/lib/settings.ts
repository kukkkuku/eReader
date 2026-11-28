// 이 기기(브라우저)에만 저장하는 설정. 서버로 보내지 않는다.
const KEY = 'er-settings-v1'

export interface Settings {
  /** Google AI Studio에서 받은 무료 Gemini API 키(없으면 무료 자동번역 사용) */
  geminiKey: string
  geminiModel: string
  /** 누른 단어를 단어장에 자동 저장(기본 켬) */
  autoSave: boolean
}

export const DEFAULT_MODEL = 'gemini-flash-latest'

export function getSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Settings>
    return {
      geminiKey: (raw.geminiKey ?? '').trim(),
      geminiModel: (raw.geminiModel ?? '').trim() || DEFAULT_MODEL,
      autoSave: raw.autoSave ?? true,
    }
  } catch {
    return { geminiKey: '', geminiModel: DEFAULT_MODEL, autoSave: true }
  }
}

export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ geminiKey: s.geminiKey.trim(), geminiModel: s.geminiModel.trim() || DEFAULT_MODEL, autoSave: s.autoSave }),
    )
    return true
  } catch {
    return false
  }
}
