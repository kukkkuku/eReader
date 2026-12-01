// 연속 복습일: 복습(연습 포함)을 끝까지 마친 날을 기록해 이 기기에 둔다(날짜만, 단어 내용은 없다).
const KEY = 'er-study-days'

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** 오늘까지 이어진 연속 일수(오늘 기록이 없으면 어제까지) */
export function studyStreak(now = new Date()): number {
  const days = new Set(read())
  const d = new Date(now)
  if (!days.has(day(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(day(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

/** 오늘 복습을 마쳤다고 기록하고 연속 일수를 돌려준다 */
export function recordStudyDay(now = new Date()): number {
  const days = read()
  const today = day(now)
  if (!days.includes(today)) {
    try {
      localStorage.setItem(KEY, JSON.stringify([...days, today].slice(-400)))
    } catch {
      /* 저장 못 하면 이번 한 번만 */
    }
  }
  return studyStreak(now)
}
