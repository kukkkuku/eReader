// 무료 영어 읽을거리 목록. 주소는 모두 외부 사이트로 가는 링크일 뿐이고, 내용은 가져오지 않는다.
// (직접 PDF 주소는 검색으로 실제 파일이 확인된 것만 `pdf: true`로 둔다. 나머지는 그 책의 제공 페이지)

export interface FreeBook {
  title: string
  /** 난이도 · 한 줄 설명 · 제공처 */
  level: string
  desc: string
  source: string
  url: string
  /** true면 PDF 파일로 바로 연결 */
  pdf: boolean
}

export const FREE_BOOKS: FreeBook[] = [
  {
    title: 'Look at the animals',
    level: '입문 · Level 1',
    desc: '짧고 반복되는 동물 이야기',
    source: 'African Storybook',
    url: 'https://global-asp.github.io/storybooks-kenya/stories/en/0002',
    pdf: false,
  },
  {
    title: 'The Red Raincoat',
    level: '입문 · Level 1',
    desc: '비를 기다리는 아이의 이야기',
    source: 'StoryWeaver / Pratham Books',
    url: 'https://freekidsbooks.org/wp-content/uploads/2016/12/The-Red-Raincoat.pdf',
    pdf: true,
  },
  {
    title: 'A Beautiful Day',
    level: '입문',
    desc: '그림과 짧은 문장으로 읽는 이야기',
    source: 'Book Dash',
    url: 'https://freekidsbooks.org/wp-content/uploads/2019/10/a-beautiful-day_pdf-Bookdash-FKB-stories.pdf',
    pdf: true,
  },
  {
    title: 'Aesop’s Fables',
    level: '초중급',
    desc: '한 편씩 읽기 좋은 짧은 우화',
    source: 'Project Gutenberg',
    url: 'https://www.gutenberg.org/ebooks/53103',
    pdf: false,
  },
  {
    title: 'The Secret Garden',
    level: '중급',
    desc: '일부 대화에 방언이 나오는 고전',
    source: 'Project Gutenberg',
    url: 'https://www.gutenberg.org/ebooks/113',
    pdf: false,
  },
  {
    title: 'Alice’s Adventures in Wonderland',
    level: '중상급',
    desc: '말장난과 고전 표현이 많은 소설',
    source: 'Planet eBook',
    url: 'https://www.planetebook.com/free-ebooks/alices-adventures-in-wonderland.pdf',
    pdf: true,
  },
  {
    title: 'Frankenstein',
    level: '상급',
    desc: '긴 문장과 고전 어휘가 많은 소설',
    source: 'Project Gutenberg',
    url: 'https://www.gutenberg.org/ebooks/84',
    pdf: false,
  },
]

export const FREE_SITES = [
  { name: 'Oxford Owl(무료 가입)', url: 'https://www.oxfordowl.co.uk/' },
  { name: 'Unite for Literacy(낭독)', url: 'https://www.uniteforliteracy.com/' },
]

export interface NewsSource {
  name: string
  level: string
  desc: string
  url: string
}

export const NEWS_SOURCES: NewsSource[] = [
  { name: 'BBC Learning English', level: '입문', desc: '뉴스에 나오는 표현을 예문과 함께 익혀요.', url: 'https://www.bbc.co.uk/learningenglish' },
  { name: 'Breaking News English', level: '초급~중급', desc: '같은 주제의 글을 난이도와 음원 속도에 맞춰 골라요.', url: 'https://breakingnewsenglish.com/' },
  { name: 'CNN 5 Things', level: '중급', desc: '주요 뉴스 다섯 가지를 짧게 듣는 팟캐스트예요.', url: 'https://www.cnn.com/audio/podcasts/5-things' },
  { name: 'TIME', level: '중상급', desc: '국제 뉴스 원문으로 독해를 연습해요.', url: 'https://time.com/' },
  { name: 'The Guardian', level: '상급', desc: '국제 뉴스와 심층 기사를 읽어요.', url: 'https://www.theguardian.com/' },
]
