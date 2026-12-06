import { useEffect, useState } from 'react'
import { Bookmark, BookOpen, Compass, Settings, StickyNote } from 'lucide-react'
import { countWords } from '../lib/db'
import type { WordLoc } from '../lib/types'
import Library from './Library'
import NotesBoard from './NotesBoard'
import RecommendList from './RecommendList'
import Vocab from './Vocab'
import SettingsDialog from './SettingsDialog'

/** 서재(내 책) · 추천(분야별 읽을 사이트) · 단어장 · 포스트잇(메모 모아보기) */
type Tab = 'library' | 'recommend' | 'words' | 'notes'

function tabFromHash(): Tab {
  const h = location.hash
  return h === '#/words' ? 'words' : h === '#/notes' ? 'notes' : h === '#/recommend' || h === '#/free' || h === '#/news' || h === '#/design' || h === '#/topics' ? 'recommend' : 'library'
}

export default function Home({ onOpen }: { onOpen: (id: string, at?: WordLoc) => void }) {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [libRev, setLibRev] = useState(0) // 서재 목록을 다시 읽게 하는 신호
  const [count, setCount] = useState<number | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    void countWords().then(setCount)
  }, [tab])

  const hashFor = (t: Tab) => (t === 'words' ? '#/words' : t === 'notes' ? '#/notes' : t === 'recommend' ? '#/recommend' : location.pathname + location.search)

  const go = (t: Tab) => {
    setTab(t)
    // 「서재」를 누르면 폴더 안에 있었더라도 서재 첫 화면으로
    if (t === 'library') setLibRev((n) => n + 1)
    // 기록을 쌓지 않고 주소만 바꿔 둔다(읽기 화면에서 돌아올 때 같은 화면으로 오도록)
    history.replaceState(null, '', hashFor(t))
  }

  const tabBtn = (t: Tab, label: string, icon: React.ReactNode, badge?: number | null) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => go(t)}
      data-testid={`${t}-tab`}
      className={`flex flex-none items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-[15px] font-semibold ${tab === t ? 'bg-forest-soft text-forest' : 'text-neutral-500 active:bg-neutral-200'}`}
    >
      {icon}
      <span>{label}</span>
      {badge ? <span className="rounded-full bg-forest px-1.5 text-xs font-bold text-white">{badge}</span> : null}
    </button>
  )

  return (
    <div className={`mx-auto min-h-full px-4 pb-16 ${tab === 'library' ? 'max-w-xl landscape:md:max-w-3xl landscape:lg:max-w-5xl landscape:xl:max-w-6xl' : 'max-w-xl md:max-w-2xl'}`} style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
      <div className="mb-2 flex items-center justify-between">
        <div role="tablist" className="flex min-w-0 gap-0.5 overflow-x-auto">
          {tabBtn('library', '서재', <BookOpen size={18} />)}
          {tabBtn('words', '단어장', <Bookmark size={18} />, count)}
          {tabBtn('notes', '메모', <StickyNote size={18} />)}
          {tabBtn('recommend', '추천', <Compass size={18} />)}
        </div>
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="설정"
          className="rounded-xl p-2 text-forest active:bg-neutral-200"
        >
          <Settings size={24} />
        </button>
      </div>

      {tab === 'words' ? (
        <Vocab onChange={setCount} onOpenBook={onOpen} />
      ) : tab === 'notes' ? (
        <NotesBoard onOpen={onOpen} />
      ) : tab === 'recommend' ? (
        <RecommendList
          onAdded={() => {
            // 붙여넣은 기사를 서재에 담았으니 서재로 가서 보여 준다
            setLibRev((n) => n + 1)
            go('library')
          }}
        />
      ) : (
        <Library key={libRev} onOpen={(id) => onOpen(id)} />
      )}

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => undefined} />}
    </div>
  )
}
