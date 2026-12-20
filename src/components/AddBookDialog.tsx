import { useEffect, useRef, useState } from 'react'
import { ClipboardPaste, FileText, Image as ImageIcon, X } from 'lucide-react'
import { isUrl } from '../lib/article'
import Dialog from './Dialog'
import FetchBox from './FetchBox'
import { parseTedUrl } from '../lib/ted'
import { Cancelled, createImageBook, createTextBook, defaultImageTitle, statusKo, type BuildProgress } from '../lib/bookBuilders'
import { clipboardReadSupported, fromPasteEvent, readClipboard, type ClipContent } from '../lib/clipboard'
import { saveBook, saveFile } from '../lib/db'
import { extractPdf } from '../lib/pdfText'
import { pdfToPageImages } from '../lib/pdfScan'
import { estimatePages, newId, titleFromFileName } from '../lib/util'

interface Props {
  onClose: () => void
  onAdded: (id: string) => void
}

type View = 'choose' | 'photos' | 'text'
interface Photo {
  id: string
  blob: Blob
  url: string
}

export default function AddBookDialog({ onClose, onAdded }: Props) {
  const pdfRef = useRef<HTMLInputElement>(null)
  const imgRef = useRef<HTMLInputElement>(null)
  const [view, setView] = useState<View>('choose')
  const [busy, setBusy] = useState(false)
  const [pdfProgress, setPdfProgress] = useState<[number, number] | null>(null)
  const [build, setBuild] = useState<BuildProgress | null>(null)
  const [scan, setScan] = useState(false) // 스캔본 PDF를 사진으로 바꿔 읽는 중
  const [error, setError] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [fetched, setFetched] = useState(false)
  const [src, setSrc] = useState<{ url: string; image?: string; video?: string; cues?: [number, string][] } | null>(null)
  const [pasteBox, setPasteBox] = useState(false) // 「붙여넣기」 버튼이 안 먹을 때 길게 눌러 붙여넣는 칸
  const token = useRef({ cancelled: false })
  const photosRef = useRef<Photo[]>([])
  photosRef.current = photos

  // 닫을 때 사진 미리보기 주소를 풀어 준다
  useEffect(
    () => () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.url))
    },
    [],
  )

  // ---------- PDF ----------
  const pickPdf = async (file: File) => {
    setError('')
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('PDF 파일이 아니에요. 사진은 「사진 선택」이나 「붙여넣기」로 추가하세요.')
      return
    }
    setBusy(true)
    let scanning = false
    try {
      // 폰이 저장 공간을 마음대로 비우지 않도록 요청(허용 여부는 브라우저가 정함)
      void navigator.storage?.persist?.()
      const buf = await file.arrayBuffer()
      // pdf.js는 넘겨받은 바이트를 가져가 버리므로 글자 추출에는 복사본을 쓰고, 원본은 따로 저장한다
      const r = await extractPdf(buf.slice(0), (d, t) => setPdfProgress([d, t]))
      if (r.chars < Math.max(80, r.pageTotal * 20)) {
        // 글자층이 없는 스캔본: 쪽마다 사진으로 만들어(방향 바로잡기 · 펼침면 나누기) 글자 읽기로 책을 만든다
        setPdfProgress(null)
        setScan(true)
        scanning = true
        token.current = { cancelled: false }
        setBuild({ i: 0, n: r.pageTotal, status: 'checking orientation', p: 0 })
        const pages = await pdfToPageImages(buf.slice(0), setBuild, token.current)
        const id = await createImageBook(pages, titleFromFileName(file.name), setBuild, token.current)
        onAdded(id)
        return
      }
      const now = Date.now()
      const id = newId()
      let hasFile = false
      try {
        await saveFile(id, buf)
        hasFile = true
      } catch {
        /* 저장 공간이 모자라면 원본 없이 글자만 저장(원본 보기는 쓸 수 없음) */
      }
      await saveBook(
        {
          id,
          title: titleFromFileName(file.name),
          cover: r.cover,
          createdAt: now,
          updatedAt: now,
          chars: r.chars,
          pageCount: estimatePages(r.chars),
          pageCountExact: false,
          lastPage: 0,
          lastPara: 0,
          kind: 'pdf',
          hasFile,
          mode: hasFile ? 'orig' : 'reflow',
          lineBreaks: true,
        },
        r.paragraphs,
      )
      onAdded(id)
    } catch (e) {
      if (!(e instanceof Cancelled)) {
        console.error(e)
        setError(scanning ? (e as Error).message || '스캔본 PDF를 읽는 중 문제가 생겼어요.' : '파일을 읽는 중 문제가 생겼어요. 암호가 걸렸거나 깨진 PDF일 수 있어요.')
      }
    } finally {
      setBusy(false)
      setPdfProgress(null)
      setBuild(null)
      setScan(false)
      if (pdfRef.current) pdfRef.current.value = ''
    }
  }

  // ---------- 사진 · 붙여넣기 ----------
  const addImages = (blobs: Blob[]) => {
    const imgs = blobs.filter((b) => b.type.startsWith('image/') || b.type === '')
    if (!imgs.length) return
    setError('')
    setPasteBox(false)
    setPhotos((prev) => [...prev, ...imgs.map((blob) => ({ id: newId(), blob, url: URL.createObjectURL(blob) }))])
    setView('photos')
  }

  const takeContent = (c: ClipContent) => {
    if (c.images.length) addImages(c.images)
    else if (c.text.trim()) {
      setError('')
      setPasteBox(false)
      setText((t) => (view === 'text' && t ? `${t}\n\n${c.text}` : c.text))
      setView('text')
    } else setError('클립보드에 이미지나 글이 없어요. 사진을 먼저 복사해 주세요.')
  }

  const pasteFromClipboard = async () => {
    setError('')
    if (clipboardReadSupported()) {
      try {
        takeContent(await readClipboard())
        return
      } catch {
        /* 허락하지 않았거나 못 읽는 경우 → 아래 붙여넣기 칸 */
      }
    }
    setPasteBox(true)
  }

  // 길게 눌러 「붙여넣기」 · Ctrl/Cmd+V
  useEffect(() => {
    if (busy) return
    const onPaste = (e: ClipboardEvent) => {
      const c = fromPasteEvent(e)
      if (!c.images.length && !c.text.trim()) return
      // 입력칸(제목 · 글 붙여넣는 칸)에 글을 붙여넣는 것은 그대로 둔다
      const target = e.target as HTMLElement | null
      if (!c.images.length && target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      e.preventDefault()
      takeContent(c)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, view])

  const makePhotoBook = async () => {
    setError('')
    setBusy(true)
    token.current = { cancelled: false }
    try {
      void navigator.storage?.persist?.()
      const id = await createImageBook(
        photos.map((p) => p.blob),
        title,
        setBuild,
        token.current,
      )
      onAdded(id)
    } catch (e) {
      if (!(e instanceof Cancelled)) {
        console.error(e)
        setError((e as Error).message || '글자를 읽는 중 문제가 생겼어요.')
      }
    } finally {
      setBusy(false)
      setBuild(null)
    }
  }

  const makeTextBook = async () => {
    setError('')
    setBusy(true)
    try {
      onAdded(await createTextBook(title, text, { url: src?.url, imageUrl: src?.image, videoUrl: src?.video, cues: src?.cues }))
    } catch (e) {
      setError((e as Error).message || '책을 만들지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const gone = prev.find((p) => p.id === id)
      if (gone) URL.revokeObjectURL(gone.url)
      const next = prev.filter((p) => p.id !== id)
      if (!next.length) setView('choose')
      return next
    })
  }

  const overall = build ? Math.min(1, (build.i - 1 + (build.status === 'recognizing text' ? build.p : 0)) / build.n) : 0

  return (
    <Dialog
      title={view === 'photos' ? '사진으로 책 만들기' : view === 'text' ? '붙여넣은 글로 책 만들기' : '책 추가'}
      onClose={onClose}
      closeDisabled={busy}
      footer={
        view !== 'choose' || (busy && build) ? (
          <div className="flex justify-between gap-3">

    {busy && build ? (
      <button type="button" onClick={() => (token.current.cancelled = true)} className="rounded-2xl border border-neutral-200 px-5 py-3 font-semibold">
        취소
      </button>
    ) : (
      <button
        type="button"
        onClick={() => (view === 'choose' || busy ? onClose() : (setView('choose'), setError('')))}
        disabled={busy}
        className="rounded-2xl border border-neutral-200 px-5 py-3 font-semibold disabled:opacity-40"
      >
        {view === 'choose' ? '닫기' : '뒤로'}
      </button>
    )}
    {view === 'photos' && (
      <button
        type="button"
        onClick={() => void makePhotoBook()}
        disabled={busy || photos.length === 0}
        data-testid="make-photo-book"
        className="flex-1 rounded-2xl bg-forest px-5 py-3 font-semibold text-white disabled:opacity-60"
      >
        {busy ? '글자 읽는 중…' : '글자 읽고 책 만들기'}
      </button>
    )}
    {view === 'text' && (
      <button
        type="button"
        onClick={() => void makeTextBook()}
        disabled={busy || text.trim().length < 10}
        data-testid="make-text-book"
        className="flex-1 rounded-2xl bg-forest px-5 py-3 font-semibold text-white disabled:opacity-60"
      >
        책 만들기
      </button>
    )}
          </div>
        ) : undefined
      }
    >
      {/* ---------- 고르기 ---------- */}
      {view === 'choose' && (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-neutral-600">영어 책을 어떻게 추가할까요?</p>
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              onClick={() => pdfRef.current?.click()}
              disabled={busy}
              className="flex items-center gap-3 rounded-2xl bg-forest px-4 py-3.5 text-left font-semibold text-white disabled:opacity-60"
            >
              <FileText size={22} />
              <span>
                PDF 파일 선택
                <span className="block text-xs font-normal text-white/75">글자가 들어 있는 PDF · 원본 모양 그대로 볼 수 있어요</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => imgRef.current?.click()}
              disabled={busy}
              data-testid="pick-photos"
              className="flex items-center gap-3 rounded-2xl border-2 border-forest/30 px-4 py-3.5 text-left font-semibold text-forest active:bg-forest-soft disabled:opacity-60"
            >
              <ImageIcon size={22} />
              <span>
                사진 선택
                <span className="block text-xs font-normal text-neutral-500">사진 앱 · 카메라 · 파일에서. 여러 장을 모아 한 권으로</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => void pasteFromClipboard()}
              disabled={busy}
              data-testid="paste-clipboard"
              className="flex items-center gap-3 rounded-2xl border-2 border-forest/30 px-4 py-3.5 text-left font-semibold text-forest active:bg-forest-soft disabled:opacity-60"
            >
              <ClipboardPaste size={22} />
              <span>
                클립보드에서 붙여넣기
                <span className="block text-xs font-normal text-neutral-500">복사해 둔 사진이나 영어 글을 붙여넣어요</span>
              </span>
            </button>
          </div>
          {pasteBox && (
            <div
              contentEditable
              suppressContentEditableWarning
              data-testid="paste-box"
              inputMode="none"
              className="mt-3 rounded-2xl border-2 border-dashed border-forest/50 bg-forest-soft px-4 py-5 text-center text-sm font-semibold text-forest outline-none"
            >
              여기를 길게 눌러 「붙여넣기」를 선택하세요
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-neutral-400">
            파일 · 사진은 이 기기 안에서만 처리하고 어디에도 올리지 않아요. 사진의 글자를 처음 읽을 때 글자 읽기 데이터(약 7MB)를 한 번 내려받아요.
          </p>
        </>
      )}

      {/* ---------- 사진 모으기 ---------- */}
      {view === 'photos' && (
        <>
          <p className="mt-2 text-sm text-neutral-500">책의 쪽 순서대로 모아 주세요. ({photos.length}장)</p>
          <ul className="mt-3 grid grid-cols-3 gap-2" data-testid="photolist">
            {photos.map((p, i) => (
              <li key={p.id} className="relative aspect-[3/4] overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
                <img src={p.url} alt={`${i + 1}쪽`} className="h-full w-full object-cover" />
                <span className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-xs font-bold text-white">{i + 1}</span>
                {!busy && (
                  <button
                    type="button"
                    onClick={() => removePhoto(p.id)}
                    aria-label={`${i + 1}쪽 사진 빼기`}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                  >
                    <X size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!busy && (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => imgRef.current?.click()} className="flex-1 rounded-xl border border-forest/40 py-2.5 text-sm font-semibold text-forest">
                + 사진 추가
              </button>
              <button type="button" onClick={() => void pasteFromClipboard()} className="flex-1 rounded-xl border border-forest/40 py-2.5 text-sm font-semibold text-forest">
                + 붙여넣기
              </button>
            </div>
          )}
          {pasteBox && !busy && (
            <div
              contentEditable
              suppressContentEditableWarning
              data-testid="paste-box"
              inputMode="none"
              className="mt-3 rounded-2xl border-2 border-dashed border-forest/50 bg-forest-soft px-4 py-5 text-center text-sm font-semibold text-forest outline-none"
            >
              여기를 길게 눌러 「붙여넣기」를 선택하세요
            </div>
          )}
          <label className="mt-4 block text-sm font-semibold" htmlFor="booktitle">
            책 이름
          </label>
          <input
            id="booktitle"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={busy}
            placeholder={defaultImageTitle()}
            className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
          />
        </>
      )}

      {/* ---------- 붙여넣은 글 ---------- */}
      {view === 'text' && (
        <>
          <p className="mt-2 text-sm text-neutral-500">붙여넣은 영어 글이에요. 고쳐도 돼요. (원본 사진이 없어서 「재배열」 보기로 읽어요)</p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="text-area"
            style={{ height: 'clamp(7rem, 28dvh, 22rem)' }}
            className="mt-3 w-full rounded-xl border border-neutral-300 px-3 py-2.5 font-serif text-[15px] leading-relaxed"
          />
          {isUrl(text) && (
            <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2.5" data-testid="url-in-body">
              <p className="mb-2 text-sm text-amber-900">붙여넣은 것이 기사 <b>주소</b>예요. 본문을 가져올까요?</p>
              <FetchBox
                url={text.trim()}
                hideInput
                onFetched={(art) => {
                  if (art.needScript) return setError('유튜브 영상은 「추천」 화면 오른쪽 위의 「붙여넣기」에 주소를 넣어 주세요. 거기서 대본까지 가져와요.')
                  setSrc({ url: text.trim(), image: art.image, video: art.video ?? parseTedUrl(text)?.embed, cues: art.video ? art.cues : undefined })
                  setTitle((t) => t || art.title)
                  setText(art.body)
                  setFetched(true)
                }}
              />
            </div>
          )}
          {fetched && (
            <p className="mt-2 rounded-xl bg-forest-soft px-3 py-2 text-sm text-forest" role="status" data-testid="fetch-done">
              본문을 가져왔어요. 필요 없는 부분은 지우고 책을 만드세요.
            </p>
          )}
          <label className="mt-3 block text-sm font-semibold" htmlFor="booktitle2">
            책 이름
          </label>
          <input
            id="booktitle2"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="비워 두면 첫 문장으로"
            className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
          />
        </>
      )}

      {/* ---------- 진행 ---------- */}
      {busy && (pdfProgress || build) && (
        <div className="mt-4" role="status" data-testid="progress">
          <div className="h-2 overflow-hidden rounded-full bg-forest-soft">
            <div className="h-full bg-forest transition-all" style={{ width: `${(pdfProgress ? pdfProgress[0] / pdfProgress[1] : overall) * 100 || 4}%` }} />
          </div>
          <p className="mt-2 text-sm text-neutral-500">
            {pdfProgress
              ? `글자 읽는 중… ${pdfProgress[0]} / ${pdfProgress[1]}쪽`
              : build
                ? `${build.i} / ${build.n}장 · ${build.status === 'preparing' ? '사진 준비 중' : statusKo(build.status)}${build.p > 0 && build.p < 1 ? ` ${Math.round(build.p * 100)}%` : ''}`
                : ''}
          </p>
          {scan && (
            <p className="mt-1 text-xs leading-relaxed text-neutral-400" data-testid="scan-note">
              글자 정보가 없는 <b>스캔본 PDF</b>라서 쪽마다 사진으로 바꿔 글자를 읽어요. 쪽이 많으면 몇 분 걸리니 이 창을 닫지 말고 기다려 주세요. 옆으로 누운 쪽은 바로 세우고, 책 두 쪽이 펼쳐진 장은 두 쪽으로 나눠요.
            </p>
          )}
        </div>
      )}
      {busy && !pdfProgress && !build && <p className="mt-4 text-sm text-neutral-500">만드는 중…</p>}
      {error && (
        <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700" role="alert" data-testid="add-error">
          {error}
        </p>
      )}


      <input
        ref={pdfRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void pickPdf(f)
        }}
      />
      <input
        ref={imgRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="img-input"
        onChange={(e) => {
          addImages(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
    </Dialog>
  )
}
