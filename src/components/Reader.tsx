import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, RotateCcw, Bookmark, Youtube, BookmarkCheck, Check, Headphones, Pause, Play, SkipBack, SkipForward, ChevronLeft, ChevronRight, Copy, Eraser, Highlighter, Minus, NotebookPen, Plus, Settings, Sparkles, X } from 'lucide-react'
import { ANSWERS_EVENT, deleteNote, getBook, getFile, getImages, getText, listAnswers, listNotes, patchBook, putNote, saveFile, saveText } from '../lib/db'
import { getPending } from '../lib/askAi'
import type { AiAnswer, BookMeta, ImagePage, Note, NoteColor, Paragraph, PostitColor, WordLoc } from '../lib/types'
import { findPhrasal, matchSelection, type PhrasalMatch } from '../lib/phrasal'
import { FIT_STEP, FONT_LEVELS, FONT_PX, FS_MAX, READ_THEMES, getReadPrefs, saveReadPrefs } from '../lib/settings'
import { newId, paraText } from '../lib/util'
import { sentenceWithIndex, wordAtPoint, type TappedWord } from '../lib/wordAt'
import ImageView from './ImageView'
import PdfView from './PdfView'
import NoteSheet from './NoteSheet'
import AnswerSheet from './AnswerSheet'
import AnswersPanel from './AnswersPanel'
import { COLOR_CLS, COLOR_KO, POSTIT, postitOf } from '../lib/noteColors'
import WordCard from './WordCard'
import ListenSheet from './ListenSheet'
import VideoPanel from './VideoPanel'
import VideoSheet, { videoPreset } from './VideoSheet'
import { mediaKind } from '../lib/media'
import Dialog from './Dialog'
import { buildSentences, listenSupported, speakSentence, stopSpeaking } from '../lib/listen'
import { alignWords, cueSentences, needsCueSentences, sentenceAt, sentenceEnd, sentenceTimes } from '../lib/cueSync'
import { onVideoTime, sendVideo } from '../lib/videoBridge'
import { canBrowse, canTranscribe, isNative, openNativeBrowser, transcribeAudio } from '../lib/nativeBridge'
import PasteArticleDialog from './PasteArticleDialog'
import SettingsDialog from './SettingsDialog'

const PX = 22 // 좌우 여백
const PY = 18 // 위아래 여백
const MAX_COL = 680 // 한 칸(한 쪽)의 최대 너비: 이보다 넓으면 한 줄이 너무 길어져 읽기 힘들다
const SPREAD_MIN = 820 // 이 폭 이상의 가로 화면이면 두 쪽 펼침

const ZOOM_KEY = 'reader-pdf-zoom'
const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3]

function readZoom(): number {
  try {
    const v = Number(localStorage.getItem(ZOOM_KEY))
    if (ZOOMS.includes(v)) return v
  } catch {
    /* 기본값 */
  }
  return 1
}

type Mode = 'orig' | 'reflow'
const TWOUP_KEY = 'er-two-up'
function readTwoUp(): boolean {
  try {
    return localStorage.getItem(TWOUP_KEY) !== '0' // 기본은 켜짐
  } catch {
    return true
  }
}
/** 가로로 넓은 화면(태블릿 가로 등)인지: 폭 820px 이상 + 가로 방향 */
function useWideLandscape(): boolean {
  const q = '(orientation: landscape) and (min-width: 820px)'
  const [v, setV] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setV(m.matches)
    m.addEventListener('change', on)
    on()
    return () => m.removeEventListener('change', on)
  }, [])
  return v
}
interface NoteBox {
  key: string
  id: string
  color: string
  text: string
  l: number
  t: number
  w: number
  h: number
}
const HL_BG: Record<string, string> = { yellow: 'bg-yellow-300/70', green: 'bg-green-300/70', pink: 'bg-pink-300/70', blue: 'bg-blue-300/70' }
type Tool = 'hl' | 'memo' | 'erase' | 'copy' | 'mark' | null
type PenColor = 'yellow' | 'green' | 'pink' | 'blue'
const PEN_KEY = 'er-pen-color'
function readPenColor(): PenColor {
  try {
    const v = localStorage.getItem(PEN_KEY)
    if (v === 'yellow' || v === 'green' || v === 'pink' || v === 'blue') return v
  } catch {
    /* 기본값 */
  }
  return 'yellow'
}
/** 본문에서 고른 글 한 토막(한 문단 안) */
interface Piece {
  para: number
  start: number
  end: number
  text: string
}
interface CaretPos {
  node: Text
  offset: number
}
interface Rect4 {
  top: number
  bottom: number
  left: number
  right: number
}
const PICK_COLORS = ['yellow', 'green', 'pink', 'blue'] as const

/** BBC 러닝 잉글리시의 영상 편 글(영상이 BBC 재생기 안에 있어 앱에 담지 못하는 곳) */
function bbcVideoPage(url: string | undefined): boolean {
  return !!url && /^https:\/\/(www\.)?bbc\.(co\.uk|com)\/learningenglish\//i.test(url)
}

