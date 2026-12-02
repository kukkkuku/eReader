/** 오프라인 보관본(서비스 워커 · 캐시)을 비우고 가장 새 버전으로 다시 연다. 읽던 책 · 단어장(IndexedDB)은 건드리지 않는다. */
export async function refreshApp(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
  } catch {
    /* 못 지워도 아래에서 다시 연다 */
  }
  try {
    const keys = (await window.caches?.keys?.()) ?? []
    await Promise.all(keys.filter((k) => !k.includes('ocr')).map((k) => window.caches.delete(k)))
  } catch {
    /* 무시 */
  }
  location.reload()
}

/** 빌드 정보(설정 창 표시용) */
export function buildInfo(): { version: string; id: string; time: string } {
  const d = new Date(__BUILD_TIME__)
  const pad = (n: number) => String(n).padStart(2, '0')
  const time = Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  return { version: __BUILD_VERSION__, id: __BUILD_ID__, time }
}
