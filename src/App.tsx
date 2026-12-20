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

  // 자동 동기화: 앱을 열거나 돌아왔을 때 바로(20초에 한 번까지), 켜 둔 동안 2분마다,
  // 지난번에 다 못 받았으면(다른 기기가 아직 올리는 중) 20초 뒤에 다시. 로그인이 살아 있고 켜 두었을 때만
  useEffect(() => {
    let tried = 0
    let fastLeft = 15 // 다 못 받았을 때 20초 뒤 다시는 열 때부터 15번까지만(끝없이 돌지 않게)
    const go = async (opening: boolean) => {
      const st = getSyncState()
      if (opening) fastLeft = 15
      if (!st.enabled || !st.auto || isSyncing() || document.visibilityState !== 'visible' || !navigator.onLine) return
      const fast = !opening && fastLeft > 0 && (st.last?.warnings?.length ?? 0) > 0
      if (Date.now() - Math.max(st.lastAt, tried) < (opening || fast ? 20_000 : 120_000)) return
      if (fast) fastLeft--
      // 아이폰 앱은 로그인해 둔 적이 있으면 조용히 새 토큰을 받는다(웹은 이 탭에 토큰이 있을 때만)
      if (!(await ensureToken())) return
      tried = Date.now()
      // 설정 → 동기화 화면이 열려 있으면 자동 동기화의 진행(몇 개 중 몇 개)도 보이게 알린다
      void runSync((t) => window.dispatchEvent(new CustomEvent('er-sync-step', { detail: t }))).catch(() => undefined)
    }
    void go(true)
    const on = () => document.visibilityState === 'visible' && void go(true)
    document.addEventListener('visibilitychange', on)
    const timer = window.setInterval(() => void go(false), 20_000)
    return () => {
      document.removeEventListener('visibilitychange', on)
      window.clearInterval(timer)
    }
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
