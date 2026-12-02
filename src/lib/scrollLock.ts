// 팝업(Dialog)이 떠 있는 동안 뒤의 화면이 같이 스크롤되지 않게 잠근다. 아이폰 사파리는 body의 overflow:hidden을 무시하는 일이 있어서
// body를 position:fixed로 고정하고(현재 스크롤 위치는 top으로 유지), 닫을 때 원래 위치로 돌려 놓는다. 팝업이 겹쳐 열려도 잠금은 한 번만 건다(개수를 센다).
let count = 0
let saved: { y: number; style: Record<string, string> } | null = null
const KEYS = ['position', 'top', 'left', 'right', 'width', 'overflow'] as const

export function lockScroll(): () => void {
  count++
  if (count === 1) {
    const b = document.body
    const y = window.scrollY
    saved = { y, style: Object.fromEntries(KEYS.map((k) => [k, b.style[k]])) }
    b.style.position = 'fixed'
    b.style.top = `-${y}px`
    b.style.left = '0'
    b.style.right = '0'
    b.style.width = '100%'
    b.style.overflow = 'hidden'
  }
  let released = false
  return () => {
    if (released) return
    released = true
    count--
    if (count === 0 && saved) {
      const b = document.body
      for (const k of KEYS) b.style[k] = saved.style[k]
      window.scrollTo(0, saved.y)
      saved = null
    }
  }
}
