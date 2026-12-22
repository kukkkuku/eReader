export interface Paragraph {
  /** 문단 글 */
  t: string
  /** true면 제목 */
  h?: boolean
}

/** 사진 속 단어의 글자와 위치(사진 픽셀 기준) */
export interface OcrWord {
  t: string
  x0: number
  y0: number
  x1: number
  y1: number
  /** 그 단어가 속한 줄의 높이(같은 줄의 단어는 글자 크기를 같게 하려고) */
  lh?: number
}

/** 사진 책의 한 장: 사진(JPEG 바이트) + 읽어 낸 단어 위치 */
export interface ImagePage {
  buf: ArrayBuffer
  type: string
  w: number
  h: number
  words: OcrWord[]
}

/** 서재 폴더 */
export interface Folder {
  id: string
  name: string
  createdAt: number
  /** 마지막으로 고친 시각(기기 간 동기화에서 더 늦게 고친 쪽을 따른다) */
  rev?: number
}

export interface BookMeta {
  id: string
  title: string
  /** 마지막으로 고친 시각(기기 간 동기화에서 더 늦게 고친 쪽을 따른다. 정렬에 쓰는 updatedAt과 별개) */
  rev?: number
  /** 표지(첫 쪽 그림, data URL) */
  cover?: string
  createdAt: number
  updatedAt: number
  /** 글자 수 */
  chars: number
  /** 전체 쪽수(마지막으로 읽은 화면 기준). exact가 false면 글자 수로 어림한 값 */
  pageCount: number
  pageCountExact: boolean
  /** 마지막으로 읽은 쪽(0부터) */
  lastPage: number
  /** 마지막으로 읽은 쪽의 첫 문단 번호(화면 크기가 바뀌어도 같은 자리로 돌아오기 위해) */
  lastPara: number
  /** 「여기까지 읽었어요」로 직접 표시한 자리: 문단 번호 · 그 문단 안의 글자 위치(화면 크기가 바뀌어도 같은 자리) */
  readMark?: { para: number; off: number }
  /** 같이 보는 영상(임베드) 주소 · 영상 높이(px) · 접힘 · 끔 */
  videoUrl?: string
  /** (유튜브 대본으로 만든 책) 대본 줄마다 [시작 초, 글]: 읽는 문장과 영상을 잇는다 */
  cues?: [number, string][]
  videoH?: number
  videoFold?: boolean
  videoOff?: boolean
  /** 마지막으로 읽은 때의 화면 · 글자 크기 조합. 같으면 쪽 번호를 그대로 쓴다 */
  lastSig?: string
  /** 재배열용 글에 원본 줄바꿈(\n)이 들어 있는지(예전에 만든 PDF 책은 없다 → 열 때 한 번 다시 읽어 채운다) */
  lineBreaks?: boolean
  /** 들어 있는 폴더(없으면 폴더 없음) */
  folderId?: string
  /** 기사(붙여넣은 글)의 출처: 원문 주소 · 표시할 이름(BBC 등) · 대표 이미지 주소 */
  articleUrl?: string
  sourceName?: string
  thumbUrl?: string
  /** 책의 종류: PDF(기본) · 사진을 읽어 만든 책 · 붙여넣은 글 */
  kind?: 'pdf' | 'images' | 'text'
  /** PDF 원본 파일을 이 기기에 저장해 두었는지(원본 레이아웃 보기에 필요) */
  hasFile?: boolean
  /** 마지막으로 본 방식: 원본(orig) 또는 글자만 뽑아 화면에 맞게 다시 짠 것(reflow) */
  mode?: 'orig' | 'reflow'
  /** 원본 보기에서 마지막으로 본 쪽(0부터) · 전체 쪽수 */
  pdfPage?: number
  pdfPages?: number
}

/** 책 안에서의 위치(원문 보기용): 원본 보기는 PDF 쪽(0부터), 재배열 보기는 문단 번호 */
export type WordLoc = { mode: 'orig'; page: number } | { mode: 'reflow'; para: number }

