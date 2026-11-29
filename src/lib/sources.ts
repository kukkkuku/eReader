// 무료 영어 읽을거리 목록. 주소는 모두 외부 사이트로 가는 링크일 뿐이고, 내용은 가져오지 않는다.
// (직접 PDF 주소는 검색으로 실제 파일이 확인된 것만 `pdf: true`로 둔다. 나머지는 그 책의 제공 페이지)

export type Grade = '입문' | '초급' | '초중급' | '중급' | '중상급' | '상급'

/** 등급 순서 · 설명(대략의 CEFR 수준). 사이트마다 기준이 달라 어디까지나 참고용이다 */
export const GRADES: { grade: Grade; cefr: string; desc: string; sweet?: boolean }[] = [
  { grade: '입문', cefr: 'A1', desc: '그림책 · 아주 짧고 반복되는 문장' },
  { grade: '초급', cefr: 'A2', desc: '짧은 동화 · 쉬운 단어로 이어 읽기', sweet: true },
  { grade: '초중급', cefr: 'A2~B1', desc: '우화 · 모험담 · 한 편씩 끊어 읽기 좋은 책', sweet: true },
  { grade: '중급', cefr: 'B1', desc: '대화 · 묘사가 늘어나는 장편 고전' },
  { grade: '중상급', cefr: 'B2', desc: '말장난 · 고전 표현 · 긴 문장' },
  { grade: '상급', cefr: 'C1', desc: '긴 문장과 고전 어휘' },
]

export type SiteKind = 'PDF' | '읽기' | '듣기' | '빌려 읽기'

/** 무료로 읽을거리를 모아 둔 사이트(책 한 권이 아니라 여러 권이 모여 있는 곳). from~to = 이 사이트가 다루는 등급 범위 */
export interface FreeSite {
  name: string
  from: Grade
  to: Grade
  kind: SiteKind[]
  desc: string
  url: string
}

const gi = (x: Grade) => GRADES.findIndex((y) => y.grade === x)
/** 사이트가 그 등급을 다루는지 */
export const coversGrade = (s: FreeSite, grade: Grade) => gi(grade) >= gi(s.from) && gi(grade) <= gi(s.to)
export const gradeRange = (s: FreeSite) => (s.from === s.to ? s.from : `${s.from}~${s.to}`)

