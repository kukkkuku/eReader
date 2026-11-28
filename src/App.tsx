import { useEffect, useState } from 'react'
import ConfirmHost from './components/ConfirmHost'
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
      {route ? <Reader key={`${route.id}|${JSON.stringify(route.at ?? null)}`} bookId={route.id} at={route.at} onClose={close} /> : <Home onOpen={open} />}
      <ConfirmHost />
    </>
  )
}