export default function Reader({ bookId, at, onClose, onOpen }: { bookId: string; at?: WordLoc; onClose: () => void; onOpen?: (id: string) => void }) {
  const [meta, setMeta] = useState<BookMeta | null>(null)
  const [paras, setParas] = useState<Paragraph[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [prefs, setPrefs] = useState(getReadPrefs)
  const [notes, setNotes] = useState<Note[]>([])
  const [markers, setMarkers] = useState<{ id: string; left: number; top: number; postit: PostitColor }[]>([]) // 메모가 있는 글 끝의 작은 표시(포스트잇 색)
  const [answers, setAnswers] = useState<AiAnswer[]>([]) // 이 책에서 AI에게 물어 받아 둔 답
  const [ansMarks, setAnsMarks] = useState<{ ids: string; left: number; top: number }[]>([]) // 답이 있는 문장 끝의 작은 표시
  const [ansOpen, setAnsOpen] = useState<string[] | null>(null) // 표시를 눌러 보고 있는 답들
  const [showAnswers, setShowAnswers] = useState(false) // AI 답 모아보기
  const [boxes, setBoxes] = useState<NoteBox[]>([]) // 칠한 글 뒤에 깔리는 색 상자
  const [pendBoxes, setPendBoxes] = useState<NoteBox[]>([]) // 지금 고르는 글의 표시
  const [tool, setTool] = useState<Tool>(null) // 본문에서 쓰는 도구: 형광펜 · 메모 · 지우개(끌거나 톡 눌러 고른다)
  const [penColor, setPenColor] = useState<PenColor>(readPenColor)
  const [palette, setPalette] = useState<{ left: number; top: number; caret: number } | null>(null) // 형광펜 아이콘 아래 색 고르기
  const [markLine, setMarkLine] = useState<{ l: number; t: number; w: number; h: number; page: number } | null>(null) // 「여기까지 읽음」 표시의 자리
  // 듣기(기기 음성으로 읽어 주기)
  const [listenOn, setListenOn] = useState(false) // 아래 재생 바가 열려 있음
  const [playing, setPlaying] = useState(false)
  const [sIdx, setSIdx] = useState(0) // 지금 읽는(또는 멈춘) 문장
  const [lRate, setLRate] = useState(() => {
    try {
      const v = Number(localStorage.getItem('er-listen-rate'))
      return v >= 0.5 && v <= 2 ? v : 1
    } catch {
      return 1
    }
  })
  const [lVoice, setLVoice] = useState(() => {
    try {
      return localStorage.getItem('er-listen-voice') || ''
    } catch {
      return ''
    }
  })
  const [lTurn, setLTurn] = useState(() => {
    try {
      return localStorage.getItem('er-listen-turn') !== '0'
    } catch {
      return true
    }
  })
  const [sleepMin, setSleepMin] = useState(0)
  // 섀도잉: 영상으로 들을 때 한 문장이 끝나면 멈추고, 따라 말할 시간을 준 뒤 다음 문장으로
  const [shadow, setShadow] = useState(() => {
    try {
      return localStorage.getItem('er-shadow') === '1'
    } catch {
      return false
    }
  })
  // 섀도잉에서 따라 말할 시간: 문장 길이의 몇 배(0이면 내가 「다음 문장」을 누를 때까지)
  const [shadowMul, setShadowMul] = useState(() => {
    try {
      const v = Number(localStorage.getItem('er-shadow-wait') ?? '1.5')
      return [0, 1, 1.5, 2].includes(v) ? v : 1.5
    } catch {
      return 1.5
    }
  })
  const [shadowWait, setShadowWait] = useState(false) // 따라 말하는 중(영상이 멈춰 있음)
  const shadowTimer = useRef(0)
  const [shadowEnd, setShadowEnd] = useState(0) // 따라 말할 시간이 끝나는 때(남은 초를 보여 준다). 0이면 누를 때까지
  const [shadowSpan, setShadowSpan] = useState(1) // 따라 말할 시간 전체(막대가 줄어드는 비율)
  const [shadowNow, setShadowNow] = useState(0)
  // (아이폰 · 아이패드 앱) 섀도잉 녹음: 따라 말하는 동안 녹음 → 바로 한 번 들려줌 → 다음 문장으로 가면 지운다(저장 안 함)
  const canRec = !!(window as unknown as { webkit?: { messageHandlers?: { voice?: unknown } } }).webkit?.messageHandlers?.voice
  const [recOn, setRecOn] = useState(() => {
    try {
      return localStorage.getItem('er-shadow-rec') !== '0'
    } catch {
      return true
    }
  })
  const [vRec, setVRec] = useState<null | 'rec' | 'mine' | 'done'>(null) // 녹음 중 · 내 목소리 듣는 중 · 다 들음
  const vRecRef = useRef(vRec)
  vRecRef.current = vRec
  const [heldNext, setHeldNext] = useState(false) // 섀도잉 기다림 중에 멈췄다: ▶는 다음 문장부터
  const voiceCmd = (cmd: 'start' | 'stop' | 'play' | 'clear') =>
    (window as unknown as { webkit: { messageHandlers: { voice: { postMessage: (m: unknown) => void } } } }).webkit.messageHandlers.voice.postMessage({ cmd })
  useEffect(() => {
    if (!shadowWait) return
    setShadowNow(Date.now())
    const t = window.setInterval(() => setShadowNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [shadowWait])
  const [vLive, setVLive] = useState<number | null>(null) // 영상 크기를 끌어 조절하는 중의 높이
  const [vSheet, setVSheet] = useState(false) // 영상 설정
  // BBC 러닝 잉글리시 글: 영상은 BBC 재생기 밖으로 못 가져오므로, 같은 영상을 유튜브에서 찾아 새 책(영상 + 대본)으로 담게 돕는다
  const [ytPaste, setYtPaste] = useState<{ page?: { url: string; html: string } } | null>(null)
  // (아이폰 앱) 대본 시각이 없는 기사 오디오(VOA 등): 기기 음성 인식으로 한 번 들어 문장마다 시각을 찾는다
  const [tState, setTState] = useState<{ p: number } | { error: string } | null>(null)
  const tJob = useRef<{ cancel: () => void } | null>(null)
  useEffect(() => () => tJob.current?.cancel(), [])
  const [lSheet, setLSheet] = useState(false)
  const [lTip, setLTip] = useState(false) // 처음 쓸 때 안내
  const [listenBoxes, setListenBoxes] = useState<{ key: string; l: number; t: number; w: number; h: number }[]>([]) // 읽는 문장 표시
  const [dimBoxes, setDimBoxes] = useState<{ key: string; l: number; t: number; w: number; h: number }[]>([]) // 이미 읽은 문장 흐리기
  const saveVideo = (patch: Partial<BookMeta>) => {
    setMeta((m) => (m ? { ...m, ...patch } : m))
    if (metaRef.current) metaRef.current = { ...metaRef.current, ...patch }
    void patchBook(bookId, patch)
  }
  const sleepAtRef = useRef(0)
  const autoPageRef = useRef(false) // 듣기가 쪽을 넘긴 것(직접 넘긴 것과 구분)
  const [toolMenu, setToolMenu] = useState(false) // 위쪽 「도구」 메뉴(형광펜 · 메모 · 지우개 · 복사)
  const [markMenu, setMarkMenu] = useState(false) // 읽은 곳 표시 메뉴(가기 · 다시 표시 · 지우기)
  const [toast, setToast] = useState('') // 「복사했어요」 같은 잠깐 뜨는 알림
  const [copyFail, setCopyFail] = useState(false) // 자동 복사가 막혀 눌러서 복사해야 할 때
  const [hint, setHint] = useState('') // 도구를 켠 직후 잠깐만 보이는 안내
  const annotMode = tool !== null
  const [pending, setPending] = useState<Piece[] | null>(null) // 지금 골라 둔 글
  const [listenHere, setListenHere] = useState<number | null>(null) // 듣기 중 누른 단어의 문장(뜻 카드의 「이 문장부터 듣기」)
  const [lookupSel, setLookupSel] = useState(false) // 손가락으로 구절을 끌어 고르는 중(놓으면 뜻 카드) — 아래 도구줄을 띄우지 않는다
  const [sheet, setSheet] = useState<({ note: Note } | { pieces: Piece[]; memo?: boolean }) & { rect: Rect4 } | null>(null)
  const [fsOpen, setFsOpen] = useState(false) // 글자 크기 고르는 창
  const [previewLevel, setPreviewLevel] = useState<number | null>(null) // 고르는 중인 단계(적용 전에도 화면에 바로 보인다)
  const theme = READ_THEMES[prefs.theme]
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [ready, setReady] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [settingsRev, setSettingsRev] = useState(0)
  const [drag, setDrag] = useState<number | null>(null)
  // 원본 PDF 보기
  const [mode, setMode] = useState<Mode>('reflow')
  const [fileBuf, setFileBuf] = useState<ArrayBuffer | null>(null)
  const [imgPages, setImgPages] = useState<ImagePage[] | null>(null)
  const [pdfPage, setPdfPage] = useState(0)
  const [pdfTotal, setPdfTotal] = useState(0)
  const [pdfError, setPdfError] = useState('')
  const [zoom, setZoom] = useState(readZoom)
  const [twoUp, setTwoUp] = useState(readTwoUp)
  const wideLand = useWideLandscape()
  const spread = mode === 'orig' && wideLand && twoUp // 원본 보기에서 한 화면에 두 쪽
  const [jump, setJump] = useState<{ page: number; n: number } | null>(null)
  const [initialPdfPage, setInitialPdfPage] = useState(0)
  const [sel, setSel] = useState<(TappedWord & { selection?: boolean; place: 'top' | 'bottom'; maxHeight: number; loc?: WordLoc; phrase?: PhrasalMatch | null; box: { l: number; t: number; w: number; h: number }[] }) | null>(null)

  const viewRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef(0)
  const sigRef = useRef('')
  const metaRef = useRef<BookMeta | null>(null)
  const pointer = useRef<{ x: number; y: number; t: number; id: number; maxMove: number; pick: boolean; lookup?: boolean; decided?: boolean } | null>(null)
  const lpRef = useRef(0) // 길게 누르기 판정 타이머(구절 고르기)
  const piecesRef = useRef<Piece[] | null>(null) // 끌어서 고르는 중인 글(마지막 상태)
  const pickAnchor = useRef<CaretPos | null>(null) // 펜으로 글자를 고르기 시작한 자리

  const H = Math.max(0, size.h - PY * 2)
  const G = PX * 2
  // 화면 방향 · 크기에 맞춘 보기: 폰 세로 = 한 칸 / 가로로 넓은 화면(태블릿 가로 등) = 책처럼 두 쪽 펼침 / 세로로 넓은 화면 = 한 칸을 읽기 편한 폭으로 가운데에
  const cols = size.w >= SPREAD_MIN && size.w > size.h * 1.15 ? 2 : 1
  const W = Math.max(0, Math.min(size.w - PX * 2, cols === 2 ? MAX_COL * 2 + G : MAX_COL)) // 글 영역 전체 폭(한 화면)
  const colW = cols === 2 ? Math.max(0, (W - G) / 2) : W // 한 칸의 폭
  const sideX = Math.max(PX, (size.w - W) / 2) // 글 영역의 왼쪽 위치(가운데 맞춤)
  const step = W + G

  // 원본 줄바꿈을 유지할 때: 거의 모든 줄(상위 95%)이 한 줄에 들어가도록 글자 크기를 줄 길이에 맞춘다(정한 크기가 상한)
  const maxEm = useMemo(() => {
    const lines: string[] = []
    for (const p of paras ?? []) if (!p.h && p.t?.includes('\n')) for (const l of p.t.split('\n')) if (l.length > 3) lines.push(l)
    if (lines.length < 5) return 0
    const stride = Math.max(1, Math.floor(lines.length / 1500))
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return 0
    ctx.font = "100px Georgia, 'Iowan Old Style', 'Times New Roman', serif"
    const ws: number[] = []
    for (let i = 0; i < lines.length; i += stride) ws.push(ctx.measureText(lines[i]).width / 100)
    ws.sort((a, b) => a - b)
    return ws[Math.min(ws.length - 1, Math.floor(ws.length * 0.95))]
  }, [paras])
  const fitOn = prefs.keepLines && prefs.fitLines && maxEm > 0 && W > 0
  const fitBase = fitOn ? Math.max(11, Math.min(22, Math.floor((colW - 2) / (maxEm * 1.02)))) : 0
  // 글자 크기 3단계. 줄 길이에 맞춤이면 「작게」 = 원본의 한 줄이 꺾이지 않는 크기, 보통 · 크게는 거기서 조금씩 키움
  const level = previewLevel ?? prefs.fontLevel ?? (fitOn ? 0 : 1)
  const fs = Math.min(FS_MAX, fitOn ? fitBase + level * FIT_STEP : FONT_PX[level])
  const videoOn = !!meta?.videoUrl && !meta.videoOff && mode === 'reflow' // 같이 보는 영상이 있고 켜져 있음
  const videoH = vLive ?? meta?.videoH ?? videoPreset(0.5625)
  const mediaAudio = mediaKind(meta?.videoUrl) === 'audio' // 오디오 파일이면 위쪽 얇은 재생 막대(가로 화면에서도 좌우로 나누지 않는다)
  const sideVideo = wideLand && !mediaAudio
  const texts = useMemo(() => (paras ?? []).map((p) => paraText(p.t, prefs.keepLines)), [paras, prefs.keepLines])
  // (아이폰 앱) 유튜브 대본으로 만든 책: 본문 단어마다 영상 시각을 붙인다
  const cueWords = useMemo(
    () =>
      // 다룰 수 있는 영상: 영상 · 오디오 파일(TED mp4 · VOA mp3 등, 웹 · 앱 모두) · 유튜브(아이폰 앱의 중계 페이지)
      meta?.cues?.length && (mediaKind(meta.videoUrl) !== 'embed' || (isNative() && /youtube(-nocookie)?\.com\/embed\//.test(meta.videoUrl ?? ''))) ? alignWords(texts, meta.cues) : null,
    [texts, meta?.cues, meta?.videoUrl],
  )
  const sentences = useMemo(() => {
    const base = buildSentences(texts)
    // 자동 자막처럼 문장 부호가 없으면 대본 줄 경계로 나눈다(한 문장이 너무 길면 따라 말하기 어렵다)
    return cueWords?.length && needsCueSentences(base) ? cueSentences(texts, cueWords) : base
  }, [texts, cueWords]) // 듣기용 문장 목록
  const sTimes = useMemo(() => (cueWords?.length ? sentenceTimes(sentences, cueWords) : null), [sentences, cueWords])
  const vListen = !!sTimes && videoOn // 기기 목소리 대신 영상 · 오디오로 듣는다
  // 영상 소식을 받는 곳에서 늘 최신 값을 보도록
  const live = useRef({ listenOn: false, sIdx: 0, shadow: false, shadowWait: false, playing: false, vListen: false, rate: 1, sTimes: null as number[] | null, mode: 'reflow' as string, shadowMul: 1.5 })
  const vGuard = useRef(0) // 문장 자리로 옮긴 직후 잠깐은 옛 시각 소식을 무시한다
  // 영상을 이 문장 자리로 옮겼다: 영상이 그 문장에 닿기 전(늦게 출발해도)엔 앞 문장으로 되돌아가거나 앞 문장에서 섀도잉 멈춤을 하지 않는다
  const vTarget = useRef<{ i: number; at: number; until: number } | null>(null)

  // 책 불러오기
  useEffect(() => {
    let alive = true
    void Promise.all([getBook(bookId), getText(bookId), getFile(bookId).catch(() => undefined), getImages(bookId).catch(() => undefined)]).then(([m, t, f, imgs]) => {
      if (!alive) return
      if (!m || !t) {
        setMissing(true)
        return
      }
      anchorRef.current = m.lastPara
      metaRef.current = m
      setMeta(m)
      setParas(t)
      if (m.kind === 'text') {
        setMode('reflow') // 붙여넣은 글: 원본이 없다
      } else if (m.kind === 'images' && imgs) {
        setImgPages(imgs)
        setMode(m.mode ?? 'orig') // 사진 책: 사진 그대로 보기가 기본
      } else if (f) {
        setFileBuf(f)
        setMode(m.mode ?? 'orig') // 원본이 있으면 원본으로 열기
      } else {
        setMode(m.mode === 'orig' ? 'orig' : 'reflow') // 원본을 쓰던 책인데 파일이 없으면 다시 연결하도록 안내
      }
      setPdfPage(m.pdfPage ?? 0)
      setInitialPdfPage(m.pdfPage ?? 0)
      // 단어장의 「원문 보기」로 열린 경우: 단어를 눌렀던 자리로
      if (at?.mode === 'orig' && m.kind !== 'text') {
        setMode('orig')
        setPdfPage(at.page)
        setInitialPdfPage(at.page)
      } else if (at?.mode === 'reflow' || m.kind === 'text') {
        setMode('reflow')
        if (at?.mode === 'reflow') {
          anchorRef.current = at.para
          metaRef.current = { ...m, lastSig: undefined }
        } // 예전 쪽 번호가 아니라 문단 위치로 찾아가도록
      }
    })
    return () => {
      alive = false
    }
  }, [bookId, at])

  // 읽기 영역 크기 감시
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [meta, mode])

  // 쪽 나누기: 글 · 화면 · 글자 크기가 바뀔 때마다 다시 센다. 읽던 자리(문단)로 돌아온다.
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!strip || !paras || W < 50 || H < 50) return
    const total = Math.max(1, Math.ceil((strip.scrollWidth - 2) / step)) // 마지막 펼침면에 한 칸만 차 있어도 한 쪽으로 센다
    setPageCount(total)
    const sig = `${W}x${H}@${fs}`
    sigRef.current = sig
    const m = metaRef.current
    let p = 0
    if (!ready && m?.lastSig === sig) {
      p = Math.min(total - 1, m.lastPage)
    } else {
      const el = strip.querySelector<HTMLElement>(`[data-i="${anchorRef.current}"]`)
      if (el) p = Math.min(total - 1, Math.max(0, Math.floor((el.offsetLeft + 1) / step)))
    }
    setPage(p)
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paras, W, H, fs, mode])

  // 지금 쪽의 첫 문단을 기억하고, 읽던 자리를 저장한다.
  useEffect(() => {
    if (mode !== 'reflow' || !ready || !paras) return
    const strip = stripRef.current
    if (strip) {
      // 이 쪽에서 처음 시작하는 문단(없으면 앞 쪽에서 이어지는 문단). 칠한 글 · 표시 같은 겹침 요소는 세지 않고 문단(data-i)만 본다
      let found = 0
      for (const el of strip.querySelectorAll<HTMLElement>('[data-i]')) {
        const start = Math.floor((el.offsetLeft + 1) / step)
        found = Number(el.dataset.i)
        if (start >= page) break
      }
      anchorRef.current = found
    }
    const t = window.setTimeout(() => {
      void patchBook(bookId, {
        lastPage: page,
        lastPara: anchorRef.current,
        lastSig: sigRef.current,
        pageCount,
        pageCountExact: true,
        updatedAt: Date.now(),
      })
    }, 400)
    return () => window.clearTimeout(t)
  }, [page, pageCount, ready, paras, bookId, step, mode])

  // 원본 보기: 읽던 쪽 저장
  useEffect(() => {
    if (mode !== 'orig' || !pdfTotal) return
    const t = window.setTimeout(() => {
      void patchBook(bookId, { mode: 'orig', pdfPage, pdfPages: pdfTotal, updatedAt: Date.now() })
    }, 400)
    return () => window.clearTimeout(t)
  }, [mode, pdfPage, pdfTotal, bookId])

  useEffect(() => {
    setSel(null)
  }, [page, fs, W, H])

  const goTo = useCallback(
    (p: number) => setPage((cur) => Math.max(0, Math.min(pageCount - 1, Number.isFinite(p) ? p : cur))),
    [pageCount],
  )

  // ---- 듣기: 부수 동작 ---------------------------------------------------------------------------------
  // 읽는 문장이 다음 쪽으로 넘어가면 쪽을 따라 넘긴다(자동 넘김을 끄면 이 쪽 끝에서 멈춘다)
  useEffect(() => {
    if (!listenOn) return
    const pg = pageOfSentence(sIdx)
    if (pg === null || pg === page) return
    if (lTurn) {
      autoPageRef.current = true
      setPage(Math.max(0, Math.min(pageCount - 1, pg)))
    } else if (playing) {
      pauseListen()
      showToast('이 쪽 끝까지 읽었어요')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sIdx, listenOn])
  // 직접 쪽을 넘기면 그 쪽의 첫 문장부터
  useEffect(() => {
    if (!listenOn) return
    if (autoPageRef.current) {
      autoPageRef.current = false
      return
    }
    const i = firstSentenceOnPage(page)
    if (i >= 0 && i !== sIdx) {
      if (playing) playFrom(i)
      else setSIdx(i)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])
  // 잠자기 타이머
  useEffect(() => {
    if (!listenOn || !sleepMin) return
    const t = window.setInterval(() => {
      if (Date.now() >= sleepAtRef.current) {
        pauseListen()
        setSleepMin(0)
        showToast('잠자기 타이머로 멈췄어요')
      }
    }, 1000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenOn, sleepMin])
  // 화면을 가리거나 책을 닫으면 멈춘다(아이폰은 어차피 멈춘다)
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) pauseListen()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      stopSpeaking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (mode !== 'reflow' && listenOn) stopListen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])
  // 글이 달라지면(줄바꿈 보기 전환 등) 문장 번호가 어긋나므로 멈춘다
  useEffect(() => {
    if (listenOn) stopListen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentences])
  // 읽는 문장 · 이미 읽은 문장의 자리
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!listenOn || !strip || mode !== 'reflow' || !ready) {
      setListenBoxes([])
      setDimBoxes([])
      return
    }
    const base = strip.getBoundingClientRect()
    const rectsOf = (i: number) => {
      const sn = sentences[i]
      const node = sn ? strip.querySelector(`[data-i="${sn.para}"]`)?.firstChild : null
      if (!sn || !node || node.nodeType !== Node.TEXT_NODE) return []
      const n = node as Text
      const rg = document.createRange()
      rg.setStart(n, Math.min(sn.start, n.data.length))
      rg.setEnd(n, Math.min(sn.end, n.data.length))
      return Array.from(rg.getClientRects())
        .filter((r) => r.width > 0.5)
        .map((r) => ({ l: r.left - base.left, t: r.top - base.top, w: r.width, h: r.height }))
    }
    const onPage = (b: { l: number }) => b.l >= page * step - 2 && b.l < (page + 1) * step
    setListenBoxes(rectsOf(sIdx).filter(onPage).map((b, k) => ({ key: `ls-${k}`, ...b })))
    const dims: { key: string; l: number; t: number; w: number; h: number }[] = []
    for (let i = sIdx - 1; i >= 0 && i > sIdx - 60; i--) {
      const rs = rectsOf(i)
      if (!rs.length) break
      const here = rs.filter(onPage)
      if (!here.length) break // 앞 쪽 문장에 닿으면 그만
      here.forEach((b, k) => dims.push({ key: `ld-${i}-${k}`, ...b }))
    }
    setDimBoxes(dims)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenOn, sIdx, page, ready, W, H, fs, sentences, mode])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const next = e.key === 'ArrowRight' || e.key === 'PageDown'
      const prev = e.key === 'ArrowLeft' || e.key === 'PageUp'
      if (!next && !prev) return
      if (mode === 'orig') goPdf(pdfPage + (next ? 1 : -1))
      else goTo(page + (next ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo, page, mode, pdfPage, pdfTotal])

  const goPdf = (p: number) => {
    if (!pdfTotal) return
    const next = Math.max(0, Math.min(pdfTotal - 1, p))
    setPdfPage(next)
    setJump((j) => ({ page: next, n: (j?.n ?? 0) + 1 }))
  }

  const changeZoom = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom)
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]
    setZoom(next)
    setSel(null)
    try {
      localStorage.setItem(ZOOM_KEY, String(next))
    } catch {
      /* 무시 */
    }
  }

  const switchMode = () => {
    const next: Mode = mode === 'orig' ? 'reflow' : 'orig'
    setSel(null)
    setMode(next)
    void patchBook(bookId, { mode: next })
  }

  const attachFile = async (file: File) => {
    setPdfError('')
    try {
      const buf = await file.arrayBuffer()
      await saveFile(bookId, buf)
      await patchBook(bookId, { hasFile: true, mode: 'orig' })
      setFileBuf(buf)
      setMode('orig')
    } catch {
      setPdfError('파일을 저장하지 못했어요. 저장 공간이 부족할 수 있어요.')
    }
  }

  // 설정에서 글자 크기 · 테마 · 줄바꿈을 바꾸면 바로 반영
  useEffect(() => {
    setPrefs(getReadPrefs())
  }, [settingsRev])

  // 예전에 만든 PDF 책은 글에 원본 줄바꿈이 없다 → 재배열로 볼 때 원본 PDF에서 한 번 다시 읽어 채운다(문단 구분은 같아서 읽던 자리 · 단어 위치는 그대로)
  const relinedRef = useRef(false)
  useEffect(() => {
    if (relinedRef.current || mode !== 'reflow' || !meta || meta.kind !== 'pdf' || meta.lineBreaks || !fileBuf || !paras) return
    relinedRef.current = true
    let alive = true
    void (async () => {
      try {
        const { extractPdf } = await import('../lib/pdfText')
        const r = await extractPdf(fileBuf.slice(0))
        if (!alive) return
        if (r.paragraphs.length === paras.length) {
          await saveText(bookId, r.paragraphs)
          await patchBook(bookId, { lineBreaks: true })
          setParas(r.paragraphs)
          setMeta((m) => (m ? { ...m, lineBreaks: true } : m))
        }
      } catch {
        /* 다시 읽지 못하면 지금 글 그대로 */
      }
    })()
    return () => {
      alive = false
    }
  }, [mode, meta, fileBuf, paras, bookId])

  // ---- 형광펜 · 메모 -------------------------------------------------------------------------------
  const reloadNotes = useCallback(() => {
    void listNotes(bookId).then(setNotes)
  }, [bookId])
  useEffect(reloadNotes, [reloadNotes])
  useEffect(() => {
    const load = () => void listAnswers(bookId).then(setAnswers)
    load()
    window.addEventListener(ANSWERS_EVENT, load)
    return () => window.removeEventListener(ANSWERS_EVENT, load)
  }, [bookId])

  // 글자 수가 바뀌어도(줄바꿈 유지 설정 등) 칠한 글로 다시 찾는다
  const locate = (text: string, n: { start: number; end: number; text: string }): [number, number] | null => {
    const flat = text.replace(/\n/g, ' ')
    const want = n.text.replace(/\n/g, ' ')
    if (flat.slice(n.start, n.end) === want) return [n.start, n.end]
    const i = flat.indexOf(want)
    return i >= 0 ? [i, i + want.length] : null
  }

  // ---- 본문에서 글자를 끌어 골라 칠하기 ---------------------------------------------------------------
  useEffect(() => {
    if (mode !== 'reflow') setTool(null)
  }, [mode])

  // 고른 글(범위)을 문단별 토막으로 바꾼다
  const piecesFromRange = (r: Range): Piece[] => {
    const strip = stripRef.current
    const out: Piece[] = []
    if (!strip) return out
    strip.querySelectorAll<HTMLElement>('[data-i]').forEach((p) => {
      const node = p.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) return
      const d = (node as Text).data
      if (r.comparePoint(node, d.length) < 0 || r.comparePoint(node, 0) > 0) return
      let a = r.startContainer === node ? r.startOffset : 0
      let b = r.endContainer === node ? r.endOffset : d.length
      while (a < b && /\s/.test(d[a])) a++
      while (b > a && /\s/.test(d[b - 1])) b--
      if (a < b) out.push({ para: Number(p.dataset.i), start: a, end: b, text: d.slice(a, b) })
    })
    return out
  }

  // 화면 좌표 → 본문 글자 자리(문단 사이 빈 곳이면 가까운 문단 끝으로)
  const caretAt = (x: number, y: number): CaretPos | null => {
    const strip = stripRef.current
    if (!strip) return null
    const d = document as unknown as {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
      caretRangeFromPoint?: (x: number, y: number) => Range | null
    }
    let node: Node | null = null
    let offset = 0
    if (d.caretRangeFromPoint) {
      const r = d.caretRangeFromPoint(x, y)
      if (r) ({ startContainer: node, startOffset: offset } = r)
    } else if (d.caretPositionFromPoint) {
      const c = d.caretPositionFromPoint(x, y)
      if (c) ({ offsetNode: node, offset } = c)
    }
    if (!node || !strip.contains(node)) return null
    if (node.nodeType === Node.TEXT_NODE) return { node: node as Text, offset }
    const para = (node as HTMLElement).closest?.('[data-i]') ?? (node as HTMLElement).querySelector?.('[data-i]')
    const t = para?.firstChild
    if (!t || t.nodeType !== Node.TEXT_NODE) return null
    return { node: t as Text, offset: offset > 0 ? (t as Text).data.length : 0 }
  }

  const rectOf = (pieces: { para: number; start: number; end: number }[]): Rect4 => {
    const strip = stripRef.current
    const q = { top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity }
    for (const pc of pieces) {
      const node = strip?.querySelector(`[data-i="${pc.para}"]`)?.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) continue
      const rg = document.createRange()
      rg.setStart(node, Math.min(pc.start, (node as Text).data.length))
      rg.setEnd(node, Math.min(pc.end, (node as Text).data.length))
      for (const r of Array.from(rg.getClientRects())) {
        q.top = Math.min(q.top, r.top)
        q.bottom = Math.max(q.bottom, r.bottom)
        q.left = Math.min(q.left, r.left)
        q.right = Math.max(q.right, r.right)
      }
    }
    return Number.isFinite(q.top) ? q : { top: 120, bottom: 140, left: 40, right: 200 }
  }

  // 쪽이 넘어가면 고르던 글은 취소
  useEffect(() => {
    window.getSelection()?.removeAllRanges()
    setPending(null)
  }, [page])

  // 펜으로 끌 때 브라우저가 따로 글자를 선택하지 못하게
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const stop = (e: Event) => {
      if (pointer.current?.pick) e.preventDefault()
    }
    el.addEventListener('selectstart', stop)
    return () => el.removeEventListener('selectstart', stop)
  }, [mode, paras])

  // 칠한 글 · 고르는 중인 글 · 메모 표시의 자리를 계산한다.
  // 브라우저의 글자 칠하기 기능(CSS Custom Highlight API)은 아이폰 사파리에서 이 책 화면(다단 + 이동)과 맞지 않아 엉뚱한 곳에 칠해져서,
  // 글 위치(getClientRects)를 재서 글 「뒤」에 깔리는 색 상자를 직접 그린다(모든 브라우저에서 같게 보임).
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!strip || !paras || mode !== 'reflow') {
      setMarkers([])
      setAnsMarks([])
      setBoxes([])
      setPendBoxes([])
      setMarkLine(null)
      return
    }
    const base = strip.getBoundingClientRect()
    const textNode = (para: number) => {
      const node = strip.querySelector(`[data-i="${para}"]`)?.firstChild
      return node && node.nodeType === Node.TEXT_NODE ? (node as Text) : null
    }
    const rectsOf = (node: Text, a: number, b: number) => {
      const rg = document.createRange()
      rg.setStart(node, Math.min(a, node.data.length))
      rg.setEnd(node, Math.min(b, node.data.length))
      return Array.from(rg.getClientRects()).filter((r) => r.width > 0.5)
    }
    const marks: { id: string; left: number; top: number; postit: PostitColor }[] = []
    const bx: NoteBox[] = []
    for (const n of notes) {
      const node = textNode(n.para)
      if (!node) continue
      const loc = locate(node.data, n)
      if (!loc) continue
      const rects = rectsOf(node, loc[0], loc[1])
      rects.forEach((r, i) => bx.push({ key: `${n.id}-${i}`, id: n.id, color: n.color, text: n.text, l: r.left - base.left, t: r.top - base.top, w: r.width, h: r.height }))
      const last = rects[rects.length - 1]
      if (n.note && last) marks.push({ id: n.id, left: last.right - base.left - 3, top: last.top - base.top - 11, postit: postitOf(n) })
    }
    // AI 답: 같은 문장에 물은 답은 표시 하나로 묶는다. 메모 표시와 겹치면 옆으로 비킨다
    const am: { ids: string; left: number; top: number }[] = []
    const groups = new Map<string, AiAnswer[]>()
    for (const a of answers) {
      if (a.para === undefined || a.start === undefined || a.end === undefined) continue
      const k = `${a.para}:${a.start}`
      groups.set(k, [...(groups.get(k) ?? []), a])
    }
    for (const list of groups.values()) {
      const a = list[0]
      const node = textNode(a.para as number)
      if (!node) continue
      const loc = locate(node.data, { start: a.start as number, end: a.end as number, text: a.sentence })
      if (!loc) continue
      const rects = rectsOf(node, loc[0], loc[1])
      const last = rects[rects.length - 1]
      if (!last) continue
      let left = last.right - base.left - 3
      const top = last.top - base.top - 11
      while (marks.some((m) => Math.abs(m.left - left) < 16 && Math.abs(m.top - top) < 12) || am.some((m) => Math.abs(m.left - left) < 16 && Math.abs(m.top - top) < 12)) left += 18
      am.push({ ids: list.map((x) => x.id).join(','), left, top })
    }
    const pb: NoteBox[] = []
    for (const pc of pending ?? []) {
      const node = textNode(pc.para)
      if (!node) continue
      rectsOf(node, pc.start, pc.end).forEach((r, i) => pb.push({ key: `pick-${pc.para}-${i}`, id: 'pick', color: 'sel', text: pc.text, l: r.left - base.left, t: r.top - base.top, w: r.width, h: r.height }))
    }
    // 「여기까지 읽음」: 표시한 글자까지의 마지막 줄 부분
    let ml: { l: number; t: number; w: number; h: number; page: number } | null = null
    const rm = meta?.readMark
    if (rm) {
      const node = textNode(rm.para)
      if (node) {
        const rs = rectsOf(node, 0, rm.off)
        const last = rs[rs.length - 1]
        if (last) ml = { l: last.left - base.left, t: last.top - base.top, w: last.width, h: last.height, page: Math.max(0, Math.floor((last.right - base.left - 2) / step)) }
      }
    }
    setMarkers(marks)
    setAnsMarks(am)
    setBoxes(bx)
    setPendBoxes(pb)
    setMarkLine(ml)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, answers, pending, paras, mode, ready, prefs.keepLines, fs, W, H, meta?.readMark])

  // 고른 글과 겹치는 형광펜(지우개용)
  const overlapping = (pieces: Piece[]): Note[] => {
    const strip = stripRef.current
    return notes.filter((n) => {
      const node = strip?.querySelector(`[data-i="${n.para}"]`)?.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) return false
      const loc = locate((node as Text).data, n)
      return !!loc && pieces.some((pc) => pc.para === n.para && pc.start < loc[1] && pc.end > loc[0])
    })
  }

  // 받아 둔 답이 있거나, 보내 놓고 답을 기다리는 질문이 있으면 위쪽에 「AI 답」 단추를 보인다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasAnswers = useMemo(() => answers.length > 0 || getPending()?.bookId === bookId, [answers, bookId, sel, showAnswers])

  // 모아보기에서 「본문에서 보기」: 그 문장이 있는 쪽으로
  const goToAnswer = (a: AiAnswer) => {
    setShowAnswers(false)
    const strip = stripRef.current
    const node = a.para !== undefined ? strip?.querySelector(`[data-i="${a.para}"]`)?.firstChild : null
    if (!strip || !node || node.nodeType !== Node.TEXT_NODE) return
    const t = node as Text
    const loc = locate(t.data, { start: a.start ?? 0, end: a.end ?? 0, text: a.sentence })
    const at = Math.min(loc ? loc[0] : 0, Math.max(0, t.data.length - 1))
    const rg = document.createRange()
    rg.setStart(t, at)
    rg.setEnd(t, Math.min(at + 1, t.data.length))
    const r = rg.getClientRects()[0]
    if (r) goTo(Math.max(0, Math.floor((r.left - strip.getBoundingClientRect().left + 2) / step)))
  }

  // 형광펜만 / 메모만 지우기(나머지는 남김). 둘 다 비면 통째로 삭제
  const clearPart = async (n: Note, part: 'color' | 'note') => {
    const next: Note = { ...n, color: part === 'color' ? 'none' : n.color, note: part === 'note' ? undefined : n.note, updatedAt: Date.now() }
    if (next.color === 'none' && !next.note) await deleteNote(n.id)
    else await putNote(next)
    reloadNotes()
  }

  const eraseSelection = async (pieces: Piece[]) => {
    for (const n of overlapping(pieces)) await clearPart(n, 'color')
    clearPick()
  }

  const clearPick = () => {
    window.getSelection()?.removeAllRanges()
    setPending(null)
    setLookupSel(false)
  }

  const HINTS: Record<Exclude<Tool, null>, string> = {
    hl: '글자를 끌어 칠하세요 · 한 단어는 톡',
    memo: '메모할 글을 끌어 고르세요 · 한 단어는 톡',
    erase: '지울 형광펜 위를 끌거나 톡 누르세요(메모는 그대로 남아요)',
    copy: '복사할 글을 끌어 고르세요 · 톡 누르면 그 문장을 복사해요',
    mark: '여기까지 읽었다면 그 단어를 톡 누르세요',
  }
  const showHint = (t: Exclude<Tool, null>) => {
    setHint(HINTS[t])
    window.setTimeout(() => setHint(''), 3500)
  }
  const exitTool = () => {
    setMarkMenu(false)
    setCopyFail(false)
    clearPick()
    setSheet(null)
    setPalette(null)
    setTool(null)
  }
  const useTool = (t: Exclude<Tool, null>) => {
    if (listenOn) stopListen()
    clearPick()
    setSel(null)
    setFsOpen(false)
    setTool(t)
    showHint(t)
  }
  // 형광펜 아이콘: 켜면서 바로 아래에 색 고르기를 연다(켜진 뒤에 누르면 색 고르기를 열고 닫는다)
  const onHighlighterButton = (e: React.MouseEvent<HTMLButtonElement>) => {
    // 색 고르기는 머리줄의 「도구」 아이콘 바로 아래에 붙인다(메뉴 속 버튼 자리가 아니라 — 메뉴는 닫히면서 사라진다)
    const r = (document.querySelector('[data-testid=tools-open]') ?? e.currentTarget).getBoundingClientRect()
    const cx = r.left + r.width / 2
    const pos = { left: Math.max(8, Math.min(cx - 130, window.innerWidth - 268)), top: r.bottom + 6, caret: cx }
    if (tool === 'hl') {
      setPalette(palette ? null : pos)
      return
    }
    useTool('hl')
    setPalette(pos)
  }
  const onMemoButton = () => {
    setPalette(null)
    if (tool === 'memo') exitTool()
    else useTool('memo')
  }
  const onCopyButton = () => {
    setPalette(null)
    if (tool === 'copy') exitTool()
    else useTool('copy')
  }
  const onEraserButton = () => {
    setPalette(null)
    if (tool === 'erase') exitTool()
    else useTool('erase')
  }
  // 읽은 곳 표시: 저장하고(기기 간 동기화에도 실림) 화면에 바로 반영
  const saveReadMark = (rm: { para: number; off: number } | undefined) => {
    setMeta((m) => (m ? { ...m, readMark: rm } : m))
    if (metaRef.current) metaRef.current = { ...metaRef.current, readMark: rm }
    void patchBook(bookId, { readMark: rm, updatedAt: Date.now() })
  }
  const onMarkButton = () => {
    setPalette(null)
    if (tool === 'mark') exitTool()
    else if (meta?.readMark) setMarkMenu((v) => !v)
    else useTool('mark')
  }
  // ---- 듣기 ---------------------------------------------------------------------------------------------

  /** 문장이 놓인 쪽(글 위치로 잰다) */
  const pageOfSentence = (i: number): number | null => {
    const sn = sentences[i]
    const strip = stripRef.current
    if (!sn || !strip) return null
    const node = strip.querySelector(`[data-i="${sn.para}"]`)?.firstChild
    if (!node || node.nodeType !== Node.TEXT_NODE) return null
    const rg = document.createRange()
    rg.setStart(node, Math.min(sn.start, (node as Text).data.length))
    rg.setEnd(node, Math.min(sn.start + 1, (node as Text).data.length))
    const r = rg.getClientRects()[0] ?? rg.getBoundingClientRect()
    return Math.max(0, Math.floor((r.left - strip.getBoundingClientRect().left + 1) / step))
  }
  /** 그 쪽에서 처음 시작하는 문장(쪽 경계에 걸친 문장은 앞 쪽 것). 문장은 읽는 순서대로 쪽 번호가 커지므로 이진 탐색으로 찾는다 */
  const firstSentenceOnPage = (pg: number): number => {
    let lo = 0
    let hi = sentences.length - 1
    let ans = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const p2 = pageOfSentence(mid)
      if (p2 === null) return -1
      if (p2 >= pg) {
        ans = mid
        hi = mid - 1
      } else lo = mid + 1
    }
    return ans >= 0 && pageOfSentence(ans) === pg ? ans : -1
  }

  const clearShadow = () => {
    window.clearTimeout(shadowTimer.current)
    setShadowWait(false)
    if (vRecRef.current) {
      voiceCmd('clear') // 녹음은 그 문장에서만 쓰고 지운다
      vRecRef.current = null
      setVRec(null)
    }
  }
  const clearShadowRef = useRef(clearShadow)
  clearShadowRef.current = clearShadow
  useEffect(() => () => clearShadowRef.current(), [])
  // 내 목소리를 다 녹음했다(시간이 됐거나 눌러서): 바로 한 번 들려준다
  const finishRec = () => {
    window.clearTimeout(shadowTimer.current)
    setShadowEnd(0)
    setVRec('mine')
    voiceCmd('play')
  }
  const finishRecRef = useRef(finishRec)
  finishRecRef.current = finishRec
  // 한 문장이 끝나 멈췄다: 따라 말할 시간을 준다(녹음을 켰으면 그동안 녹음)
  const beginShadow = (i: number, dur: number, mul: number) => {
    window.clearTimeout(shadowTimer.current)
    const wait = mul > 0 ? (dur * mul + 1) * 1000 : 0
    if (canRec && recOn) {
      const span = wait || 30000 // 「누를 때까지」여도 녹음은 30초까지
      setShadowEnd(mul > 0 ? Date.now() + span : 0)
      setShadowSpan(span)
      setVRec('rec')
      vRecRef.current = 'rec'
      voiceCmd('start')
      shadowTimer.current = window.setTimeout(() => finishRecRef.current(), span)
      return
    }
    if (wait) {
      setShadowEnd(Date.now() + wait)
      setShadowSpan(wait)
      shadowTimer.current = window.setTimeout(() => playFromRef.current(i + 1), wait)
    } else setShadowEnd(0)
  }
  const beginShadowRef = useRef(beginShadow)
  beginShadowRef.current = beginShadow
  const micToast = useRef(false)
  useEffect(() => {
    const w = window as unknown as { __erVoice?: (d: { state?: string; error?: string }) => void }
    w.__erVoice = (d) => {
      if (d.error) {
        if (!micToast.current) {
          micToast.current = true
          showToast(d.error === 'denied' ? '마이크를 허용하지 않아 녹음 없이 해요(아이폰 설정 → 영어 서재 → 마이크)' : '녹음을 시작하지 못했어요. 녹음 없이 해요')
        }
        // 녹음 없이: 남은 시간이 지나면 다음 문장(타이머는 그대로)
        if (vRecRef.current === 'rec') {
          vRecRef.current = 'done'
          setVRec('done')
        }
        return
      }
      if (d.state === 'played' && vRecRef.current === 'mine') {
        vRecRef.current = 'done'
        setVRec('done')
        const L = live.current
        if (L.shadowMul > 0) {
          window.clearTimeout(shadowTimer.current)
          const i = L.sIdx
          shadowTimer.current = window.setTimeout(() => playFromRef.current(i + 1), 600)
        }
      }
    }
    return () => {
      delete w.__erVoice
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const pauseListen = () => {
    stopSpeaking()
    vTarget.current = null
    clearShadow()
    if (vListen) sendVideo({ cmd: 'pause' })
    setPlaying(false)
  }
  // 듣기 · 섀도잉 중에 글을 끌어 고르면 읽기를 멈추고, 아래에 뜻 · 복사 · 메모 줄을 보여 준다
  useEffect(() => {
    if (pending && listenOn && (playing || shadowWait)) pauseListen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])
  const stopListen = () => {
    stopSpeaking()
    clearShadow()
    if (vListen) sendVideo({ cmd: 'pause' })
    setPlaying(false)
    setListenOn(false)
    setLSheet(false)
    sleepAtRef.current = 0
    setSleepMin(0)
  }
  const playFrom = (i: number, rate = lRate, voice = lVoice) => {
    const sn = sentences[i]
    if (!sn) {
      stopListen()
      showToast('끝까지 읽었어요')
      return
    }
    setSIdx(i)
    setPlaying(true)
    setHeldNext(false)
    clearShadow()
    if (vListen && sTimes) {
      // 영상의 그 문장 자리로 가서 재생한다(접혀 있으면 펼친다. 플레이어가 준비되면 바로 이어서)
      if (meta?.videoFold) saveVideo({ videoFold: false })
      vGuard.current = Date.now() + 900
      vTarget.current = { i, at: Math.max(0, sTimes[i] - 0.15), until: Date.now() + 8000 }
      sendVideo({ cmd: 'seek', t: Math.max(0, sTimes[i] - 0.15) })
      sendVideo({ cmd: 'rate', r: rate })
      sendVideo({ cmd: 'play' })
      return
    }
    speakSentence(sn.text, { rate, voiceURI: voice || undefined }, {
      onEnd: () => playFrom(i + 1, rate, voice),
      onError: (why) => {
        setPlaying(false)
        showToast(why)
      },
    })
  }
  const beginListen = () => {
    const i = firstSentenceOnPage(page)
    if (i < 0) {
      showToast('이 쪽에는 읽을 글이 없어요')
      return
    }
    setSel(null)
    setListenOn(true)
    playFrom(i)
  }
  const onListenButton = () => {
    if (!vListen && !listenSupported()) {
      showToast('이 브라우저는 소리 내어 읽기를 지원하지 않아요')
      return
    }
    setPalette(null)
    setMarkMenu(false)
    let seen = false
    try {
      seen = !!localStorage.getItem('er-tip-listen')
    } catch {
      /* 안내는 매번 보인다 */
    }
    if (!seen && !vListen) setLTip(true)
    else beginListen()
  }
  const togglePlay = () => {
    // 섀도잉은 따라 말하는 동안에도 ⏸로 멈춘다(그때 ▶는 다음 문장부터)
    if (playing || shadowWait) {
      const held = shadowWait
      pauseListen()
      setHeldNext(held)
      return
    }
    if (heldNext) {
      playFrom(sIdx + 1)
      return
    }
    const pg = pageOfSentence(sIdx)
    if (pg !== null && pg !== page) {
      autoPageRef.current = true
      setPage(Math.min(pageCount - 1, pg))
    }
    playFrom(sIdx)
  }
  const playFromRef = useRef(playFrom)
  playFromRef.current = playFrom
  live.current = { listenOn, sIdx, shadow, shadowWait, playing, vListen, rate: lRate, sTimes, mode, shadowMul }
  // (아이폰 앱) 영상의 지금 시각 → 지금 문장 강조 · 쪽 따라 넘기기 · 섀도잉 멈춤
  useEffect(() => {
    if (!sTimes) return
    return onVideoTime(({ t, state }) => {
      const L = live.current
      if (!L.vListen || !L.sTimes || L.mode !== 'reflow') return
      const guarded = Date.now() < vGuard.current
      if (state === 1) {
        if (L.shadowWait) {
          // 기다리는 동안 영상을 직접 틀면 섀도잉 기다림(과 녹음)은 그만
          clearShadowRef.current()
        }
        if (!L.listenOn) {
          // 영상을 직접 틀어도 아래 재생 바를 열고 읽는 문장을 따라간다
          setSel(null)
          setListenOn(true)
        }
        if (!L.playing) setPlaying(true)
        if (guarded) return
        const tg = vTarget.current
        if (tg) {
          if (t >= L.sTimes[tg.i] - 0.05 || Date.now() > tg.until || Math.abs(t - tg.at) > 1.5) vTarget.current = null // 닿았거나, 직접 다른 데로 옮겼다
          else return // 아직 출발 전(옮긴 자리는 앞 문장 끝자락): 앞 문장으로 되돌리지 않는다
        }
        if (L.shadow) {
          const end = sentenceEnd(L.sTimes, L.sIdx)
          if (t >= end - 0.12) {
            // 한 문장이 끝났다: 멈추고 따라 말할 시간(문장 길이 × 고른 배수 + 1초)을 준 뒤 다음 문장. 0배는 「다음 문장」을 누를 때까지
            sendVideo({ cmd: 'pause' })
            setPlaying(false)
            setShadowWait(true)
            const i = L.sIdx
            const dur = Math.min(15, Math.max(1.5, end - L.sTimes[i])) / (L.rate || 1)
            beginShadowRef.current(i, dur, L.shadowMul)
            return
          }
        }
        const k = sentenceAt(L.sTimes, t)
        if (k !== L.sIdx) setSIdx(k)
      } else if ((state === 2 || state === 0) && !guarded) {
        if (L.playing) setPlaying(false)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sTimes])
  useEffect(() => () => window.clearTimeout(shadowTimer.current), [])
  const toggleShadow = () => {
    const v = !shadow
    setShadow(v)
    saveListen('er-shadow', v ? '1' : '0')
    if (!v) clearShadow()
    showToast(v ? '섀도잉: 한 문장씩 멈추고 따라 말할 시간을 줘요' : '섀도잉을 껐어요')
  }
  const saveListen = (k: string, v: string) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }

  const choosePen = (c: PenColor) => {
    setPenColor(c)
    try {
      localStorage.setItem(PEN_KEY, c)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
    if (tool !== 'hl') useTool('hl')
    setPalette(null)
  }

  const applyColor = async (color: NoteColor, pieces: Piece[], memo?: string, postit?: PostitColor) => {
    const now = Date.now()
    for (const [i, pc] of pieces.entries()) {
      // 새로 칠하는 자리 안에 통째로 들어가는 (메모 없는) 예전 형광펜은 새 것으로 바꾼다
      for (const n of notes) if (n.para === pc.para && !n.note && n.start >= pc.start && n.end <= pc.end) await deleteNote(n.id)
      await putNote({ id: newId(), bookId, ...pc, color, note: i === 0 && memo ? memo : undefined, postit: i === 0 && memo ? postit : undefined, createdAt: now, updatedAt: now })
    }
    window.getSelection()?.removeAllRanges()
    setPending(null)
    reloadNotes()
  }

  const saveSheet = async (color: NoteColor, text: string, postit: PostitColor) => {
    const sh = sheet
    setSheet(null)
    if (!sh) return
    if ('note' in sh) {
      if (color === 'none' && !text) await deleteNote(sh.note.id)
      else await putNote({ ...sh.note, color, note: text || undefined, postit: text ? postit : undefined, updatedAt: Date.now() })
      reloadNotes()
    } else if (color !== 'none' || text) {
      await applyColor(color, sh.pieces, text, postit)
    }
  }

  // 고른 글을 클립보드로: 문단 사이는 빈 줄, 한 문단 안의 줄바꿈은 공백으로
  const textOf = (pieces: Piece[]) => pieces.map((q) => q.text.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).join('\n\n')
  const writeClipboard = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      /* 아래 예전 방식으로 */
    }
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
      document.body.appendChild(ta)
      ta.select()
      ta.setSelectionRange(0, text.length)
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
  const showToast = (t: string) => {
    setToast(t)
    window.setTimeout(() => setToast(''), 2200)
  }
  const copyPieces = async (pieces: Piece[]) => {
    const text = textOf(pieces)
    if (!text) return
    if (await writeClipboard(text)) {
      setCopyFail(false)
      showToast(`복사했어요 · ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`)
      window.setTimeout(clearPick, 500) // 고른 표시를 잠깐 보여 주고 지운다
    } else {
      // 폰이 바로 복사를 막으면(손가락을 뗀 순간은 허락되지 않는 경우) 아래 「복사」 버튼을 눌러 복사
      setPending(pieces)
      setCopyFail(true)
    }
  }

  // 구절 뜻: 고른 글을 단어 경계로 맞춰(중간 글자에서 시작해도 단어 전체) 그 구절의 뜻 카드를 연다
  const wordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}’'-]/u.test(c)
  const snapWords = (text: string, start: number, end: number): { start: number; end: number } => {
    let a = Math.max(0, Math.min(start, text.length))
    let b = Math.max(a, Math.min(end, text.length))
    while (a > 0 && wordChar(text[a - 1]) && wordChar(text[a])) a--
    while (b < text.length && wordChar(text[b]) && wordChar(text[b - 1])) b++
    // 앞뒤의 공백 · 문장부호는 뺀다
    while (a < b && !wordChar(text[a])) a++
    while (b > a && !wordChar(text[b - 1])) b--
    return { start: a, end: b }
  }
  const snapPieces = (pieces: Piece[]): Piece[] => {
    const strip = stripRef.current
    const out: Piece[] = []
    for (const pc of pieces) {
      const node = strip?.querySelector(`[data-i="${pc.para}"]`)?.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) continue
      const text = (node as Text).data
      const r = snapWords(text, pc.start, pc.end)
      if (r.end > r.start) out.push({ para: pc.para, start: r.start, end: r.end, text: text.slice(r.start, r.end) })
    }
    return out
  }
  const MAX_PHRASE_WORDS = 14
  const lookupPieces = (pieces: Piece[]) => {
    const strip = stripRef.current
    const pc = snapPieces(pieces)[0] // 여러 문단에 걸쳐 골랐으면 첫 문단 부분만
    if (!strip || !pc) return
    const node = strip.querySelector(`[data-i="${pc.para}"]`)?.firstChild
    if (!node || node.nodeType !== Node.TEXT_NODE) return
    const text = (node as Text).data
    const phrase = text.slice(pc.start, pc.end).replace(/\s+/g, ' ').trim()
    if (!phrase) return
    const words = phrase.split(' ').length
    if (words > MAX_PHRASE_WORDS) {
      showToast(`구절은 ${MAX_PHRASE_WORDS}단어까지 찾아볼 수 있어요`)
      return
    }
    const { sentence, index, sentenceStart } = sentenceWithIndex(text, pc.start, pc.end)
    const rg = document.createRange()
    rg.setStart(node, pc.start)
    rg.setEnd(node, pc.end)
    const rects = Array.from(rg.getClientRects()).map((r) => ({ left: r.left, top: r.top, width: r.width, height: r.height }))
    showWord({ word: phrase, sentence, index, sentenceStart, node: node as Text, rects }, words > 1)
  }

  // 끌어서(또는 톡 눌러서) 고른 글에 지금 도구를 바로 쓴다
  const runTool = (pieces: Piece[]) => {
    if (tool === 'copy') void copyPieces(pieces)
    else if (tool === 'hl') void applyColor(penColor, pieces)
    else if (tool === 'erase') void eraseSelection(pieces)
    else if (tool === 'mark') {
      const pc = pieces[pieces.length - 1] // 끌어서 골랐으면 고른 글의 끝까지 읽은 것으로
      if (pc) {
        saveReadMark({ para: pc.para, off: pc.end })
        showToast('여기까지 읽은 곳으로 표시했어요')
      }
      exitTool()
    } else if (tool === 'memo') {
      setPending(pieces)
      setSheet({ pieces, rect: rectOf(pieces), memo: true })
    }
  }

  // 누른 자리에 칠해 둔 글이 있으면 그 노트(여러 개면 가장 짧은 것)
  const noteAtPoint = (x: number, y: number): Note | null => {
    const strip = stripRef.current
    if (!strip) return null
    let best: Note | null = null
    let bestLen = Infinity
    for (const n of notes) {
      const node = strip.querySelector(`[data-i="${n.para}"]`)?.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) continue
      const loc = locate((node as Text).data, n)
      if (!loc) continue
      const rg = document.createRange()
      rg.setStart(node, loc[0])
      rg.setEnd(node, loc[1])
      const hit = Array.from(rg.getClientRects()).some((q) => x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1)
      if (hit && loc[1] - loc[0] < bestLen) {
        best = n
        bestLen = loc[1] - loc[0]
      }
    }
    return best
  }

  // 누른 단어 → 뜻 카드(누른 단어를 가리지 않게 위 · 아래 중 넓은 쪽에, 그 공간만큼)
  const showWord = (hit: TappedWord, selection = false) => {
    // 뜻을 볼 때는 읽기를 멈춘다(섀도잉으로 따라 말하는 중이면 그 기다림도 멈춰, 뜻을 보는 사이 다음 문장이 나오지 않게)
    if (listenOn && (playing || shadowWait)) pauseListen()
    // 처음 한 번만: 구절 뜻 고르는 방법 안내
    try {
      if (!selection && !localStorage.getItem('er-tip-phrase')) {
        localStorage.setItem('er-tip-phrase', '1')
        window.setTimeout(() => showToast('글을 고르려면 단어에서 천천히 끌어 보세요(빠르게 쓸면 쪽 넘김) · 놓으면 아래에서 뜻 · 복사 · 메모를 골라요'), 1200)
      }
    } catch {
      /* 안내를 못 띄워도 동작에는 지장 없다 */
    }
    const view = viewRef.current
    if (!view) return
    const vr = view.getBoundingClientRect()
    // 구동사: 누른 단어가 문장 속 구동사(gave up · turn the light off)의 일부인지 알아본다
    const phrase = selection ? matchSelection(hit.sentence, hit.index, hit.index + hit.word.length) : findPhrasal(hit.sentence, hit.index)
    // 노란 표시: 구동사면 구 전체(목적어는 빼고 동사 · 불변사)를 칠한다. 문장이 한 글자 노드 안에 있는 재배열 보기에서만 가능.
    let rects = hit.rects
    if (phrase && hit.sentenceStart !== undefined) {
      const spans = phrase.gapped ? phrase.parts : [{ start: phrase.start, end: phrase.end }]
      const all: { left: number; top: number; width: number; height: number }[] = []
      try {
        for (const sp of spans) {
          const range = document.createRange()
          range.setStart(hit.node, hit.sentenceStart + sp.start)
          range.setEnd(hit.node, hit.sentenceStart + sp.end)
          for (const r of Array.from(range.getClientRects())) all.push({ left: r.left, top: r.top, width: r.width, height: r.height })
        }
      } catch {
        /* 범위를 못 잡으면 누른 단어만 칠한다 */
      }
      if (all.length) rects = all
    }
    const top = Math.min(...rects.map((q) => q.top)) - vr.top
    const bottom = Math.max(...rects.map((q) => q.top + q.height)) - vr.top
    const below = vr.height - bottom - 16
    const above = top - 16
    const place = below >= above ? 'bottom' : 'top'
    const room = place === 'bottom' ? below : above
    // 책 안에서의 위치(원문 보기용): 원본은 PDF 쪽, 재배열은 문단 번호
    const el = hit.node.parentElement
    const pageEl = el?.closest<HTMLElement>('[data-page]')
    const paraEl = el?.closest<HTMLElement>('[data-i]')
    const loc: WordLoc | undefined = pageEl
      ? { mode: 'orig', page: Number(pageEl.dataset.page) }
      : paraEl
        ? { mode: 'reflow', para: Number(paraEl.dataset.i) }
        : undefined
    setSel({
      ...hit,
      selection,
      loc,
      phrase,
      place,
      maxHeight: Math.round(Math.max(200, Math.min(room, vr.height * 0.75))),
      box: rects.map((r) => ({ l: r.left - vr.left, t: r.top - vr.top, w: r.width, h: r.height })),
    })
  }

  // 손가락 제스처 판정
  //  - 쓸기(스와이프): 가로로 충분히 움직였거나, 짧아도 빠르면 쪽 넘기기
  //  - 탭: 시작 후 거의 움직이지 않았을 때만(도중에 조금이라도 움직였으면 끝 위치가 제자리여도 탭이 아님)
  //  - 그 사이(애매한 움직임)는 아무 일도 하지 않는다 → 쓸다가 단어가 선택되는 일이 없다
  const SWIPE_MIN = 32
  const SWIPE_FAST_MIN = 18
  const SWIPE_FAST_SPEED = 0.35 // px/ms
  const TAP_MAX_MOVE = 10

  const onDown = (e: React.PointerEvent) => {
    // 펜(애플 펜슬)은 언제나 끌면 글자를 고른다. 형광펜 · 메모 · 지우개 도구를 켜면 손가락도 마우스도 끌어서 고른다(쪽 넘기기 쓸기는 막힘).
    // 도구가 꺼져 있을 때 손가락은 쓸어서 쪽 넘기기 · 눌러서 단어 보기.
    const pick = e.pointerType === 'pen' || annotMode
    pointer.current = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, maxMove: 0, pick }
    pickAnchor.current = pick ? caretAt(e.clientX, e.clientY) : null
    if (pick) clearPick()
    // 도구가 꺼져 있을 때 손가락으로 단어를 길게 누르면 구절 고르기가 시작된다(그 상태로 끌면 여러 단어, 그냥 떼면 그 단어 뜻)
    window.clearTimeout(lpRef.current)
    lpRef.current = 0
    if (!pick && e.pointerType === 'touch') {
      const id = e.pointerId
      lpRef.current = window.setTimeout(() => {
        lpRef.current = 0
        const q = pointer.current
        if (!q || q.id !== id || q.pick || q.maxMove > TAP_MAX_MOVE - 2) return
        const c = caretAt(q.x, q.y)
        if (!c) return
        const first = snapPieces([{ para: Number((c.node.parentElement as HTMLElement | null)?.closest<HTMLElement>('[data-i]')?.dataset.i), start: c.offset, end: c.offset, text: '' }])
        if (!first.length) return
        q.pick = true
        q.lookup = true
        pickAnchor.current = c
        piecesRef.current = first
        setPending(first) // 눌린 단어가 파랗게 표시된다
        setLookupSel(true)
        navigator.vibrate?.(10)
      }, 380)
    }
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* 붙잡지 못해도 동작에는 지장 없다 */
    }
  }
  const onMove = (e: React.PointerEvent) => {
    const p = pointer.current
    if (!p || p.id !== e.pointerId) return
    const rawDx = e.clientX - p.x
    const dy = e.clientY - p.y
    p.maxMove = Math.max(p.maxMove, Math.hypot(rawDx, dy))
    if (lpRef.current && p.maxMove > TAP_MAX_MOVE - 2) {
      window.clearTimeout(lpRef.current) // 길게 누르기 전에 움직였다 → 쓸기(쪽 넘기기) 또는 천천히 끌기(글 고르기)
      lpRef.current = 0
    }
    // 도구가 꺼져 있을 때 손가락: 처음 움직이는 순간의 속도로 정한다. 천천히 끌면(눌러 둔 뒤 움직이거나 느리게 움직임) 글 고르기,
    // 빠르게 쓸면(플릭) 쪽 넘기기. 화면 양쪽 가장자리에서 시작한 쓸기는 늘 쪽 넘기기다.
    if (!p.pick && !p.decided && e.pointerType === 'touch' && p.maxMove > TAP_MAX_MOVE - 2) {
      p.decided = true
      const dt = Date.now() - p.t
      const speed = p.maxMove / Math.max(1, dt) // px/ms
      const edge = p.x < 44 || p.x > window.innerWidth - 44
      const c = !edge && dt >= 45 && speed < 0.22 ? caretAt(p.x, p.y) : null
      const first = c ? snapPieces([{ para: Number((c.node.parentElement as HTMLElement | null)?.closest<HTMLElement>('[data-i]')?.dataset.i), start: c.offset, end: c.offset, text: '' }]) : []
      if (c && first.length) {
        p.pick = true
        p.lookup = true
        pickAnchor.current = c
        piecesRef.current = first
        setPending(first)
        setLookupSel(true)
        setDrag(null)
        navigator.vibrate?.(8)
      }
    }
    if (p.pick) {
      // 펜으로 끄는 동안: 화면은 그대로, 끌린 글자만 고른다
      const a = pickAnchor.current
      if (a && p.maxMove > TAP_MAX_MOVE) {
        const c = caretAt(e.clientX, e.clientY)
        if (c) {
          const rr = document.createRange()
          rr.setStart(a.node, a.offset)
          rr.collapse(true)
          const before = rr.comparePoint(c.node, c.offset) < 0
          const r = document.createRange()
          if (before) {
            r.setStart(c.node, c.offset)
            r.setEnd(a.node, a.offset)
          } else {
            r.setStart(a.node, a.offset)
            r.setEnd(c.node, c.offset)
          }
          const raw = piecesFromRange(r)
          const out = p.lookup ? snapPieces(raw) : raw
          piecesRef.current = out
          setPending(out.length ? out : null)
        }
      }
      return
    }
    let dx = rawDx
    if ((page === 0 && dx > 0) || (page >= pageCount - 1 && dx < 0)) dx *= 0.3
    // 가로로 움직일 때만 페이지가 손가락을 따라온다
    if (Math.abs(rawDx) > 6 && Math.abs(rawDx) > Math.abs(dy) * 0.8) setDrag(dx)
  }
  // 터치 이벤트로도 움직임을 기록(일부 기기에서 포인터 이동 신호가 드물게 오는 경우 대비)
  const onTouchMove = (e: React.TouchEvent) => {
    const p = pointer.current
    const t = e.touches[0]
    if (!p || !t) return
    p.maxMove = Math.max(p.maxMove, Math.hypot(t.clientX - p.x, t.clientY - p.y))
  }
  const cancelGesture = () => {
    window.clearTimeout(lpRef.current)
    lpRef.current = 0
    if (pointer.current?.lookup) clearPick()
    pointer.current = null
    setDrag(null)
  }
  const onUp = (e: React.PointerEvent) => {
    const p = pointer.current
    pointer.current = null
    pickAnchor.current = null
    if (!p || p.id !== e.pointerId) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    const dt = Math.max(1, Date.now() - p.t)
    const move = Math.max(p.maxMove, Math.hypot(dx, dy))
    setDrag(null)
    window.clearTimeout(lpRef.current)
    lpRef.current = 0
    // 글을 고른 경우(꾹 누르고 끌기 · 천천히 끌기): 놓으면 고른 단어 · 구절의 뜻을 바로 보여 준다
    if (p.lookup) {
      const pcs = piecesRef.current
      piecesRef.current = null
      clearPick() // 끌어서 고른 구절도 놓는 즉시 뜻 카드를 보여 준다(색 · 메모 · 복사는 「도구」에서)
      if (pcs && pcs.length) lookupPieces(pcs)
      return
    }
    if (p.pick && move > TAP_MAX_MOVE) {
      // 끌어서 고른 글: 도구가 켜져 있으면 바로 적용, 펜만 쓰는 중이면 그대로 두고 아래 도구줄을 보여 준다
      const pcs = piecesRef.current
      piecesRef.current = null
      if (annotMode && pcs && pcs.length) runTool(pcs)
      else if (annotMode) clearPick()
      return
    }
    const markId = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-memo]')?.dataset.memo
    const markNote = markId ? notes.find((n) => n.id === markId) : undefined
    if (markNote && move <= TAP_MAX_MOVE) {
      clearPick()
      setSheet({ note: markNote, rect: rectOf([{ para: markNote.para, start: markNote.start, end: markNote.end }]) })
      return
    }
    const ansIds = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-ans]')?.dataset.ans
    if (ansIds && move <= TAP_MAX_MOVE) {
      clearPick()
      setAnsOpen(ansIds.split(','))
      return
    }
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.2
    const swipe = horizontal && (Math.abs(dx) >= SWIPE_MIN || (Math.abs(dx) >= SWIPE_FAST_MIN && Math.abs(dx) / dt >= SWIPE_FAST_SPEED))
    if (swipe) {
      goTo(page + (dx < 0 ? 1 : -1))
      return
    }
    if (move > TAP_MAX_MOVE || dt > 450) return // 쓰다 만 제스처 · 길게 누름: 아무것도 하지 않는다
    // 도구가 켜져 있을 때의 톡: 칠한 글이면 (지우개는 색 지우기, 그 밖에는 색 · 메모 팝업), 아니면 그 단어에 도구 적용
    if (annotMode && tool === 'copy') {
      const stripEl = stripRef.current
      const w = stripEl ? wordAtPoint(e.clientX, e.clientY, stripEl) : null
      const paraEl = w?.node.parentElement?.closest<HTMLElement>('[data-i]')
      if (w && paraEl && w.sentenceStart !== undefined) {
        const start = w.sentenceStart
        const text = w.sentence.trim()
        setPending([{ para: Number(paraEl.dataset.i), start, end: start + w.sentence.length, text }])
        void copyPieces([{ para: Number(paraEl.dataset.i), start, end: start + w.sentence.length, text }])
      } else clearPick()
      return
    }
    if (tool === 'mark') {
      const stripEl = stripRef.current
      const w = stripEl ? wordAtPoint(e.clientX, e.clientY, stripEl) : null
      const paraEl = w?.node.parentElement?.closest<HTMLElement>('[data-i]')
      if (w && paraEl && w.sentenceStart !== undefined) {
        const start = w.sentenceStart + w.index
        runTool([{ para: Number(paraEl.dataset.i), start, end: start + w.word.length, text: w.word }])
      }
      return
    }
    if (annotMode) {
      const n = noteAtPoint(e.clientX, e.clientY)
      clearPick()
      if (n) {
        if (tool === 'erase') void clearPart(n, 'color')
        else setSheet({ note: n, rect: rectOf([{ para: n.para, start: n.start, end: n.end }]) })
        return
      }
      const stripEl = stripRef.current
      const w = stripEl ? wordAtPoint(e.clientX, e.clientY, stripEl) : null
      const paraEl = w?.node.parentElement?.closest<HTMLElement>('[data-i]')
      if (w && paraEl && w.sentenceStart !== undefined) {
        const start = w.sentenceStart + w.index
        runTool([{ para: Number(paraEl.dataset.i), start, end: start + w.word.length, text: w.word }])
      }
      return
    }
    if (pending) {
      clearPick()
      return
    }
    // 듣기 · 섀도잉 중에도 단어를 누르면 뜻 카드(읽기는 잠깐 멈춤). 그 문장부터 다시 듣기는 카드의 「이 문장부터 듣기」로
    let here: number | null = null
    if (listenOn) {
      const stripEl = stripRef.current
      const w = stripEl ? wordAtPoint(e.clientX, e.clientY, stripEl) : null
      const paraEl = w?.node.parentElement?.closest<HTMLElement>('[data-i]')
      if (w && paraEl && w.sentenceStart !== undefined) {
        const para = Number(paraEl.dataset.i)
        const pos = w.sentenceStart + w.index
        let k = sentences.findIndex((q) => q.para === para && pos >= q.start && pos < q.end)
        if (k < 0) k = sentences.findIndex((q) => q.para === para && q.start >= pos)
        if (k >= 0) here = k
      }
    }
    setListenHere(here)
    // 탭: 단어를 누르면 뜻 카드, 빈 곳을 누르면 카드 닫기 → (카드가 없을 때만) 왼쪽 · 오른쪽을 눌러 쪽 넘기기
    const strip = stripRef.current
    const hit = strip ? wordAtPoint(e.clientX, e.clientY, strip) : null
    if (hit) {
      showWord(hit)
    } else if (sel) {
      setSel(null)
    } else {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const rel = (e.clientX - rect.left) / rect.width
      if (rel < 0.4) goTo(page - 1)
      else if (rel > 0.6) goTo(page + 1)
    }
  }

  if (missing) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-semibold">책을 찾을 수 없어요.</p>
        <button type="button" onClick={onClose} className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white">
          서재로
        </button>
      </div>
    )
  }

  return (
    <div
      className={`rd-root fixed inset-0 flex flex-col bg-[color:var(--rd-bg)] text-[color:var(--rd-fg)] ${theme.gray && videoOn ? 'rd-gray-parts' : ''}`}
      data-testid="reader"
      data-theme={prefs.theme}
      style={{
        ['--rd-bg' as string]: theme.bg,
        ['--rd-fg' as string]: theme.fg,
        ['--rd-desk' as string]: theme.desk,
        ['--rd-page' as string]: theme.page,
        filter: theme.gray && !videoOn ? 'grayscale(1)' : undefined, // 영상이 있으면 영상만 컬러로 남기려고 칸마다 입힌다(rd-gray-parts),
      }}
    >
      <header
        className="flex flex-none items-center gap-1 border-b border-neutral-200 bg-[color:var(--rd-bg)] px-2"
        style={{ paddingTop: 'var(--safe-top)', height: 'calc(var(--hdr-h) + var(--safe-top))' }}
      >
        <button type="button" onClick={onClose} aria-label="서재로" className="rounded-xl p-2 text-forest active:bg-neutral-100">
          <ChevronLeft size={24} />
        </button>
        <h1 className="min-w-0 flex-1 line-clamp-2 break-words text-[15px] font-bold leading-tight [@media(max-height:520px)]:line-clamp-1 [@media(max-height:520px)]:text-[14px]" data-testid="reader-title">{meta?.title ?? ''}</h1>
        {meta?.kind !== 'text' && (
          <button
            type="button"
            onClick={switchMode}
            aria-label={mode === 'orig' ? '글자만 화면에 맞게 다시 짜서 보기로 바꾸기' : '원본 모양 그대로 보기로 바꾸기'}
            data-testid="modebtn"
            className="flex-none rounded-lg border border-forest/40 px-2 py-1 text-xs font-bold text-forest active:bg-forest-soft"
          >
            {mode === 'orig' ? '원본' : '재배열'}
          </button>
        )}
        {mode === 'orig' ? (
          <>
            {wideLand && (
              <button
                type="button"
                onClick={() => {
                  const next = !twoUp
                  setTwoUp(next)
                  try {
                    localStorage.setItem(TWOUP_KEY, next ? '1' : '0')
                  } catch {
                    /* 저장 못 해도 이번엔 적용 */
                  }
                }}
                aria-label="두 쪽 보기"
                aria-pressed={twoUp}
                data-testid="twoup-toggle"
                className={`rounded-xl p-2 ${twoUp ? 'bg-forest text-white' : 'text-forest active:bg-neutral-100'}`}
              >
                <BookOpen size={20} />
              </button>
            )}
            <button
              type="button"
              onClick={() => changeZoom(-1)}
              disabled={zoom <= ZOOMS[0]}
              aria-label="축소"
              className="rounded-xl p-2 text-forest active:bg-neutral-100 disabled:opacity-30"
            >
              <Minus size={20} />
            </button>
            <span className="w-10 text-center text-xs text-neutral-400" aria-hidden data-testid="sizelabel">
              {`${Math.round(zoom * 100)}%`}
            </span>
            <button
              type="button"
              onClick={() => changeZoom(1)}
              disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
              aria-label="확대"
              className="rounded-xl p-2 text-forest active:bg-neutral-100 disabled:opacity-30"
            >
              <Plus size={20} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setFsOpen(true)}
            aria-label="글자 크기"
            data-testid="fs-open"
            className="flex flex-none items-baseline gap-px rounded-xl px-2.5 py-1.5 font-bold text-forest active:bg-neutral-100"
          >
            <span className="text-[13px]">가</span>
            <span className="text-[19px]">가</span>
          </button>
        )}
        {hasAnswers && (
          <button type="button" onClick={() => setShowAnswers(true)} aria-label={`AI 답 모아보기(${answers.length}개)`} data-testid="answers-open" className="relative rounded-xl p-2 text-forest active:bg-neutral-100">
            <Sparkles size={20} />
            {answers.length > 0 && <span className="absolute -right-0.5 top-0 min-w-[16px] rounded-full bg-forest px-1 text-center text-[10px] font-bold leading-[16px] text-white">{answers.length}</span>}
          </button>
        )}
        {mode === 'reflow' && (
          <button
            type="button"
            onClick={() => setToolMenu((v) => !v)}
            aria-label="도구 메뉴(형광펜 · 메모 · 지우개 · 복사)"
            aria-expanded={toolMenu}
            data-testid="tools-open"
            className={`relative rounded-xl p-2 ${tool && tool !== 'mark' ? 'bg-forest text-white' : toolMenu ? 'bg-forest-soft text-forest' : 'text-forest active:bg-neutral-100'}`}
          >
            {tool === 'memo' ? <NotebookPen size={20} /> : tool === 'erase' ? <Eraser size={20} /> : tool === 'copy' ? <Copy size={20} /> : <Highlighter size={20} />}
            {tool === 'hl' && <span className={`absolute inset-x-2 bottom-0.5 h-1 rounded-full ${COLOR_CLS[penColor]}`} data-testid="pen-color" data-color={penColor} />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="설정"
          className="rounded-xl p-2 text-forest active:bg-neutral-100"
        >
          <Settings size={20} />
        </button>
      </header>
      {toolMenu && mode === 'reflow' && (
        <>
          <div className="fixed inset-0 z-[39]" onClick={() => setToolMenu(false)} />
          <div
            className="fixed right-2 z-40 grid w-[19.5rem] max-w-[calc(100vw-1rem)] grid-cols-4 gap-1 rounded-2xl border border-neutral-200 bg-paper p-1.5 shadow-xl"
            style={{ top: 'calc(var(--safe-top) + var(--hdr-h) + 4px)' }}
            role="menu"
            data-testid="tool-menu"
          >
            {(
              [
                ['hl', '형광펜', Highlighter, 'annot-toggle'],
                ['memo', '메모', NotebookPen, 'memo-toggle'],
                ['erase', '지우개', Eraser, 'erase-toggle'],
                ['copy', '복사', Copy, 'copy-toggle'],
              ] as const
            ).map(([t, label, Icon, tid]) => (
              <button
                key={t}
                type="button"
                role="menuitem"
                aria-pressed={tool === t}
                data-testid={tid}
                onClick={(e) => {
                  setToolMenu(false)
                  if (t === 'hl') onHighlighterButton(e)
                  else if (t === 'memo') onMemoButton()
                  else if (t === 'erase') onEraserButton()
                  else onCopyButton()
                }}
                className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[12px] font-bold ${tool === t ? 'bg-forest text-white' : 'text-forest active:bg-neutral-100'}`}
              >
                <Icon size={21} />
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      {mode === 'orig' ? (
        <div key="orig" ref={viewRef} className="relative min-h-0 flex-1 overflow-hidden">
          {meta?.kind === 'images' && imgPages ? (
            <>
              <ImageView
                pages={imgPages}
                zoom={zoom}
                initialPage={initialPdfPage}
                jump={jump}
                onLoaded={setPdfTotal}
                onPage={setPdfPage}
                onTap={(hit) => (hit ? showWord(hit) : sel ? setSel(null) : undefined)}
                onScrollStart={() => setSel(null)}
                spread={spread}
              />
              {sel?.box.map((b, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
                  style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
                />
              ))}
            </>
          ) : fileBuf ? (
            <>
              <PdfView
                data={fileBuf}
                zoom={zoom}
                initialPage={initialPdfPage}
                jump={jump}
                onLoaded={setPdfTotal}
                onPage={(p) => {
                  setPdfPage(p)
                }}
                onTap={(hit) => (hit ? showWord(hit) : sel ? setSel(null) : undefined)}
                onScrollStart={() => setSel(null)}
                onError={setPdfError}
                spread={spread}
              />
              {sel?.box.map((b, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
                  style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
                />
              ))}
              {pdfError && <p className="absolute inset-x-4 top-4 z-10 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{pdfError}</p>}
            </>
          ) : meta?.kind === 'images' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center" data-testid="noimages">
              <p className="text-lg font-bold">{meta && !imgPages ? '사진을 불러오는 중…' : '사진 원본을 찾을 수 없어요'}</p>
              <button type="button" onClick={switchMode} className="text-sm font-semibold text-forest underline">
                글자만 다시 짠 화면으로 읽기
              </button>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center" data-testid="attach">
              <p className="text-lg font-bold">PDF 원본이 이 기기에 없어요</p>
              <p className="text-sm leading-relaxed text-neutral-600">
                원본 모양 그대로 보려면 이 책을 올릴 때 쓴 PDF 파일을 다시 선택해 주세요.
                <br />
                읽던 기록과 단어장은 그대로 유지돼요.
              </p>
              <label className="mt-1 cursor-pointer rounded-2xl bg-forest px-6 py-3 font-bold text-white">
                PDF 파일 선택
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void attachFile(f)
                  }}
                />
              </label>
              <button type="button" onClick={switchMode} className="text-sm font-semibold text-forest underline">
                글자만 다시 짠 화면으로 계속 읽기
              </button>
              {pdfError && <p className="text-sm text-red-700">{pdfError}</p>}
            </div>
          )}
        </div>
      ) : (
      <div className={`rd-with-video ${videoOn && sideVideo ? 'flex min-h-0 flex-1' : 'contents'}`}>
        {meta?.videoUrl && meta.videoOff && (
          <div className="flex h-9 flex-none items-center gap-2 border-b border-neutral-200 bg-[color:var(--rd-bg)] px-3 text-xs text-neutral-500" data-testid="video-off-bar">
            영상이 꺼져 있어요
            <button type="button" onClick={() => saveVideo({ videoOff: false })} data-testid="video-on" className="ml-auto rounded-full border border-forest/40 px-3 py-1 font-bold text-forest active:bg-forest-soft">
              영상 켜기
            </button>
          </div>
        )}
        {mode === 'reflow' && !meta?.videoUrl && bbcVideoPage(meta?.articleUrl) && (
          <div className="flex flex-none items-center gap-2 border-b border-neutral-200 bg-[color:var(--rd-bg)] px-3 py-1.5 text-xs text-neutral-500" data-testid="yt-find-bar">
            <span className="min-w-0 flex-1 leading-snug">BBC 영상은 앱에 못 담아요. 유튜브에서 같은 영상을 찾으면 영상 · 대본까지 담겨요</span>
            <button
              type="button"
              onClick={() => {
                const url = `https://m.youtube.com/results?search_query=${encodeURIComponent(`BBC Learning English ${(meta?.title ?? '').replace(/^BBC Learning English\s*[-–:|]\s*/i, '')}`)}`
                if (canBrowse()) {
                  openNativeBrowser('유튜브', url, (r) => {
                    if (r) setYtPaste({ page: { url: r.url, html: r.html } })
                  })
                } else {
                  window.open(url, '_blank', 'noopener')
                  setYtPaste({})
                }
              }}
              data-testid="yt-find"
              className="flex flex-none items-center gap-1 rounded-full border border-forest/40 px-3 py-1 font-bold text-forest active:bg-forest-soft"
            >
              <Youtube size={14} />
              유튜브에서 찾기
            </button>
          </div>
        )}
        {videoOn && meta?.videoUrl && (
          <VideoPanel
            url={meta.videoUrl}
            wide={sideVideo}
            maxW={size.h > 0 ? Math.round((size.h * 16) / 9) : undefined}
            folded={!!meta.videoFold}
            height={videoH}
            onHeight={(h, commit) => {
              setVLive(h)
              if (commit) {
                saveVideo({ videoH: h })
                setVLive(null)
              }
            }}
            onFold={(f) => saveVideo({ videoFold: f })}
            onSettings={() => setVSheet(true)}
          />
        )}
        {videoOn && mediaAudio && !meta?.cues?.length && canTranscribe() && (
          <div className="flex flex-none items-center gap-2 border-b border-neutral-200 bg-[color:var(--rd-bg)] px-3 py-1.5 text-xs text-neutral-500" data-testid="transcribe-bar">
            {tState && 'p' in tState ? (
              <>
                <span className="min-w-0 flex-1 leading-snug">오디오를 들으며 문장마다 시간을 찾는 중… {Math.round(tState.p * 100)}%</span>
                <span aria-hidden className="h-1.5 w-20 flex-none overflow-hidden rounded-full bg-neutral-200">
                  <span className="block h-full rounded-full bg-forest transition-[width]" style={{ width: `${Math.max(4, Math.round(tState.p * 100))}%` }} />
                </span>
                <button
                  type="button"
                  onClick={() => {
                    tJob.current?.cancel()
                    tJob.current = null
                    setTState(null)
                  }}
                  data-testid="transcribe-cancel"
                  className="flex-none rounded-full border border-neutral-300 px-3 py-1 font-bold text-neutral-600 active:bg-neutral-100"
                >
                  그만
                </button>
              </>
            ) : (
              <>
                <span className={`min-w-0 flex-1 leading-snug ${tState ? 'text-red-700' : ''}`}>{tState && 'error' in tState ? tState.error : '오디오에 문장마다 시간을 붙이면 오디오로 따라 읽고 섀도잉할 수 있어요'}</span>
                <button
                  type="button"
                  onClick={() => {
                    const url = meta?.videoUrl
                    if (!url) return
                    setTState({ p: 0 })
                    const job = transcribeAudio(url, (p) => setTState({ p }))
                    tJob.current = job
                    job.done.then(
                      ({ cues, onDevice }) => {
                        if (tJob.current !== job) return
                        tJob.current = null
                        setTState(null)
                        saveVideo({ cues })
                        showToast(onDevice ? '이제 아래 🎧로 오디오를 따라 읽고 섀도잉할 수 있어요' : '이제 오디오로 따라 읽을 수 있어요(이 기기에 영어 음성 인식이 없어 애플 서버로 들었어요)')
                      },
                      (e: Error) => {
                        if (tJob.current !== job) return
                        tJob.current = null
                        setTState({ error: e.message })
                      },
                    )
                  }}
                  data-testid="transcribe-start"
                  className="flex-none rounded-full border border-forest/40 px-3 py-1 font-bold text-forest active:bg-forest-soft"
                >
                  {tState ? '다시 하기' : '시간 맞추기'}
                </button>
              </>
            )}
          </div>
        )}
      <div
        key="reflow"
        ref={viewRef}
        className="relative min-h-0 flex-1 select-none overflow-hidden"
        style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onTouchMove={onTouchMove}
        onPointerCancel={cancelGesture}
        onContextMenu={(e) => e.preventDefault()}
        onSelectCapture={(e) => e.preventDefault()}
        onScroll={(e) => {
          // 끌어서 고르다 가장자리로 가도 화면이 밀려나지 않게
          e.currentTarget.scrollLeft = 0
          e.currentTarget.scrollTop = 0
        }}
      >
        {annotMode && hint && !palette && (
          <p className="pointer-events-none absolute inset-x-0 top-2 z-20 mx-auto w-max max-w-[90%] rounded-full bg-forest px-3 py-1.5 text-center text-xs font-semibold text-white shadow" data-testid="annot-hint">
            {hint}
          </p>
        )}
        {!paras && <p className="p-6 text-center text-neutral-400">불러오는 중…</p>}
        {sel?.box.map((b, i) => (
          <div
            key={i}
            aria-hidden
            className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
            style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
          />
        ))}
        {paras && W > 0 && (
          // 글 영역 밖(다음 쪽 글이 옆으로 비쳐 보이는 부분)은 잘라 가린다. 글자 끝이 잘리지 않게 양옆 6px만 여유를 둔다
          <div className="absolute overflow-hidden" style={{ left: sideX - 6, top: PY, width: W + 12, height: H }}>
          <div
            ref={stripRef}
            className="reader-strip absolute"
            data-testid="strip"
            style={{
              left: 6,
              top: 0,
              width: W,
              height: H,
              columnWidth: colW,
              columnGap: G,
              fontSize: fs,
              opacity: ready ? 1 : 0,
              transform: `translateX(${-page * step + (drag ?? 0)}px)`,
              transition: drag === null ? 'transform 0.22s ease-out' : 'none',
              willChange: 'transform',
            }}
          >
            {boxes.map((b) => (
              <span
                key={b.key}
                aria-hidden
                data-testid="note-box"
                data-note={b.id}
                data-color={b.color}
                data-text={b.text}
                className={`pointer-events-none absolute -z-10 ${b.color === 'none' ? 'border-b-2 border-dotted border-forest/70' : `rounded-sm ${HL_BG[b.color] ?? ''}`}`}
                style={{ left: b.l, top: b.t, width: b.w, height: b.h }}
              />
            ))}
            {pendBoxes.map((b) => (
              <span
                key={b.key}
                aria-hidden
                data-testid="pick-box"
                data-text={b.text}
                className="pointer-events-none absolute -z-10 rounded-sm bg-blue-400/35"
                style={{ left: b.l, top: b.t, width: b.w, height: b.h }}
              />
            ))}
            {listenBoxes.map((b) => (
              // 듣는 문장은 형광펜 · 드래그 표시(노랑 등 칠하기)와 헷갈리지 않게, 옅은 바탕 + 아래 밑줄로 표시한다
              <span key={b.key} aria-hidden data-testid="listen-box" className="pointer-events-none absolute -z-10 rounded-t-sm border-b-[3px] border-forest/70 bg-forest/10" style={{ left: b.l - 1, top: b.t, width: b.w + 2, height: b.h }} />
            ))}
            {dimBoxes.map((b) => (
              <span key={b.key} aria-hidden data-testid="listen-dim" className="pointer-events-none absolute" style={{ left: b.l - 1, top: b.t, width: b.w + 2, height: b.h, background: 'var(--rd-bg)', opacity: 0.6 }} />
            ))}
            {markLine && (
              <span aria-hidden data-testid="read-mark" data-page={markLine.page} className="pointer-events-none absolute" style={{ left: markLine.l, top: markLine.t + markLine.h - 3, width: markLine.w }}>
                <span className="block h-[3px] w-full rounded-full bg-orange-500" />
                <span className="absolute -right-1 -top-[3px] block h-[9px] w-[9px] rounded-full bg-orange-500 ring-2 ring-[color:var(--rd-bg)]" />
              </span>
            )}
            {markers.map((m) => (
              <span
                key={m.id}
                data-memo={m.id}
                data-testid="memo-mark"
                role="img"
                aria-label="메모 있음"
                data-postit={m.postit}
                className={`absolute flex h-[18px] w-[18px] items-center justify-center rounded-[3px] border border-black/20 text-neutral-700 shadow ${POSTIT[m.postit].paper}`}
                style={{ left: m.left, top: m.top }}
              >
                <NotebookPen size={11} />
              </span>
            ))}
            {ansMarks.map((m) => (
              <span
                key={m.ids}
                data-ans={m.ids}
                data-testid="ans-mark"
                role="img"
                aria-label="AI 답 있음"
                className="absolute flex h-[18px] w-[18px] items-center justify-center rounded-full bg-forest text-white shadow ring-1 ring-white/70"
                style={{ left: m.left, top: m.top }}
              >
                <Sparkles size={11} />
              </span>
            ))}
            {paras.map((p, i) => (
              <p key={i} data-i={i} className={`${p.h ? 'reader-h' : ''} ${prefs.keepLines ? 'whitespace-pre-line' : ''}`.trim() || undefined}>
                {paraText(p.t, prefs.keepLines)}
              </p>
            ))}
          </div>
          </div>
        )}
      </div>
      </div>
      )}

      {ytPaste && (
        <PasteArticleDialog
          initialPage={ytPaste.page}
          onClose={() => setYtPaste(null)}
          onAdded={(id) => {
            setYtPaste(null)
            onOpen?.(id)
          }}
        />
      )}
      {vSheet && meta?.videoUrl && (
        <VideoSheet
          height={videoH}
          off={!!meta.videoOff}
          audio={mediaAudio}
          synced={!!sTimes}
          onSize={(h) => saveVideo({ videoH: h, videoFold: false })}
          onOff={(v) => {
            saveVideo({ videoOff: v })
            if (v) setVSheet(false)
          }}
          onClose={() => setVSheet(false)}
        />
      )}
      {fsOpen && mode === 'reflow' && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => { setPreviewLevel(null); setFsOpen(false) }} />
          <div
            className="absolute right-2 z-30 w-72 rounded-2xl border border-neutral-200 bg-paper p-4 shadow-xl"
            style={{ top: 'calc(var(--safe-top) + var(--hdr-h) + 6px)' }}
            data-testid="fs-pop"
            role="dialog"
            aria-label="글자 크기"
          >
            <div className="flex items-baseline justify-between">
              <p className="font-bold">글자 크기</p>
              <p className="text-sm font-semibold text-forest" data-testid="fs-label">
                {FONT_LEVELS[level]} · {fs}
              </p>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={1}
              value={level}
              onChange={(e) => setPreviewLevel(Number(e.target.value))}
              aria-label="글자 크기 3단계"
              data-testid="fs-range"
              className="mt-2 h-7 w-full accent-forest"
            />
            <div className="flex justify-between px-1 text-xs font-semibold text-neutral-500">
              {FONT_LEVELS.map((l, i) => (
                <button key={l} type="button" onClick={() => setPreviewLevel(i)} className={i === level ? 'text-forest' : ''}>
                  {l}
                </button>
              ))}
            </div>
            {fitOn && <p className="mt-2 text-xs leading-snug text-neutral-500">「작게」는 원본의 한 줄이 꺾이지 않는 크기예요.</p>}
            <p className="mt-2 text-xs text-neutral-400">고르면 바로 뒤의 글에 보여요.</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewLevel(null)
                  setFsOpen(false)
                }}
                className="flex-1 rounded-xl border border-neutral-200 py-2.5 text-sm font-semibold"
              >
                취소
              </button>
              <button
                type="button"
                data-testid="fs-apply"
                onClick={() => {
                  saveReadPrefs({ fontLevel: level })
                  setPrefs(getReadPrefs())
                  setPreviewLevel(null)
                  setFsOpen(false)
                }}
                className="flex-1 rounded-xl bg-forest py-2.5 text-sm font-semibold text-white"
              >
                적용
              </button>
            </div>
          </div>
        </>
      )}

      {toast && (
        <p className="pointer-events-none fixed inset-x-0 z-[80] mx-auto w-max max-w-[88%] rounded-full bg-ink px-4 py-2 text-center text-sm font-semibold text-white shadow-lg" style={{ top: 'calc(var(--safe-top) + 64px)' }} role="status" data-testid="copy-toast">
          {toast}
        </p>
      )}
      {sheet && (
        <NoteSheet
          key={'note' in sheet ? sheet.note.id : 'new'}
          rect={sheet.rect}
          text={'note' in sheet ? sheet.note.text : sheet.pieces.map((q) => q.text).join(' … ')}
          color={'note' in sheet ? sheet.note.color : sheet.memo ? 'none' : 'yellow'}
          note={'note' in sheet ? (sheet.note.note ?? '') : ''}
          postit={'note' in sheet ? postitOf(sheet.note) : 'yellow'}
          isNew={!('note' in sheet)}
          onSave={(c, t, pc) => void saveSheet(c, t, pc)}
          onPostit={'note' in sheet ? (pc) => { const n = sheet.note; void putNote({ ...n, postit: pc, updatedAt: Date.now() }).then(reloadNotes) } : undefined}
          onDelete={'note' in sheet ? () => { const n = sheet.note; setSheet(null); void deleteNote(n.id).then(reloadNotes) } : undefined}
          onClearPart={'note' in sheet ? (part) => { const n = sheet.note; setSheet(null); void clearPart(n, part) } : undefined}
          onClose={() => {
            setSheet(null)
            if (tool === 'memo') clearPick()
          }}
        />
      )}
      {palette && (
        <>
          <div className="fixed inset-0 z-[39]" onClick={() => setPalette(null)} />
          <div
            className="fixed z-40 rounded-2xl border border-neutral-200 bg-paper p-2.5 shadow-xl"
            style={{ left: palette.left, top: palette.top, width: 260 }}
            data-testid="palette"
            role="dialog"
            aria-label="형광펜 색"
          >
            <span aria-hidden className="absolute -top-1.5 h-3 w-3 rotate-45 border-l border-t border-neutral-200 bg-paper" style={{ left: Math.max(14, palette.caret - palette.left - 6) }} />
            <div className="relative flex items-center gap-2">
              {PICK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => choosePen(c)}
                  aria-label={`${COLOR_KO[c]} 형광펜`}
                  aria-pressed={tool === 'hl' && penColor === c}
                  data-testid={`pal-${c}`}
                  className={`h-9 w-9 flex-none rounded-full ${COLOR_CLS[c]} ${tool === 'hl' && penColor === c ? 'ring-2 ring-forest ring-offset-2' : ''}`}
                />
              ))}
              <button type="button" onClick={exitTool} data-testid="pal-done" className="ml-auto rounded-lg px-1 py-2 text-sm font-semibold text-forest">
                끝
              </button>
            </div>
          </div>
        </>
      )}
      {sel && (
        <WordCard
          word={sel.word}
          sentence={sel.sentence}
          place={sel.place}
          bookId={bookId}
          bookTitle={meta?.title ?? ''}
          loc={sel.loc}
          anchor={sel.loc?.mode === 'reflow' && sel.sentenceStart !== undefined ? { para: sel.loc.para, start: sel.sentenceStart, end: sel.sentenceStart + sel.sentence.length } : undefined}
          phrase={sel.phrase}
          index={sel.index}
          selection={sel.selection}
          maxHeight={sel.maxHeight}
          settingsRev={settingsRev}
          onOpenSettings={() => setShowSettings(true)}
          onListenHere={
            listenOn && listenHere !== null
              ? () => {
                  const k = listenHere
                  setSel(null)
                  playFrom(k)
                }
              : undefined
          }
          onClose={() => setSel(null)}
        />
      )}
      {lSheet && listenOn && (
        <ListenSheet
          rate={lRate}
          media={vListen}
          voice={lVoice}
          turn={lTurn}
          sleepMin={sleepMin}
          onRate={(r) => {
            setLRate(r)
            saveListen('er-listen-rate', String(r))
            // 영상 · 오디오는 듣던 자리에서 속도만 바꾼다(문장 처음으로 돌아가지 않게)
            if (vListen) sendVideo({ cmd: 'rate', r })
            else if (playing) playFrom(sIdx, r, lVoice)
          }}
          onVoice={(u) => {
            setLVoice(u)
            saveListen('er-listen-voice', u)
            if (playing) playFrom(sIdx, lRate, u)
          }}
          onTurn={(v) => {
            setLTurn(v)
            saveListen('er-listen-turn', v ? '1' : '0')
          }}
          onSleep={(m) => {
            setSleepMin(m)
            sleepAtRef.current = m ? Date.now() + m * 60_000 : 0
          }}
          shadowMul={vListen ? shadowMul : undefined}
          rec={vListen && canRec ? recOn : undefined}
          onRec={(v) => {
            setRecOn(v)
            saveListen('er-shadow-rec', v ? '1' : '0')
          }}
          onShadowMul={(v) => {
            setShadowMul(v)
            saveListen('er-shadow-wait', String(v))
          }}
          onClose={() => setLSheet(false)}
        />
      )}
      {lTip && (
        <Dialog
          title="이 기기의 목소리로 읽어 줘요"
          onClose={() => setLTip(false)}
          testId="listen-tip"
          footer={
            <button
              type="button"
              data-testid="listen-tip-ok"
              onClick={() => {
                saveListen('er-tip-listen', '1')
                setLTip(false)
                beginListen() // 누른 처리 안에서 바로 시작해야 아이폰이 소리를 허락한다
              }}
              className="w-full rounded-2xl bg-forest py-3 font-bold text-white"
            >
              알겠어요, 시작
            </button>
          }
        >
          <p className="text-sm leading-relaxed text-neutral-700">책 본문을 영어 음성으로 읽어 줘요. 인터넷 · 요금 없이 쓸 수 있어요.</p>
          <p className="mt-2 text-sm leading-relaxed text-neutral-700">
            · 화면을 끄거나 다른 앱으로 가면 <b>멈출 수 있어요.</b>
            <br />· 읽는 중 문장을 톡 누르면 거기부터 읽어요.
            <br />· 목소리가 어색하면 기기 설정에서 고품질 음성을 받으세요.
          </p>
          <p className="mt-1 text-xs text-neutral-400">설정 → 손쉬운 사용 → 말하기 콘텐츠 → 음성 → 영어</p>
        </Dialog>
      )}
      {markMenu && meta?.readMark && (
        <>
          <div className="fixed inset-0 z-[39]" onClick={() => setMarkMenu(false)} />
          <div
            className="fixed left-3 z-40 w-60 rounded-2xl border border-neutral-200 bg-paper p-1.5 shadow-xl"
            style={{ bottom: 'calc(var(--ftr-h) + var(--safe-bottom) + 8px)' }}
            data-testid="mark-menu"
            role="dialog"
            aria-label="읽은 곳 표시"
          >
            <button
              type="button"
              disabled={!markLine || markLine.page === page}
              onClick={() => {
                if (markLine) goTo(markLine.page)
                setMarkMenu(false)
              }}
              data-testid="mark-go"
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-forest active:bg-neutral-100 disabled:opacity-40"
            >
              <span>읽은 곳으로 가기</span>
              <span className="text-xs font-normal text-neutral-500">{markLine ? (markLine.page === page ? '이 쪽에 있어요' : `${markLine.page + 1}쪽`) : ''}</span>
            </button>
            <button type="button" onClick={() => { setMarkMenu(false); useTool('mark') }} data-testid="mark-redo" className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-forest active:bg-neutral-100">
              다른 곳으로 다시 표시
            </button>
            <button type="button" onClick={() => { setMarkMenu(false); saveReadMark(undefined) }} data-testid="mark-clear" className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-700 active:bg-red-50">
              표시 지우기
            </button>
          </div>
        </>
      )}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => setSettingsRev((n) => n + 1)} />}
      {ansOpen && answers.some((a) => ansOpen.includes(a.id)) && <AnswerSheet answers={answers.filter((a) => ansOpen.includes(a.id))} onClose={() => setAnsOpen(null)} />}
      {showAnswers && <AnswersPanel bookId={bookId} bookTitle={meta?.title ?? ''} answers={answers} onGo={mode === 'reflow' ? goToAnswer : undefined} onClose={() => setShowAnswers(false)} />}

      <footer
        className="relative flex flex-none items-center gap-3 border-t border-neutral-200 bg-[color:var(--rd-bg)] px-4"
        style={{ paddingBottom: 'var(--safe-bottom)', height: 'calc(var(--ftr-h) + var(--safe-bottom))' }}
        onMouseDown={annotMode ? (e) => e.preventDefault() : undefined}
      >
        {listenOn && mode === 'reflow' && !(pending && !lookupSel) ? (
          <div className="flex w-full items-center gap-1" data-testid="listen-bar">
            <span aria-hidden className="absolute left-0 top-[-2px] h-[3px] rounded-full bg-forest/70" style={{ width: `${sentences.length ? Math.round(((sIdx + 1) / sentences.length) * 100) : 0}%` }} />
            <button type="button" onClick={stopListen} aria-label="듣기 끝내기" data-testid="listen-close" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-100">
              <X size={20} />
            </button>
            <button type="button" onClick={() => playFrom(Math.max(0, sIdx - 1))} aria-label="이전 문장" data-testid="listen-prev" className="rounded-full p-1.5 text-forest active:bg-neutral-100">
              <SkipBack size={20} />
            </button>
            <button type="button" onClick={togglePlay} aria-label={playing || shadowWait ? '일시정지' : '재생'} data-testid="listen-toggle" data-playing={playing} className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-forest text-white active:bg-forest-dark">
              {playing || shadowWait ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
            </button>
            <button type="button" onClick={() => playFrom(sIdx + 1)} aria-label="다음 문장" data-testid="listen-next" className="rounded-full p-1.5 text-forest active:bg-neutral-100">
              <SkipForward size={20} />
            </button>
            {!shadowWait && (
              <button type="button" onClick={() => setLSheet(true)} data-testid="listen-speed" className="ml-1 rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-[12.5px] font-bold text-forest">
                {lRate}x
              </button>
            )}
            {vListen && !shadowWait && (
              <button
                type="button"
                onClick={toggleShadow}
                aria-pressed={shadow}
                data-testid="listen-shadow"
                className={`rounded-full border px-2.5 py-1 text-[12.5px] font-bold ${shadow ? 'border-forest bg-forest text-white' : 'border-neutral-300 bg-white text-forest'}`}
              >
                섀도잉
              </button>
            )}
            {shadowWait ? (
              // 섀도잉: 따라 말하는 동안 — 한 번 더 듣기(↻) · 남은 시간이 줄어드는 알약(녹음 중이면 눌러서 끝)
              <div className="ml-1 flex min-w-0 flex-1 items-center gap-0.5" data-testid="shadow-bar">
                <button type="button" onClick={() => playFrom(sIdx)} aria-label="이 문장 한 번 더 듣기" data-testid="shadow-again" className="flex-none rounded-full p-1.5 text-forest active:bg-neutral-100">
                  <RotateCcw size={18} />
                </button>
                <button
                  type="button"
                  data-testid="shadow-pill"
                  data-state={vRec ?? 'wait'}
                  aria-label={vRec === 'rec' ? '녹음 끝내고 내 목소리 듣기' : vRec === 'done' ? '내 목소리 다시 듣기' : vRec ? '내 목소리 듣는 중' : '다음 문장'}
                  onClick={() => {
                    if (vRec === 'rec') finishRec()
                    else if (vRec === 'done') {
                      setVRec('mine')
                      vRecRef.current = 'mine'
                      window.clearTimeout(shadowTimer.current)
                      voiceCmd('play')
                    } else if (!vRec) playFrom(sIdx + 1)
                  }}
                  className={`relative min-w-0 flex-1 overflow-hidden rounded-full border px-2 py-1 text-[12.5px] font-bold tabular-nums ${vRec === 'rec' ? 'border-red-300 text-red-600' : 'border-forest/30 text-forest'}`}
                >
                  {shadowEnd > 0 && (
                    <span aria-hidden className={`absolute inset-y-0 left-0 ${vRec === 'rec' ? 'bg-red-500/15' : 'bg-forest/15'}`} style={{ width: `${Math.max(0, Math.min(100, ((shadowEnd - shadowNow) / Math.max(1, shadowSpan)) * 100))}%`, transition: 'width 0.25s linear' }} />
                  )}
                  <span className="relative block truncate">
                    {vRec === 'rec'
                      ? `● 녹음 중${shadowEnd > 0 ? ` ${Math.max(1, Math.ceil((shadowEnd - shadowNow) / 1000))}초` : ''} · 다 했어요`
                      : vRec === 'mine'
                        ? '▶ 내 목소리'
                        : vRec === 'done'
                          ? '내 목소리 다시'
                          : `따라 말해요${shadowEnd > 0 ? ` ${Math.max(1, Math.ceil((shadowEnd - shadowNow) / 1000))}초` : ''}`}
                  </span>
                </button>
              </div>
            ) : (
              <span className="min-w-0 flex-1 truncate text-center text-xs tabular-nums text-neutral-500" data-testid="listen-pos">
                {heldNext ? '멈춤 · ▶는 다음 문장' : `${page + 1} / ${pageCount}쪽`}
              </span>
            )}
            {!vListen && (
              <button type="button" onClick={() => setLSheet(true)} data-testid="listen-settings" className="rounded-full border border-neutral-300 bg-white px-2.5 py-1 text-[12.5px] font-bold text-forest">
                설정
              </button>
            )}
          </div>
        ) : mode === 'reflow' && ((pending && !lookupSel) || annotMode) ? (
          pending && copyFail && tool === 'copy' ? (
            <div className="flex w-full items-center gap-2" data-testid="copy-bar">
              <button type="button" onClick={() => void copyPieces(pending)} data-testid="copy-now" className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-forest py-2.5 font-semibold text-white">
                <Copy size={18} />
                복사
              </button>
              <button type="button" onClick={() => { setCopyFail(false); clearPick() }} aria-label="고른 글 취소" className="rounded-lg p-1.5 text-neutral-500">
                <X size={20} />
              </button>
            </div>
          ) : pending && !annotMode ? (
            <div className="flex w-full items-center gap-2.5" data-testid="annot-tools">
              {PICK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void applyColor(c, pending)}
                  aria-label={`${COLOR_KO[c]}으로 칠하기`}
                  data-testid={`pick-${c}`}
                  className={`h-8 w-8 flex-none rounded-full ${COLOR_CLS[c]}`}
                />
              ))}
              {overlapping(pending).length > 0 && (
                <button type="button" onClick={() => void eraseSelection(pending)} aria-label="고른 글의 형광펜 지우기" data-testid="pick-erase" className="ml-auto flex items-center gap-1 rounded-full border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700 active:bg-red-50">
                  <Eraser size={15} />
                  지우기
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const pcs = pending
                  clearPick()
                  lookupPieces(pcs)
                }}
                aria-label="고른 구절 뜻 찾기"
                data-testid="pick-lookup"
                className="flex items-center whitespace-nowrap gap-1 rounded-full border border-forest/40 px-3 py-1.5 text-sm font-semibold text-forest"
              >
                뜻
              </button>
              <button type="button" onClick={() => void copyPieces(pending)} aria-label="고른 글 복사" data-testid="pick-copy" className="flex items-center whitespace-nowrap gap-1 rounded-full border border-forest/40 px-3 py-1.5 text-sm font-semibold text-forest">
                <Copy size={15} />
                복사
              </button>
              <button
                type="button"
                onClick={() => setSheet({ pieces: pending, rect: rectOf(pending) })}
                data-testid="pick-memo"
                className={`${overlapping(pending).length > 0 ? '' : 'ml-auto'} whitespace-nowrap rounded-full border border-forest/40 px-3.5 py-1.5 text-sm font-semibold text-forest active:bg-forest-soft`}
              >
                메모
              </button>
              <button
                type="button"
                onClick={clearPick}
                aria-label="고른 글 취소"
                data-testid="pick-cancel"
                className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-100"
              >
                <X size={20} />
              </button>
            </div>
          ) : (
            <div className="flex w-full items-center gap-1" data-testid="annot-bar">
              <button type="button" onClick={() => goTo(page - 1)} disabled={page <= 0} aria-label="이전 쪽" data-testid="annot-prev" className="rounded-lg p-1.5 text-forest active:bg-neutral-100 disabled:opacity-30">
                <ChevronLeft size={22} />
              </button>
              <span className="min-w-[3.5rem] text-center text-sm font-semibold tabular-nums text-forest" data-testid="pageinfo">
                {page + 1} / {pageCount}쪽
              </span>
              <button type="button" onClick={() => goTo(page + 1)} disabled={page >= pageCount - 1} aria-label="다음 쪽" data-testid="annot-next" className="rounded-lg p-1.5 text-forest active:bg-neutral-100 disabled:opacity-30">
                <ChevronRight size={22} />
              </button>
              <button type="button" onClick={exitTool} data-testid="annot-done" className="ml-auto flex items-center gap-1 rounded-full bg-forest px-3.5 py-1.5 text-sm font-semibold text-white">
                <Check size={16} />
                완료
              </button>
            </div>
          )
        ) : (
          <>
        {mode === 'reflow' && (
          <button
            type="button"
            onClick={onMarkButton}
            aria-label="읽은 곳 표시"
            aria-expanded={markMenu}
            data-testid="mark-btn"
            className={`-ml-1 flex-none rounded-xl p-1.5 active:bg-neutral-100 ${markLine && markLine.page !== page ? 'text-orange-600' : 'text-forest'}`}
          >
            {meta?.readMark ? <BookmarkCheck size={22} /> : <Bookmark size={22} />}
          </button>
        )}
        {mode === 'reflow' && (
          <button type="button" onClick={onListenButton} aria-label="듣기" data-testid="listen-btn" className="-ml-1 flex-none rounded-xl p-1.5 text-forest active:bg-neutral-100">
            <Headphones size={22} />
          </button>
        )}
        <input
          type="range"
          min={1}
          max={Math.max(1, mode === 'orig' ? pdfTotal : pageCount)}
          value={Math.min((mode === 'orig' ? pdfPage : page) + 1, Math.max(1, mode === 'orig' ? pdfTotal : pageCount))}
          onChange={(e) => (mode === 'orig' ? goPdf(Number(e.target.value) - 1) : goTo(Number(e.target.value) - 1))}
          aria-label="쪽 이동"
          className="h-6 min-w-0 flex-1 accent-forest"
        />
        <span className="w-24 flex-none text-right text-sm font-semibold tabular-nums text-forest" data-testid="pageinfo">
          {spread && pdfPage + 2 <= pdfTotal ? `${pdfPage + 1}–${pdfPage + 2}` : (mode === 'orig' ? pdfPage : page) + 1} / {mode === 'orig' ? Math.max(1, pdfTotal) : pageCount}쪽
        </span>
          </>
        )}
      </footer>
    </div>
  )
}