// 모든 주소는 검색으로 실제 사이트가 확인된 것만 넣었다. 사이트마다 등급은 「가장 잘 맞는 하나」만 붙이고(한 사이트가 여러 등급에 나오지 않게), 넓게 걸친 범위는 설명에 적었다.
// 배열 순서 = 「쓸 만하고 유명한 순」: 앱에서 바로 쓸 수 있는지(PDF · 글 붙여넣기) · 무료로 바로 열리는지 · 얼마나 널리 추천되는지를 보고 내가 정한 순서이며, 조회수 같은 측정값은 아니다.
export const FREE_SITES_LIST: FreeSite[] = [
  { name: 'StoryWeaver', from: '입문', to: '입문', kind: ['PDF', '읽기'], desc: '인도 Pratham Books의 무료 어린이 독서 플랫폼 · 자체 Reading Level 1~4로 고르고 온라인 읽기와 PDF 다운로드 · Level 4가 미국 학년 4와 같지는 않아요', url: 'https://storyweaver.org.in/' },
  { name: 'Oxford Owl 무료 e북 라이브러리', from: '입문', to: '입문', kind: ['읽기'], desc: '3~11세용 단계별 리더스(Oxford Reading Tree 등) · 무료 가입 후 온라인으로 읽어요 · PDF 다운로드는 아니고 영국식 영어 책이 중심이에요', url: 'https://home.oxfordowl.co.uk/reading/free-ebooks/' },
  { name: 'British Council LearnEnglish · 읽기', from: '초급', to: '초급', kind: ['읽기'], desc: 'A1~C1 수준별 읽기 글과 이해 문제 · 가입 없이 무료 · A2~B1 짧은 이야기 코너도 있어요(글을 복사해 앱에 붙여넣어 읽어요)', url: 'https://learnenglish.britishcouncil.org/free-resources/reading' },
  { name: 'News in Levels', from: '초급', to: '초급', kind: ['읽기', '듣기'], desc: '같은 뉴스를 3단계로 · Level 1은 가장 쉬운 1,000단어, Level 3은 3,000단어 · 기사 주소를 앱에 붙여넣으면 본문을 가져와요', url: 'https://www.newsinlevels.com/' },
  { name: 'Global Grey Ebooks', from: '중급', to: '중급', kind: ['PDF', '읽기'], desc: '저작권이 끝난 고전 소설(Anne of Green Gables, The Secret Garden 등) · 가입 없이 온라인 읽기, PDF · EPUB · Kindle 다운로드 · 쉽게 다시 쓴 판이 아니라 원작이라 문장과 어휘가 어려울 수 있어요', url: 'https://www.globalgreyebooks.com/' },
  { name: 'African Storybook', from: '입문', to: '입문', kind: ['PDF', '읽기'], desc: '영어를 포함한 여러 언어의 그림책을 무료로 · 온라인으로 읽거나 내려받아 오프라인에서, 인쇄용 자료도 있어요', url: 'https://www.africanstorybook.org/' },
  { name: 'Book Dash', from: '입문', to: '입문', kind: ['PDF', '읽기'], desc: '무료 영어 그림책 · 책 전체를 읽고 내려받을 수 있어요 · 긴 챕터북보다 그림책이 중심이에요', url: 'https://bookdash.org/' },
  { name: 'Free Graded Readers (Paul Nation)', from: '초급', to: '초급', kind: ['PDF'], desc: '어휘 수준별로 쓴 단계별 읽기책 · 저작권이 끝나 무료로 나눠 쓸 수 있어요(freegradedreaders.com도 안내)', url: 'https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/readers' },
  { name: 'Open Library', from: '중급', to: '중급', kind: ['빌려 읽기'], desc: '어린이 책부터 현대 책까지 빌려 읽기(1회 1명) · 무료 계정 필요 · 앱으로 가져오는 파일은 아니에요', url: 'https://openlibrary.org/subjects/children' },
  { name: 'Project Gutenberg', from: '중급', to: '중급', kind: ['읽기'], desc: '저작권이 끝난 고전을 무료로 · 책마다 읽기 점수(Easy 등)가 있어 쉬운 책을 고를 수 있어요(점검으로 접속이 안 될 때가 있어요 · 안 되면 Global Grey Ebooks를 쓰세요)', url: 'https://www.gutenberg.org/' },
  { name: 'Libby (도서관 전자책 · 오디오북)', from: '중급', to: '중급', kind: ['빌려 읽기', '듣기'], desc: '도서관 회원증으로 최신 책과 오디오북을 무료로 빌려요(서울도서관 회원증도 연결 가능)', url: 'https://libbyapp.com/' },
  { name: 'Standard Ebooks', from: '중상급', to: '중상급', kind: ['읽기'], desc: '고전을 읽기 좋게 다시 만든 무료 전자책(ePub) · 글자 크기를 바꿔 읽어요', url: 'https://standardebooks.org/ebooks' },
]

export interface NewsSource {
  name: string
  level: string
  desc: string
  url: string
}

export const NEWS_SOURCES: NewsSource[] = [
  { name: 'BBC Learning English', level: '입문~', desc: '영국 BBC의 영어 학습 서비스 · 처음에 Easy / Medium / Hard로 수준을 골라 시작하고, 유튜브에는 약 6분짜리 짧은 영상도 많아요.', url: 'https://www.bbc.co.uk/learningenglish' },
  { name: 'Breaking News English', level: '초급~중급', desc: '같은 주제의 글을 난이도와 음원 속도에 맞춰 골라요.', url: 'https://breakingnewsenglish.com/' },
  { name: 'CNN 5 Things', level: '중급', desc: '주요 뉴스 다섯 가지를 짧게 듣는 팟캐스트예요.', url: 'https://www.cnn.com/audio/podcasts/5-things' },
  { name: 'TIME', level: '중상급', desc: '국제 뉴스 원문으로 독해를 연습해요.', url: 'https://time.com/' },
  { name: 'The Guardian', level: '상급', desc: '국제 뉴스와 심층 기사를 읽어요.', url: 'https://www.theguardian.com/' },
]

