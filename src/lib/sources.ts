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

// 모든 주소는 검색으로 실제 사이트가 확인된 것만 넣었다. 등급 범위는 사이트가 밝힌 수준 · 읽기 점수 · 분량을 보고 정한 대략의 구분이다.
// 배열 순서 = 「유명하고 추천하는 순」. 얼마나 널리 알려져 있는지 · 학습 가이드에서 얼마나 자주 추천되는지 · 무료로 바로 쓸 수 있는지를 보고 내가 정한 순서이며, 조회수 같은 측정값은 아니다.
export const FREE_SITES_LIST: FreeSite[] = [
  { name: 'British Council LearnEnglish · 읽기', from: '입문', to: '중상급', kind: ['읽기'], desc: 'A1~C1 수준별 읽기 글과 이해 문제 · 가입 없이 무료 · A2~B1 짧은 이야기 코너도 있어요', url: 'https://learnenglish.britishcouncil.org/free-resources/reading' },
  { name: 'Open Library', from: '초중급', to: '상급', kind: ['빌려 읽기'], desc: '어린이 책부터 현대 책까지 빌려 읽기(1회 1명) · 무료 계정 필요', url: 'https://openlibrary.org/subjects/children' },
  { name: 'Libby (도서관 전자책 · 오디오북)', from: '초중급', to: '상급', kind: ['빌려 읽기', '듣기'], desc: '도서관 회원증으로 최신 책과 오디오북을 무료로 빌려요', url: 'https://libbyapp.com/' },
  { name: 'Oxford Owl 무료 e북 라이브러리', from: '입문', to: '초급', kind: ['읽기'], desc: '3~11세용 단계별 리더스(Oxford Reading Tree 등) · 무료 가입 후 온라인으로 읽어요 · PDF 다운로드는 아니고 영국식 영어 책이 중심이에요', url: 'https://home.oxfordowl.co.uk/reading/free-ebooks/' },
  { name: 'StoryWeaver', from: '입문', to: '초급', kind: ['PDF', '읽기'], desc: '인도 Pratham Books의 무료 어린이 독서 플랫폼 · 자체 Reading Level 1~4로 고르고 온라인 읽기와 다운로드 · Level 4가 미국 학년 4와 같지는 않아요', url: 'https://storyweaver.org.in/' },
  { name: 'African Storybook', from: '입문', to: '초급', kind: ['PDF', '읽기'], desc: '영어를 포함한 여러 언어의 그림책을 무료로 · 온라인으로 읽거나 내려받아 오프라인에서, 인쇄용 자료도 있어요', url: 'https://www.africanstorybook.org/' },
  { name: 'Book Dash', from: '입문', to: '초급', kind: ['PDF', '읽기'], desc: '무료 영어 그림책 · 책 전체를 읽고 내려받을 수 있어요 · 긴 챕터북보다 그림책이 중심이에요', url: 'https://bookdash.org/' },
  { name: 'Global Grey Ebooks', from: '중급', to: '상급', kind: ['PDF', '읽기'], desc: '저작권이 끝난 고전 소설(Anne of Green Gables, The Secret Garden 등) · 가입 없이 온라인 읽기, PDF · EPUB · Kindle 다운로드 · 쉽게 다시 쓴 판이 아니라 원작이라 문장과 어휘가 어려울 수 있어요', url: 'https://www.globalgreyebooks.com/' },
  { name: 'Unite for Literacy', from: '입문', to: '입문', kind: ['듣기', '읽기'], desc: '미국 어린이 독서 지원 프로그램 · 무료 디지털 그림책 600권 이상 · 가족 · 동물 · 자연 · 과학 · 일상생활 주제, 실제 사진을 쓴 정보책이 많아요 · 낭독도 있어요', url: 'https://www.uniteforliteracy.com/' },
  { name: 'News in Levels', from: '입문', to: '초중급', kind: ['읽기', '듣기'], desc: '같은 뉴스를 3단계로 · Level 1은 가장 쉬운 1,000단어, Level 3은 3,000단어', url: 'https://www.newsinlevels.com/' },
  { name: 'Storyline Online', from: '입문', to: '초급', kind: ['듣기'], desc: '배우가 그림책을 읽어 주는 영상 100여 편 · 듣기 연습을 겸해요', url: 'https://storylineonline.net/' },
  { name: 'Standard Ebooks', from: '중급', to: '상급', kind: ['읽기'], desc: '고전을 읽기 좋게 다시 만든 무료 전자책(ePub) · 글자 크기를 바꿔 읽어요', url: 'https://standardebooks.org/ebooks' },
  { name: 'Project Gutenberg', from: '중급', to: '상급', kind: ['읽기'], desc: '저작권이 끝난 고전을 무료로 · 책마다 읽기 점수(Easy 등)가 있어 쉬운 책을 고를 수 있어요(점검으로 접속이 안 될 때가 있어요 · 안 되면 Standard Ebooks나 Global Grey Ebooks를 쓰세요)', url: 'https://www.gutenberg.org/' },
  { name: 'ESL-bits', from: '초중급', to: '중상급', kind: ['읽기', '듣기'], desc: '어린 왕자 · 샬롯의 거미줄 · 오즈의 마법사 같은 소설을 글 + 오디오(속도 선택)로', url: 'https://esl-bits.net/Novellas.for.ESL.Students/Novellas.for.ESL.html' },
  { name: 'Free Graded Readers (Paul Nation)', from: '입문', to: '초중급', kind: ['PDF'], desc: '어휘 수준별로 쓴 단계별 읽기책 · 저작권이 끝나 무료로 나눠 쓸 수 있어요(freegradedreaders.com도 안내)', url: 'https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/readers' },
  { name: 'Free Kids Books', from: '입문', to: '초급', kind: ['PDF'], desc: '영어 수준(Beginner / Intermediate)으로 골라 받는 그림책 · 이야기책 PDF 모음', url: 'https://freekidsbooks.org/' },
  { name: 'Extensive Reading Foundation', from: '초급', to: '중급', kind: ['PDF', '읽기'], desc: '많이 읽기(다독) 재단이 모은 무료 읽을거리와 유용한 사이트 안내', url: 'https://erfoundation.org/wordpress/?p=3361' },
  { name: 'Read Stories Learn English', from: '초급', to: '중상급', kind: ['PDF', '읽기'], desc: 'A1+~B2 단계가 표시된 짧은 이야기를 PDF로 받아요', url: 'https://readstories-learnenglish.com/reading-comprehension-free-materials' },
  { name: 'Linguapress', from: '초중급', to: '중급', kind: ['읽기'], desc: '학습자용으로 쓴 읽기 글 400여 개 · 무료', url: 'https://linguapress.com/free-online-esl' },
  { name: 'Planet eBook', from: '중급', to: '상급', kind: ['PDF'], desc: '고전 소설을 PDF로 무료 제공(Alice’s Adventures in Wonderland 등)', url: 'https://www.planetebook.com/' },
  { name: '서울도서관 외국어 전자책 · 오디오북 안내', from: '초중급', to: '상급', kind: ['빌려 읽기'], desc: '서울도서관 회원증으로 Libby에서 영어 전자책 · 오디오북 빌리는 방법', url: 'https://mediahub.seoul.go.kr/archives/2019736' },
  { name: 'ESL Reading', from: '초급', to: '중급', kind: ['읽기'], desc: '어휘 · 문법 수준별로 나눈 학습자용 읽기 자료(레벨별 안내)', url: 'https://younglearners.eslreading.org/teachersguide/levels.html' },
  { name: 'Wikisource · 어린이 문학', from: '초급', to: '초중급', kind: ['읽기'], desc: 'Aesop 우화, The Velveteen Rabbit 같은 어린이 고전을 온라인으로', url: 'https://en.wikisource.org/wiki/Portal:Children%27s_literature' },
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
