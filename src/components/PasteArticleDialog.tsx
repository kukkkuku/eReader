import { useEffect, useState } from 'react'
import { articleFromHtml, checkArticle, isUrl, type Article, type ArticlePart } from '../lib/article'
import { mediaKind } from '../lib/media'
import { canBrowse, openNativeBrowser } from '../lib/nativeBridge'
import { parseTedUrl, parseYoutubeId } from '../lib/ted'
import { createTextBook } from '../lib/bookBuilders'
import Dialog from './Dialog'
import FetchBox from './FetchBox'
import ParagraphTrim from './ParagraphTrim'

/** 영어 기사(글)를 붙여넣어 서재에 책으로 추가 */
export default function PasteArticleDialog({ onClose, onAdded, initialUrl, initialPage }: { onClose: () => void; onAdded: (id: string) => void; initialUrl?: string; initialPage?: { url: string; html: string } }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [url, setUrl] = useState(initialUrl ?? '')
  const [fetched, setFetched] = useState(false)
  // 주소로 가져온 기사의 출처 주소 · 대표 이미지
  const [src, setSrc] = useState<{ url: string; image?: string; cues?: [number, string][] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [trimming, setTrimming] = useState(false) // 문단 정리 창
  const [parts, setParts] = useState<ArticlePart[] | null>(null) // 가져온 모든 문단(자동으로 뺀 것 포함)
  const partsBody = parts ? parts.filter((x) => !x.off).map((x) => x.t).join('\n\n') : null
  const partsLive = !!parts && text.trim() === partsBody // 본문 칸이 가져온 그대로일 때만 자동으로 뺀 문단을 보여 준다
  const autoOff = partsLive ? parts!.filter((x) => x.off).length : 0
  const [withVideo, setWithVideo] = useState(true) // 영상(오디오)이 있으면 같이 보기
  const [rawHead, setRawHead] = useState('') // 서비스가 실제로 돌려준 글의 앞부분(진단용)
  const [pageMedia, setPageMedia] = useState<string | undefined>() // 가져온 기사 페이지에서 찾은 영상 · 오디오 파일(VOA 등)
  const [needScript, setNeedScript] = useState<string | undefined>() // 영상은 찾았는데 대본이 아직 없는 유튜브 영상 번호
  // 입력한 주소 · 본문 칸에 붙여넣은 주소 · 가져온 기사의 출처 주소 중 TED 영상 주소가 있으면 그것
  const ted = parseTedUrl(url) ?? (isUrl(text) ? parseTedUrl(text) : null) ?? (src ? parseTedUrl(src.url) : null)
  // TED는 가져온 영상 파일(대본 시각과 맞음)이 있으면 그것, 없으면 TED 플레이어
  const mediaUrl = (ted && pageMedia && mediaKind(pageMedia) === 'video' ? pageMedia : undefined) ?? ted?.embed ?? pageMedia
  const isAudio = mediaKind(mediaUrl) === 'audio'
  const check = text.trim().length >= 30 && !isUrl(text) ? checkArticle(text) : null

  const applyFetched = (a: Article, u: string) => {
    setPageMedia(a.video)
    setRawHead(a.raw ?? '')
    setParts(a.parts ?? null)
    setTitle((t) => t || a.title)
    setNeedScript(a.needScript)
    setText((t) => a.body || (isUrl(t) ? '' : t)) // 대본 없이 영상만 찾았으면 이미 붙여넣은 글은 그대로 둔다
    setSrc({ url: u, image: a.image, cues: a.cues })
    setFetched(!!a.body)
  }

  /** (아이폰 앱) 앱 안 브라우저에서 넘어온 화면으로 본문을 채운다 */
  const applyPage = (page: { url: string; html: string }) => {
    const yt = parseYoutubeId(page.url)
    const from = yt ? `https://www.youtube.com/watch?v=${yt}` : page.url // 화면을 열 때 붙인 설정은 떼고 담는다
    setError('')
    setUrl(from)
    articleFromHtml(page.html, page.url).then(
      (a) => applyFetched(a, from),
      (e) => {
        setNeedScript((s) => yt ?? s)
        setError((e as Error).message || '본문을 읽지 못했어요.')
      },
    )
  }
  /** (아이폰 앱) 유튜브 화면을 열고, 「이 글 가져오기」를 누르면 펼쳐진 영어 대본을 가져온다 */
  const openYoutube = (id: string) =>
    openNativeBrowser('유튜브', `https://www.youtube.com/watch?v=${id}&app=desktop&hl=en&persist_hl=1`, (r) => {
      if (r) applyPage(r)
    })

  // (아이폰 앱) 앱 안 브라우저에서 가져온 페이지로 바로 본문을 만든다
  useEffect(() => {
    if (!initialPage) return
    applyPage(initialPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const add = async () => {
    setError('')
    setBusy(true)
    try {
      onAdded(await createTextBook(title, text, { url: src?.url ?? (ted ? ted.page : undefined), imageUrl: src?.image, videoUrl: mediaUrl && withVideo ? mediaUrl : undefined, cues: src?.cues }))
    } catch (e) {
      setError((e as Error).message || '추가하지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      title="영어 기사 붙여넣기"
      onClose={onClose}
      closeDisabled={busy}
      fit
      testId="paste-article"
      closeTestId="paste-close"
      footer={
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy || text.trim().length < 10}
          data-testid="article-add"
          className="w-full rounded-2xl bg-forest py-3 font-semibold text-white disabled:opacity-60"
        >
          {busy ? '추가 중…' : check?.level === 'warn' ? '그래도 서재에 추가' : '서재에 추가'}
        </button>
      }
    >
    {ted && (
      <div className="mb-2 flex-none rounded-xl bg-forest-soft px-3 py-2.5" data-testid="ted-found">
        <p className="text-[14px] font-bold text-forest">TED 영상을 찾았어요</p>
        <p className="mt-0.5 text-xs leading-snug text-neutral-600">TED 페이지의 대본을 문단 그대로 가져와요. 자동으로 안 되면 스크립트를 직접 복사해 아래 본문 칸에 붙여넣어도 돼요(영상은 그대로 같이 담겨요).</p>
        <p className="mt-1 text-xs leading-snug text-neutral-600">
          복사하는 법: TED 페이지에서 「Read transcript」 → 글을 길게 눌러 전체 선택 → 복사.{' '}
          <a href={ted.transcript} target="_blank" rel="noreferrer" className="font-semibold text-forest underline" data-testid="ted-open">
            TED에서 스크립트 열기
          </a>
        </p>
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[14px] font-semibold">
          <input type="checkbox" checked={withVideo} onChange={(e) => setWithVideo(e.target.checked)} data-testid="ted-with-video" className="h-5 w-5 accent-forest" />
          영상도 같이 보기
        </label>
      </div>
    )}
    {!ted && needScript && (
      <div className="mb-2 flex-none rounded-xl bg-forest-soft px-3 py-2.5" data-testid="youtube-found">
        <p className="text-[14px] font-bold text-forest">유튜브 영상이에요 · 대본을 가져올게요</p>
        {canBrowse() ? (
          <>
            <p className="mt-0.5 text-xs leading-snug text-neutral-600">아래 단추를 누르면 유튜브가 열려요. 거기서 「이 글 가져오기」를 누르면 영어 대본을 펼쳐서 가져와요. 영어 자막이 있는 영상만 돼요.</p>
            <button type="button" onClick={() => openYoutube(needScript)} data-testid="youtube-open" className="mt-2 w-full rounded-xl bg-forest px-4 py-2.5 text-[15px] font-semibold text-white">
              유튜브에서 대본 가져오기
            </button>
          </>
        ) : (
          <p className="mt-0.5 text-xs leading-snug text-neutral-600">
            유튜브에서 영상 설명의 「스크립트 표시」를 눌러 글을 복사한 다음 아래 본문 칸에 붙여넣어 주세요(시간 표시는 자동으로 지워요). 영상은 같이 담겨요.
          </p>
        )}
      </div>
    )}
    {!ted && pageMedia && !needScript && (
      <div className="mb-2 flex-none rounded-xl bg-forest-soft px-3 py-2.5" data-testid="media-found">
        <p className="text-[14px] font-bold text-forest">{isAudio ? '오디오를 찾았어요' : '영상을 찾았어요'}</p>
        <p className="mt-0.5 text-xs leading-snug text-neutral-600">
          이 페이지의 {isAudio ? '오디오' : '영상'}이에요. 담으면 읽는 화면 위에 {isAudio ? '재생 막대' : '영상'}이 나와요(인터넷이 필요하고, 사이트가 막으면 재생이 안 될 수 있어요).{/warnermediacdn/.test(pageMedia) && ' 화질이 높은 파일이라 10분에 600MB쯤 써요. Wi-Fi에서 보세요.'}
        </p>
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[14px] font-semibold">
          <input type="checkbox" checked={withVideo} onChange={(e) => setWithVideo(e.target.checked)} data-testid="media-with" className="h-5 w-5 accent-forest" />
          {isAudio ? '오디오도 같이 듣기' : '영상도 같이 보기'}
        </label>
      </div>
    )}
    <FetchBox
      url={url}
      onUrl={setUrl}
      autoStart={!!initialUrl}
      onFetched={applyFetched}
    />
    <label className="mt-3 block flex-none text-[15px] font-semibold" htmlFor="art-title">
      제목 (선택)
    </label>
    <input
      id="art-title"
      value={title}
      onChange={(e) => setTitle(e.target.value)}
      className="mt-1 w-full flex-none rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
    />
    <div className="mt-3 flex flex-none items-center justify-between gap-2">
      <label className="block text-[15px] font-semibold" htmlFor="art-body">
        영어 기사 본문
      </label>
      {(text.split(/\n\s*\n/).filter((x) => x.trim()).length >= 2 || autoOff > 0) && (
        <button type="button" onClick={() => setTrimming(true)} data-testid="trim-open" className="flex-none rounded-full border border-forest/40 px-3 py-1 text-xs font-bold text-forest active:bg-forest-soft">
          {autoOff > 0 ? `문단별로 정리 · 자동으로 뺀 글 ${autoOff}` : '문단별로 정리'}
        </button>
      )}
    </div>
    {/* 남는 높이를 이 칸이 채운다(화면이 크면 길어지고 작으면 줄어듦) */}
    <textarea
      id="art-body"
      value={text}
      onChange={(e) => setText(e.target.value)}
      data-testid="article-body"
      className="mt-1 min-h-[6rem] w-full flex-1 resize-none rounded-xl border border-neutral-300 px-3 py-2.5 font-serif text-[15px] leading-relaxed"
    />
    {isUrl(text) && (
      <div className="mt-2 flex-none rounded-xl bg-amber-50 px-3 py-2.5" data-testid="url-in-body">
        <p className="mb-2 text-sm text-amber-900">붙여넣은 것이 기사 <b>주소</b>예요. 본문을 가져올까요?</p>
        <FetchBox
          url={text.trim()}
          hideInput
          onFetched={applyFetched}
        />
      </div>
    )}
    {check && (
      <div
        className={`mt-2 flex-none rounded-xl px-3 py-2 text-[13px] leading-snug ${check.level === 'ok' ? 'bg-forest-soft text-neutral-700' : 'bg-amber-50 text-amber-900'}`}
        role="status"
        data-testid={fetched ? 'fetch-done' : 'text-check'}
        data-level={check.level}
      >
        <p className={`font-bold ${check.level === 'ok' ? 'text-forest' : 'text-amber-800'}`}>
          {fetched ? '본문을 가져왔어요 · ' : ''}
          {check.level === 'ok' ? '읽을 글로 보여요' : '확인이 필요해요'} ({check.words}단어 · {check.paras}문단)
        </p>
        {check.notes.map((n) => (
          <p key={n} className="mt-0.5" data-testid="check-note">
            · {n}
          </p>
        ))}
        <p className="mt-1 truncate text-neutral-500" data-testid="check-first">
          처음: {check.first}
        </p>
        <p className="truncate text-neutral-500" data-testid="check-last">
          끝: {check.last}
        </p>
        {fetched && rawHead && (
          <details className="mt-1 text-neutral-600" data-testid="raw-details">
            <summary className="cursor-pointer font-semibold">실제로 읽혀 온 글 보기(확인용)</summary>
            <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[12px]">{rawHead}</pre>
          </details>
        )}
        {check.level === 'warn' ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="text-amber-900">해결: 필요 없는 줄을 지우거나 →</span>
            <button type="button" onClick={() => setTrimming(true)} data-testid="check-trim" className="rounded-full border border-amber-700/40 bg-white px-3 py-1 text-xs font-bold text-amber-900 active:bg-amber-100">
              문단별로 정리
            </button>
          </div>
        ) : null}
        {check.level === 'warn' && <p className="mt-1 text-neutral-500">그냥 담아도 읽을 수는 있어요.</p>}
      </div>
    )}
    {error && (
      <p className="mt-2 flex-none rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
        {error}
      </p>
    )}
    {trimming && (
      <ParagraphTrim
        text={text}
        parts={partsLive ? parts! : undefined}
        onClose={() => setTrimming(false)}
        onDone={(t, np) => {
          setText(t)
          setParts(np)
          setTrimming(false)
        }}
      />
    )}
    </Dialog>
  )
}