/** 디자인 매체 · 아티클. 주소는 검색으로 실제 사이트가 확인된 것만 넣었다. 난이도(level)는 내 판단(전문 용어 · 문장 길이 기준)이며 측정값이 아니다. */
export interface DesignSource {
  name: string
  field: string
  level: string
  desc: string
  url: string
}

export const DESIGN_SOURCES: DesignSource[] = [
  { name: 'Eye on Design (AIGA)', field: '디자인 전반 · 그래픽', level: '중상급', desc: '미국 최대 비영리 디자인 단체(AIGA)의 매체 · 디자이너가 겪는 이슈와 문화를 다루는 에세이형 글 · 일부 글은 무료, 주간 뉴스레터도 있어요', url: 'https://eyeondesign.aiga.org/' },
  { name: 'Dezeen', field: '건축 · 인테리어 · 제품 · 그래픽', level: '중급', desc: '건축 · 인테리어 · 제품 · 그래픽 디자인 뉴스 · 소식형이라 글이 짧고 사진이 많아요', url: 'https://www.dezeen.com/design/' },
  { name: 'PRINT Magazine', field: '그래픽 디자인 · 브랜딩', level: '중급', desc: '2017년 인쇄를 마치고 온라인 전용이 된 그래픽 디자인 매체 · 브랜딩 · 타이포그래피 · 일러스트 · 포스터 · 패키지 등 분야별 글과 디자이너 인터뷰 · 글 날짜는 직접 확인하세요', url: 'https://www.printmag.com/all-articles/' },
  { name: 'Creative Review', field: '광고 · 브랜딩 · 디자인', level: '중상급', desc: '광고 · 브랜드 디자인 작업과 업계 분석(Creative Insight) · 분기별 인쇄판이 있고, 일부 글은 구독이 필요할 수 있어요', url: 'https://www.creativereview.co.uk/all-articles/' },
  { name: 'Smashing Magazine', field: '웹 · UX', level: '상급', desc: '웹 디자인 · UX 글이 깊이 있기로 알려진 온라인 매거진 · 기술 용어가 많아요', url: 'https://www.smashingmagazine.com/' },
  { name: 'Nielsen Norman Group (NN/G)', field: '웹 · UX 연구', level: '중급', desc: '연구에 기반한 UX · 사용성 글(예: 10가지 사용성 원칙) · UX를 처음 하는 사람에게는 어려울 수 있어요 · 무료 연구 보고서도 있어요', url: 'https://www.nngroup.com/articles/' },
  { name: 'UX Collective', field: '웹 · UX · 제품 디자인', level: '중급', desc: 'Medium의 독립 디자인 매체 · UX · 제품 · 비주얼 디자인 의견 글과 주간 뉴스레터', url: 'https://uxdesign.cc/' },
  { name: 'UX Planet', field: '웹 · UX', level: '중상급', desc: '연구에 기반한 UX 글이 이해하기 쉽게 쓰였다고 소개돼요', url: 'https://uxplanet.org/' },
  { name: 'Hongkiat · 디자이너를 위한 무료 온라인 매거진 모음', field: '매체 모음(정리 글)', level: '—', desc: '디자이너가 볼 만한 무료 온라인 매거진을 한 글에 정리한 목록이에요(다른 매체를 더 찾을 때)', url: 'https://www.hongkiat.com/blog/42-free-online-magazines-for-designers/' },
  { name: 'Creative Bloq · 읽을 만한 디자인 잡지 10선', field: '매체 모음(정리 글)', level: '—', desc: '읽을 만한 디자인 잡지 10곳을 소개한 글이에요(다른 매체를 더 찾을 때)', url: 'https://www.creativebloq.com/features/10-ace-design-magazines-to-add-to-your-reading-list' },
]
