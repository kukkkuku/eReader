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
