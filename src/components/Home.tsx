import { useEffect, useState } from 'react'
import { Bookmark, BookOpen, ChevronDown, Settings } from 'lucide-react'
import { countWords } from '../lib/db'
import type { WordLoc } from '../lib/types'
import FreeBooks from './FreeBooks'
import Library from './Library'
import DesignList from './DesignList'
import NewsList from './NewsList'
import Vocab from './Vocab'
import TopicList from './TopicList'
import SettingsDialog from './SettingsDialog'

type Tab = 'library' | 'words'
/** 서재 안의 화면: 내 서재 · 무료 PDF · 영어 뉴스 */
type Lib = 'mine' | 'free' | 'news' | 'design' | 'topics'

function tabFromHash(): Tab {
  return location.hash === '#/words' ? 'words' : 'library'
}
function libFromHash(): Lib {
  return location.hash === '#/free' ? 'free' : location.hash === '#/news' ? 'news' : location.hash === '#/design' ? 'design' : location.hash === '#/topics' ? 'topics' : 'mine'
}
const LIB_TITLE: Record<Lib, string> = { mine: '내 서재', free: '무료 PDF', news: '영어 뉴스', design: '디자인', topics: '분야별 읽을거리' }

export default function Home({ onOpen }: { onOpen: (id: string, at?: WordLoc) => void }) {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  const [lib, setLib] = useState<Lib>(libFromHash)
  const [menu, setMenu] = useState(false)
  const [libRev, setLibRev] = useState(0) // 서재 목록을 다시 읽게 하는 신호
  const [count, setCount] = useState<number | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    void countWords().then(setCount)
  }, [tab])

  const hashFor = (t: Tab, l: Lib) => (t === 'words' ? '#/words' : l === 'free' ? '#/free' : l === 'news' ? '#/news' : l === 'design' ? '#/design' : l === 'topics' ? '#/topics' : location.pathname + location.search)

  const go = (t: Tab, l: Lib = lib) => {
    setTab(t)
    setLib(l)
    setMenu(false)
    // 「내 서재」를 누르면 폴더 안에 있었더라도 서재 첫 화면으로
    if (t === 'library' && l === 'mine') setLibRev((n) => n + 1)
    // 기록을 쌓지 않고 주소만 바꿔 둔다(읽기 화면에서 돌아올 때 같은 화면으로 오도록)
    history.replaceState(null, '', hashFor(t, l))
  }

  // 메뉴 밖을 누르면 닫기
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menu])

  const tabBtn = (t: Tab, label: string, icon: React.ReactNode, badge?: number | null) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => go(t)}
      className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-2 text-[15px] font-semibold ${tab === t ? 'bg-forest-soft text-forest' : 'text-neutral-500 active:bg-neutral-200'}`}
    >
      {icon}
      <span>{label}</span>
      {badge ? <span className="rounded-full bg-forest px-1.5 text-xs font-bold text-white">{badge}</span> : null}
    </button>
  )

  return (
    <div className={`mx-auto min-h-full px-4 pb-16 ${tab === 'library' && lib === 'mine' ? 'max-w-xl landscape:md:max-w-3xl landscape:lg:max-w-5xl landscape:xl:max-w-6xl' : 'max-w-xl md:max-w-2xl'}`} style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
      <div className="mb-2 flex items-center justify-between">
        <div role="tablist" className="flex min-w-0 gap-0.5">
          <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'library'}
              aria-haspopup="menu"
              aria-expanded={menu}
              data-testid="lib-tab"
              onClick={() => (tab === 'library' ? setMenu((m) => !m) : go('library'))}
              className={`flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-2 text-[15px] font-semibold ${tab === 'library' ? 'bg-forest-soft text-forest' : 'text-neutral-500 active:bg-neutral-200'}`}
            >
              <BookOpen size={18} />
              <span>서재</span>
              <ChevronDown size={15} className={`transition-transform ${menu ? 'rotate-180' : ''}`} />
            </button>
            {menu && (
              <ul role="menu" data-testid="lib-menu" className="absolute left-0 top-full z-30 mt-2 w-48 overflow-hidden rounded-2xl border border-neutral-200 bg-paper py-1 shadow-xl">
                {(['mine', 'free', 'news', 'design', 'topics'] as const).map((l) => (
                  <li key={l} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => go('library', l)}
                      className={`block w-full px-5 py-3.5 text-left text-[17px] font-bold active:bg-neutral-100 ${tab === 'library' && lib === l ? 'text-forest' : 'text-ink'}`}
                    >
                      {LIB_TITLE[l]}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {tabBtn('words', '단어장', <Bookmark size={18} />, count)}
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
      ) : lib === 'free' ? (
        <FreeBooks />
      ) : lib === 'news' ? (
        <NewsList
          onAdded={() => {
            // 붙여넣은 기사를 서재에 담았으니 내 서재로 가서 보여 준다
            setLibRev((n) => n + 1)
            go('library', 'mine')
          }}
        />
      ) : lib === 'topics' ? (
        <TopicList
          onAdded={() => {
            setLibRev((n) => n + 1)
            go('library', 'mine')
          }}
        />
      ) : lib === 'design' ? (
        <DesignList
          onAdded={() => {
            // 붙여넣은 기사를 서재에 담았으니 내 서재로 가서 보여 준다
            setLibRev((n) => n + 1)
            go('library', 'mine')
          }}
        />
      ) : (
        <Library key={libRev} onOpen={(id) => onOpen(id)} />
      )}

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => undefined} />}
    </div>
  )
}
