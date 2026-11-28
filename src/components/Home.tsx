import { useEffect, useState } from 'react'
import { Bookmark, BookOpen, Settings } from 'lucide-react'
import { countWords } from '../lib/db'
import type { WordLoc } from '../lib/types'
import Library from './Library'
import Vocab from './Vocab'
import SettingsDialog from './SettingsDialog'

type Tab = 'library' | 'words'

function tabFromHash(): Tab {
  return location.hash === '#/words' ? 'words' : 'library'
}

export default function Home({ onOpen }: { onOpen: (id: string, at?: WordLoc) => void }) {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [count, setCount] = useState<number | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    void countWords().then(setCount)
  }, [tab])

  const go = (t: Tab) => {
    setTab(t)
    // 기록을 쌓지 않고 주소만 바꿔 둔다(읽기 화면에서 돌아올 때 같은 탭으로 오도록)
    history.replaceState(null, '', t === 'words' ? '#/words' : location.pathname + location.search)
  }

  const tabBtn = (t: Tab, label: string, icon: React.ReactNode, badge?: number | null) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => go(t)}
      className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-2.5 text-[15px] font-semibold ${tab === t ? 'bg-forest-soft text-forest' : 'text-neutral-500 active:bg-neutral-200'}`}
    >
      {icon}
      <span>{label}</span>
      {badge ? <span className="rounded-full bg-forest px-1.5 text-xs font-bold text-white">{badge}</span> : null}
    </button>
  )

  return (
    <div className="mx-auto min-h-full max-w-xl px-4 pb-16" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
      <div className="mb-4 flex items-center justify-between">
        <div role="tablist" className="flex min-w-0 gap-0.5">
          {tabBtn('library', '서재', <BookOpen size={18} />)}
          {tabBtn('words', '단어장', <Bookmark size={18} />, count)}
        </div>
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="설정"
          className="rounded-xl p-2.5 text-forest active:bg-neutral-200"
        >
          <Settings size={24} />
        </button>
      </div>

      {tab === 'library' ? <Library onOpen={(id) => onOpen(id)} /> : <Vocab onChange={setCount} onOpenBook={onOpen} />}

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => undefined} />}
    </div>
  )
}
