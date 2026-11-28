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
