// 기사 대표 이미지 → 서재 표지(작은 그림, data URL)
// 1) 사이트에서 바로 받기(사이트가 CORS를 허락할 때만 됨) → 2) 이미지 변환 서비스 wsrv.nl을 거치기 → 실패하면 null
import { makeThumb } from './images'

async function getBlob(url: string, ms: number): Promise<Blob | null> {
  const ac = new AbortController()
  const timer = window.setTimeout(() => ac.abort(), ms)
  try {
    const res = await fetch(url, { signal: ac.signal, referrerPolicy: 'no-referrer' })
    if (!res.ok) return null
    const b = await res.blob()
    return b.type.startsWith('image/') && b.size > 500 ? b : null
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

export async function fetchArticleThumb(imageUrl: string): Promise<string | null> {
  const attempts = [imageUrl, `https://wsrv.nl/?url=${encodeURIComponent(imageUrl)}&w=480&output=jpg&q=75`]
  for (const [i, u] of attempts.entries()) {
    const blob = await getBlob(u, i === 0 ? 7000 : 10000)
    if (!blob) continue
    try {
      return await makeThumb(blob, 240)
    } catch {
      /* 다음 방법 */
    }
  }
  return null
}
