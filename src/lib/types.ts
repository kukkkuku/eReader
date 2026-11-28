export interface Paragraph {
  /** 문단 글 */
  t: string
  /** true면 제목 */
  h?: boolean
}

export interface BookMeta {
  id: string
  title: string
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
  /** 마지막으로 읽은 때의 화면 · 글자 크기 조합. 같으면 쪽 번호를 그대로 쓴다 */
  lastSig?: string
}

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
  /** 자동 저장으로 들어온 단어면 true */
  auto?: boolean
}
