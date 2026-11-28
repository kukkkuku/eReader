import { useEffect, useState } from 'react'
import Library from './components/Library'
import Reader from './components/Reader'

function readHash(): string | null {
  const m = location.hash.match(/^#\/read\/(.+)$/)
  return m ? decodeURIComponent(m[1]) : null
}

export default function App() {
  const [bookId, setBookId] = useState<string | null>(readHash)

  useEffect(() => {
    const onHash = () => setBookId(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const open = (id: string) => {
    location.hash = `#/read/${encodeURIComponent(id)}`
  }
  const close = () => {
    if (history.length > 1) history.back()
    else location.hash = ''
  }

  return bookId ? <Reader key={bookId} bookId={bookId} onClose={close} /> : <Library onOpen={open} />
}
