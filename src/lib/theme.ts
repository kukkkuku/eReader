// 화면 테마: 「심플」(기본, 아이보리 + 브라운 + 색 표지) · 「귀여운」(원래 크림 + 남색 + 캐릭터 표지)
// 값은 html의 data-theme에 두고, 색은 index.css의 변수가 바꾼다. 선택은 이 기기에 저장한다.
export type Theme = 'simple' | 'cute'
const KEY = 'er-theme'

export function getTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'cute' ? 'cute' : 'simple'
  } catch {
    return 'simple'
  }
}

export function applyTheme(t: Theme): void {
  document.documentElement.dataset.theme = t
}

export function setTheme(t: Theme): void {
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* 저장 못 해도 이번엔 적용 */
  }
  applyTheme(t)
}

// 화면 색: 「system」(기기 설정 따라가기, 기본) · 「light」(밝게) · 「dark」(어둡게). 이 기기에만 저장한다.
// html의 data-scheme(light · dark)에 따라 index.css가 색 변수를 바꾼다. 첫 그림 전에는 index.html 머리의 짧은 스크립트가 같은 일을 한다.
// 아이폰 앱에서는 앱 창에도 알려(ios/EReader/PageFetcher.swift Scheme) 상태 막대 글씨 · 바탕 색이 함께 바뀐다.
export type Scheme = 'system' | 'light' | 'dark'
const SCHEME_KEY = 'er-scheme'
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null

export function getScheme(): Scheme {
  try {
    const v = localStorage.getItem(SCHEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

export function applyScheme(): void {
  const m = getScheme()
  const dark = m === 'dark' || (m === 'system' && !!mq?.matches)
  document.documentElement.dataset.scheme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a1816' : '#2d4a5b')
}

type Handler = { postMessage: (v: unknown) => void }
const nativeScheme = (m: Scheme) => (window as unknown as { webkit?: { messageHandlers?: { setScheme?: Handler } } }).webkit?.messageHandlers?.setScheme?.postMessage({ mode: m })

export function setScheme(m: Scheme): void {
  try {
    if (m === 'system') localStorage.removeItem(SCHEME_KEY)
    else localStorage.setItem(SCHEME_KEY, m)
  } catch {
    /* 저장 못 해도 이번엔 적용 */
  }
  applyScheme()
  nativeScheme(m)
}

/** 앱을 열 때 한 번: 지금 설정을 적용하고 기기 설정이 바뀌면 따라간다 */
export function startScheme(): void {
  applyScheme()
  mq?.addEventListener?.('change', applyScheme)
  nativeScheme(getScheme())
}
