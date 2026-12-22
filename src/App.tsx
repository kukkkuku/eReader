import { useCallback, useEffect, useRef, useState } from 'react'
import { ensureToken, signIn } from './lib/googleAuth'
import { AuthError } from './lib/gdrive'
import { canGoogleNative } from './lib/nativeBridge'
import { getSyncState, isSyncing, runSync } from './lib/sync'
import SyncGate, { type Gate } from './components/SyncGate'
import { syncSummary } from './components/SyncSection'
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

  // 앱을 열 때 뜨는 동기화 확인 창. 닫은 뒤에는 뒤에서 도는 동기화가 창을 다시 띄우지 않게 showing으로 가린다
  const [gate, setGateState] = useState<Gate | null>(null)
  const showing = useRef(false)
  const setGate = useCallback((g: Gate | null) => {
    showing.current = !!g
    setGateState(g)
  }, [])

  /** 창을 띄우고 동기화한다. login이면 구글 로그인 창부터(단추를 누른 직후에만 부른다) */
  const syncShown = useCallback(
    async (login = false) => {
      const st = getSyncState()
      if (!st.enabled || !st.auto || document.visibilityState !== 'visible') return
      if (!navigator.onLine) {
        setGate({ phase: 'fail', text: '인터넷에 연결되어 있지 않아요.' })
        return
      }
      setGate({ phase: 'run', step: '' })
      const step = (t: string) => {
        window.dispatchEvent(new CustomEvent('er-sync-step', { detail: t }))
        if (showing.current) setGate({ phase: 'run', step: t })
      }
      try {
        // 다른 동기화가 이미 돌고 있으면 그것이 끝나기를 기다린다
        for (let i = 0; isSyncing() && i < 600; i++) await new Promise((r) => window.setTimeout(r, 200))
        const token = login ? await signIn() : await ensureToken()
        if (!token) {
          // 웹은 로그인이 이 탭에서 한 시간만 가므로, 열 때마다 묻지 않고 조용히 넘어간다(아이폰 앱은 로그인이 유지된다)
          if (!canGoogleNative()) {
            if (showing.current) setGate(null)
            return
          }
          if (showing.current) setGate({ phase: 'fail', text: '구글 로그인이 풀려 있어요. 다시 로그인하면 이어서 맞춰요.', login: true })
          return
        }
        const r = await runSync(step)
        if (showing.current) setGate({ phase: 'done', text: syncSummary(r), ...(r.warnings.length ? { warn: r.warnings.join(' ') } : {}) })
      } catch (e) {
        if (showing.current) setGate({ phase: 'fail', text: (e as Error).message || '잠시 뒤에 다시 해 주세요.', ...(e instanceof AuthError ? { login: true } : {}) })
      }
    },
    [setGate],
  )

  // 자동 동기화: 앱을 열 때와 10분 넘게 떠나 있다 돌아올 때는 창을 띄우고 동기화부터 한다.
  // 잠깐 나갔다 돌아왔을 때(20초에 한 번까지) · 켜 둔 동안 2분마다 · 지난번에 다 못 받았으면 20초 뒤에는 뒤에서 조용히.
  // 로그인이 살아 있고 자동 동기화를 켜 두었을 때만
  useEffect(() => {
    let tried = 0
    let fastLeft = 15 // 다 못 받았을 때 20초 뒤 다시는 열 때부터 15번까지만(끝없이 돌지 않게)
    let hiddenAt = 0
    const go = async (opening: boolean) => {
      const st = getSyncState()
      if (opening) fastLeft = 15
      if (!st.enabled || !st.auto || isSyncing() || showing.current || document.visibilityState !== 'visible' || !navigator.onLine) return
      const fast = !opening && fastLeft > 0 && (st.last?.warnings?.length ?? 0) > 0
      if (Date.now() - Math.max(st.lastAt, tried) < (opening || fast ? 20_000 : 120_000)) return
      if (fast) fastLeft--
      // 아이폰 앱은 로그인해 둔 적이 있으면 조용히 새 토큰을 받는다(웹은 이 탭에 토큰이 있을 때만)
      if (!(await ensureToken())) return
      tried = Date.now()
      // 설정 → 동기화 화면이 열려 있으면 자동 동기화의 진행(몇 개 중 몇 개)도 보이게 알린다
      void runSync((t) => window.dispatchEvent(new CustomEvent('er-sync-step', { detail: t }))).catch(() => undefined)
    }
    tried = Date.now()
    void syncShown()
    const on = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now()
        return
      }
      if (hiddenAt && Date.now() - hiddenAt > 600_000 && !showing.current) {
        tried = Date.now()
        void syncShown()
      } else void go(true)
    }
    document.addEventListener('visibilitychange', on)
    const timer = window.setInterval(() => void go(false), 20_000)
    return () => {
      document.removeEventListener('visibilitychange', on)
      window.clearInterval(timer)
    }
  }, [syncShown])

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
      {gate && <SyncGate gate={gate} onClose={() => setGate(null)} onRetry={() => void syncShown()} onLogin={() => void syncShown(true)} />}
      <ConfirmHost />
    </>
  )
}
