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

  // 아래에 떠 있는 알약 메뉴: 지금 화면만 이름이 같이 보이고, 선택 표시는 반전 없이 은은한 색으로
  const tabBtn = (t: Tab, label: string, icon: React.ReactNode, badge?: number | null) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      aria-label={label}
      onClick={() => go(t)}
      data-testid={`${t}-tab`}
      className={`relative flex h-12 min-w-[56px] flex-none flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-2 text-[11px] font-bold leading-none ${tab === t ? 'bg-forest-soft text-forest' : 'text-neutral-500 active:bg-neutral-100'}`}
    >
      {icon}
      {/* 아이콘만으로는 무엇인지 알기 어려워 이름을 늘 보여 준다(안내 문구의 「추천」 등을 찾을 수 있게) */}
      <span aria-hidden>{label}</span>
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-forest px-1 text-center text-[11px] font-bold leading-[18px] text-white" data-testid="words-badge">
          {badge}
        </span>
      ) : null}
    </button>
  )

  return (
    <div className={`mx-auto min-h-full px-4 ${tab === 'library' ? 'max-w-xl landscape:md:max-w-3xl landscape:lg:max-w-5xl landscape:xl:max-w-6xl' : 'max-w-xl md:max-w-2xl'}`} style={{ paddingTop: 'calc(var(--safe-top) + 16px)', paddingBottom: 'calc(var(--safe-bottom) + 104px)' }}>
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

      <nav
        className="fixed inset-x-0 z-40 flex justify-center px-3"
        style={{ bottom: 'calc(var(--safe-bottom) + 14px)' }}
        aria-label="화면 이동"
      >
        <div role="tablist" className="flex items-center gap-1 rounded-full bg-paper/90 p-2 shadow-[0_10px_30px_rgba(0,0,0,0.14)] ring-1 ring-black/5 backdrop-blur-md">
          {tabBtn('library', '서재', <BookOpen size={20} />)}
          {tabBtn('words', '단어장', <Bookmark size={20} />, count)}
          {tabBtn('notes', '메모', <StickyNote size={20} />)}
          {tabBtn('recommend', '추천', <Compass size={20} />)}
          <span className="mx-0.5 h-5 w-px bg-neutral-200" aria-hidden />
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="설정"
            data-testid="settings-open"
            className="flex h-12 min-w-[56px] flex-none flex-col items-center justify-center gap-0.5 rounded-full px-2 text-[11px] font-bold leading-none text-neutral-500 active:bg-neutral-100"
          >
            <Settings size={20} />
            <span aria-hidden>설정</span>
          </button>
        </div>
      </nav>

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => undefined} />}
    </div>
  )
}
