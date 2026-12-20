import { useEffect, useState } from 'react'
import { ensureToken } from './lib/googleAuth'
import { getSyncState, isSyncing, runSync } from './lib/sync'
import ConfirmHost from './components/ConfirmHost'
import FullscreenHint from './components/FullscreenHint'
import Home from './components/Home'
import Reader from './components/Reader'
import type { WordLoc } from './lib/types'

interface Route {
  id: string
  at?: WordLoc
}

// 읽기 화면 주소: #/read/<책 id>  (단어장의 「원문 보기」는 뒤에 ?m=orig&p=<쪽> 또는 ?m=reflow&i=<문단>)
function parseHash(): Route | null {
  const m = location.hash.match(/^#\/read\/([^?]+)(?:\?(.*))?$/)
  if (!m) return null
  const q = new URLSearchParams(m[2] ?? '')
  let at: WordLoc | undefined
  if (q.get('m') === 'orig') at = { mode: 'orig', page: Math.max(0, Number(q.get('p')) || 0) }
  else if (q.get('m') === 'reflow') at = { mode: 'reflow', para: Math.max(0, Number(q.get('i')) || 0) }
  return { id: decodeURIComponent(m[1]), at }
}

export default function App() {
  const [route, setRoute] = useState<Route | null>(parseHash)

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // 자동 동기화: 앱을 열 때 · 다시 돌아왔을 때(5분에 한 번까지), 로그인이 살아 있고 켜 두었을 때만
  useEffect(() => {
    let last = 0
    const go = async () => {
      const st = getSyncState()
      if (!st.enabled || !st.auto || isSyncing() || Date.now() - last < 5 * 60_000) return
      // 아이폰 앱은 로그인해 둔 적이 있으면 조용히 새 토큰을 받는다(웹은 이 탭에 토큰이 있을 때만)
      if (!(await ensureToken())) return
      last = Date.now()
      void runSync().catch(() => undefined)
    }
    void go()
    const on = () => document.visibilityState === 'visible' && void go()
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  const open = (id: string, at?: WordLoc) => {
    const q = !at ? '' : at.mode === 'orig' ? `?m=orig&p=${at.page}` : `?m=reflow&i=${at.para}`
    location.hash = `#/read/${encodeURIComponent(id)}${q}`
  }
  const close = () => {
    if (history.length > 1) history.back()
    else location.hash = ''
  }

  return (
    <>
      {route ? <Reader key={`${route.id}|${JSON.stringify(route.at ?? null)}`} bookId={route.id} at={route.at} onClose={close} onOpen={open} /> : <Home onOpen={open} />}
      <FullscreenHint />
      <ConfirmHost />
    </>
  )
}