/** 단어장에 저장한 단어 */
export interface WordRecord {
  /** 사전 원형을 소문자로 한 것(중복 저장 방지용 키) */
  key: string
  word: string
  phonetic?: string
  audio?: string
  /** 한국어 뜻(번역이 끝난 뒤 채워질 수 있음) */
  ko?: string
  pos?: string
  /** 영어 뜻 한 줄 */
  enDef?: string
  /** 처음 눌렀던 문장 */
  sentence: string
  /** 눌렀던 모양 그대로(activities 등) */
  tapped: string
  bookId: string
  bookTitle: string
  savedAt: number
  /** 예전 버전의 자동 저장으로 들어온 단어면 true(지금은 직접 북마크한 단어만 저장) */
  auto?: boolean
  /** 단어를 눌렀던 책 안의 자리 */
  loc?: WordLoc
  /** 구동사로 저장한 경우: 문장에서 쓰인 동사 · 불변사 그대로(예: ["gave", "up"]). 빈칸 채우기의 정답이 된다 */
  phraseWords?: string[]
  /** 한국어 뜻의 출처(AI가 가장 정확, 무료 자동번역이 가장 낮음) */
  koSource?: 'gemini' | 'wiktionary' | 'mymemory' | 'builtin'
  /** 한국어 다른 뜻 */
  koOther?: string[]
  /** Wiktionary 번역표: 영어 뜻 한 줄 → 한국어 번역들 */
  koSenses?: { gloss: string; ko: string[] }[]
  /** 영어 뜻(품사별) */
  meanings?: { pos: string; defs: { def: string; example?: string }[] }[]
  /** 어원(영문) */
  etymology?: string
  /** 눌렀던 문장의 한국어 해석 */
  sentenceKo?: string
  /** 뜻 채우기를 마친 버전(없으면 예전 방식으로 저장된 단어) */
  enriched?: number
  /** 복습(간격 반복): 칸 0~5 · 다음 복습 시각 · 횟수 · 틀린 횟수 · 마지막 복습 */
  box?: number
  due?: number
  reps?: number
  lapses?: number
  lastReviewed?: number
  /** 마지막으로 고친 시각(기기 간 동기화) */
  rev?: number
}

/** 형광펜 · 메모. 재배열 보기의 문단(para) 안에서 start~end 글자 범위에 붙는다 */
export type NoteColor = 'yellow' | 'green' | 'pink' | 'blue' | 'none'
/** 메모(포스트잇)의 종이 색. 형광펜 색과 따로 고른다 */
export type PostitColor = 'yellow' | 'pink' | 'red' | 'blue' | 'purple' | 'green'
export interface Note {
  id: string
  bookId: string
  /** 문단 번호 */
  para: number
  start: number
  end: number
  /** 칠한 글(찾아 붙이기 위한 사본: 글자 수가 바뀌어도 이 글로 다시 찾는다) */
  text: string
  /** 형광펜 색(메모만 남기면 none) */
  color: NoteColor
  note?: string
  /** 메모(포스트잇) 종이 색. 없으면 형광펜 색(없으면 노랑)을 따른다 */
  postit?: PostitColor
  createdAt: number
  updatedAt: number
  rev?: number
}

/** AI에게 물어서 받아 온 답. 물어본 문장 옆에 표시하고, 책마다 모아 보고, 퀴즈로 다시 떠올린다 */
export interface AiAnswer {
  id: string
  bookId: string
  /** 재배열 보기에서 물은 문장의 자리(문단 번호 · 글자 범위). 원본 보기에서 물었으면 없다 */
  para?: number
  start?: number
  end?: number
  /** 원본 보기에서 물었으면 그 쪽 */
  page?: number
  /** 물어본 표현 · 그 표현이 든 문장 */
  phrase: string
  sentence: string
  /** 질문 이름(쉽게 풀어 줘 등) · 실제로 보낸 질문 */
  q: string
  ask: string
  /** 받아 온 답(글 그대로) */
  answer: string
  /** 답한 AI 이름 */
  by?: string
  /** 퀴즈: 알았어요 · 몰랐어요 횟수, 마지막으로 푼 시각 */
  ok?: number
  no?: number
  quizAt?: number
  createdAt: number
  updatedAt: number
  rev?: number
}
