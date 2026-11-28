import { useEffect, useState } from 'react'
import { Bookmark, BookOpen, ChevronDown, Settings } from 'lucide-react'
import { countWords } from '../lib/db'
import type { WordLoc } from '../lib/types'
import FreeBooks from './FreeBooks'
import Library from './Library'
import NewsList from './NewsList'
import Vocab from './Vocab'
import SettingsDialog from './SettingsDialog'

type Tab = 'library' | 'words'
/** 서재 안의 화면: 내 서재 · 무료 PDF · 영어 뉴스 */
type Lib = 'mine' | 'free' | 'news'

function tabFromHash(): Tab {
  return location.hash === '#/words' ? 'words' : 'library'
}
function libFromHash(): Lib {
  return location.hash === '#/free' ? 'free' : location.hash === '#/news' ? 'news' : 'mine'
}
const LIB_TITLE: Record<Lib, string> = { mine: '내 서재', free: '무료 PDF', news: '영어 뉴스' }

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

  const hashFor = (t: Tab, l: Lib) => (t === 'words' ? '#/words' : l === 'free' ? '#/free' : l === 'news' ? '#/news' : location.pathname + location.search)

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

  // 플래너의 색인 탭처럼: 활성 탭은 겉틀(짙은 청록)과 이어지고, 나머지는 바랜 푸른 회색
  const tabCls = (on: boolean) =>
    `flex items-center gap-1 whitespace-nowrap rounded-t-xl px-4 pb-2 pt-2.5 text-[15px] font-bold ${on ? 'bg-forest text-white' : 'bg-tab text-forest active:brightness-95'}`

  const tabBtn = (t: Tab, label: string, icon: React.ReactNode, badge?: number | null) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)} className={tabCls(tab === t)}>
      {icon}
      <span>{label}</span>
      {badge ? <span className={`rounded-full px-1.5 text-xs font-bold ${tab === t ? 'bg-white text-forest' : 'bg-forest text-white'}`}>{badge}</span> : null}
    </button>
  )

  return (
    <div className="mx-auto min-h-full max-w-xl px-2 pb-16" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
      <div className="flex items-end justify-between pl-3 pr-1">
        <div role="tablist" className="flex min-w-0 items-end gap-1">
          <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'library'}
              aria-haspopup="menu"
              aria-expanded={menu}
              data-testid="lib-tab"
              onClick={() => (tab === 'library' ? setMenu((m) => !m) : go('library'))}
              className={tabCls(tab === 'library')}
            >
              <BookOpen size={18} />
              <span>서재</span>
              <ChevronDown size={15} className={`transition-transform ${menu ? 'rotate-180' : ''}`} />
            </button>
            {menu && (
              <ul role="menu" data-testid="lib-menu" className="absolute left-0 top-full z-30 mt-2 w-48 overflow-hidden rounded-2xl border-2 border-forest bg-paper py-1 shadow-xl">
                {(['mine', 'free', 'news'] as const).map((l) => (
                  <li key={l} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => go('library', l)}
                      className={`block w-full px-5 py-3.5 text-left text-[17px] font-bold active:bg-forest-soft ${tab === 'library' && lib === l ? 'text-forest' : 'text-ink'}`}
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
          className="mb-1 rounded-full bg-tab p-2 text-forest active:brightness-95"
        >
          <Settings size={20} />
        </button>
      </div>

      {/* 수첩 겉틀 + 점 격자 종이 */}
      <div className="rounded-3xl rounded-tl-md bg-forest p-1.5 shadow-[0_8px_20px_rgba(30,60,80,0.25)]">
        <div className="dots min-h-[62vh] rounded-[20px] bg-paper px-3.5 pb-8 pt-5">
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
      ) : (
        <Library key={libRev} onOpen={(id) => onOpen(id)} />
      )}
        </div>
      </div>

      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => undefined} />}
    </div>
  )
}
