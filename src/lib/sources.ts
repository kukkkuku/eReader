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

export interface FreeBook {
  title: string
  grade: Grade
  desc: string
  source: string
  url: string
  /** true면 PDF 파일로 바로 연결 */
  pdf: boolean
  /** 같은 책을 받을 수 있는 다른 곳(원래 사이트가 점검 중일 때) */
  alt?: { name: string; url: string }
}

// 모든 주소는 검색으로 실제 페이지가 확인된 것만 넣었다. 등급은 분량 · 문장 길이 · Project Gutenberg의 읽기 점수를 참고한 대략의 구분이다.
export const FREE_BOOKS: FreeBook[] = [
  // ---- 입문
  { title: 'Look at the animals', grade: '입문', desc: '짧고 반복되는 동물 이야기', source: 'African Storybook', url: 'https://global-asp.github.io/storybooks-kenya/stories/en/0002', pdf: false },
  { title: 'The Red Raincoat', grade: '입문', desc: '비를 기다리는 아이의 이야기', source: 'StoryWeaver / Pratham Books', url: 'https://freekidsbooks.org/wp-content/uploads/2016/12/The-Red-Raincoat.pdf', pdf: true },
  { title: 'A Beautiful Day', grade: '입문', desc: '그림과 짧은 문장으로 읽는 이야기', source: 'Book Dash', url: 'https://freekidsbooks.org/wp-content/uploads/2019/10/a-beautiful-day_pdf-Bookdash-FKB-stories.pdf', pdf: true },
  { title: 'Free graded readers (Paul Nation)', grade: '입문', desc: '어휘 수준별로 쓴 단계별 읽기책 · 저작권이 끝나 무료로 나눠 쓸 수 있어요', source: 'Victoria University of Wellington', url: 'https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/readers', pdf: false },
  { title: 'Free eBook Library (Oxford Owl)', grade: '입문', desc: '단계(Level)별 어린이 e북 100여 권 · 무료 가입 후 읽어요', source: 'Oxford Owl', url: 'https://home.oxfordowl.co.uk/reading/free-ebooks/', pdf: false },
  { title: 'LearnEnglish · A1 reading', grade: '입문', desc: '메뉴 · 안내문 · 시간표 같은 짧은 생활 글 읽기 · 가입 없이 무료', source: 'British Council', url: 'https://learnenglish.britishcouncil.org/free-resources/reading/a1', pdf: false },
  { title: 'News in Levels (Level 1)', grade: '입문', desc: '같은 뉴스를 3단계로 · Level 1은 가장 쉬운 1,000단어', source: 'News in Levels', url: 'https://www.newsinlevels.com/', pdf: false },
  { title: 'Storyline Online', grade: '입문', desc: '배우가 그림책을 읽어 주는 영상 · 듣기 연습을 겸해요', source: 'SAG-AFTRA Foundation', url: 'https://storylineonline.net/', pdf: false },
  // ---- 초급
  { title: 'Free stories (A1+ ~ B2)', grade: '초급', desc: '단계가 표시된 짧은 이야기를 PDF로 받아요', source: 'Read Stories Learn English', url: 'https://readstories-learnenglish.com/reading-comprehension-free-materials', pdf: false },
  { title: 'The Velveteen Rabbit', grade: '초급', desc: '낡은 장난감 토끼의 짧고 따뜻한 이야기', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/11757', pdf: false, alt: { name: 'Wikisource', url: 'https://en.wikisource.org/wiki/The_Velveteen_Rabbit' } },
  { title: 'The Wonderful Wizard of Oz', grade: '초급', desc: '모험 이야기 · 읽기 점수가 「쉬움」으로 표시된 판', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/43936', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/ebooks/l-frank-baum/the-wonderful-wizard-of-oz' } },
  { title: 'Little Wizard Stories of Oz', grade: '초급', desc: '오즈 세계의 아주 짧은 이야기 모음', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/25519', pdf: false },
  { title: 'Free Kids Books · English level', grade: '초급', desc: '「Beginner / Intermediate」 영어 수준으로 골라 PDF를 받아요', source: 'Free Kids Books', url: 'https://freekidsbooks.org/', pdf: false },
  { title: 'LearnEnglish · A2 reading', grade: '초급', desc: '이메일 · 공지 같은 짧은 글과 이해 문제 · 가입 없이 무료', source: 'British Council', url: 'https://learnenglish.britishcouncil.org/free-resources/reading/a2', pdf: false },
  { title: 'ESL Reading · Young Learners levels', grade: '초급', desc: '수준(레벨)별로 나뉜 읽기 자료', source: 'ESL Reading', url: 'https://younglearners.eslreading.org/teachersguide/levels.html', pdf: false },
  // ---- 초중급
  { title: 'Aesop’s Fables', grade: '초중급', desc: '한 편씩 읽기 좋은 짧은 우화', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/53103', pdf: false, alt: { name: 'Wikisource', url: 'https://en.wikisource.org/wiki/Fables_(Aesop)' } },
  { title: 'The Jungle Book', grade: '초중급', desc: '모글리 이야기 · 읽기 점수는 「쉬움」이지만 옛 표현이 조금 있어요', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/236', pdf: false },
  { title: 'Peter Pan (Peter and Wendy)', grade: '초중급', desc: '네버랜드 모험 · 이야기가 빨리 흘러가요', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/16', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/ebooks/j-m-barrie/peter-and-wendy' } },
  { title: 'A Christmas Carol', grade: '초중급', desc: '짧은 중편 · 이야기를 이미 알면 읽기 편해요', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/46', pdf: false },
  { title: 'The Little Prince · Charlotte’s Web 등 (글 + 오디오)', grade: '초중급', desc: '읽으면서 들을 수 있고 속도를 고를 수 있는 소설 · 어린이 고전', source: 'ESL-bits', url: 'https://esl-bits.net/Novellas.for.ESL.Students/Novellas.for.ESL.html', pdf: false },
  { title: 'LearnEnglish · A2–B1 stories', grade: '초중급', desc: '짧은 이야기와 연습 문제로 읽기 유창성을 키워요', source: 'British Council', url: 'https://learnenglish.britishcouncil.org/free-resources/general/story-zone/a2-b1', pdf: false },
  { title: 'Linguapress (graded readings)', grade: '초중급', desc: '학습자용으로 쓴 읽기 글 400여 개 · 무료', source: 'Linguapress', url: 'https://linguapress.com/free-online-esl', pdf: false },
  { title: 'Open Library · Children’s books', grade: '초중급', desc: 'Roald Dahl 같은 현대 어린이 책을 빌려 읽기 · 무료 계정 필요', source: 'Open Library (Internet Archive)', url: 'https://openlibrary.org/subjects/children', pdf: false },
  // ---- 중급
  { title: 'The Secret Garden', grade: '중급', desc: '일부 대화에 방언이 나오는 고전', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/113', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/ebooks/frances-hodgson-burnett/the-secret-garden' } },
  { title: 'Anne of Green Gables', grade: '중급', desc: '묘사와 대화가 풍부한 성장 소설', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/45', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/ebooks/l-m-montgomery/anne-of-green-gables' } },
  { title: 'The Adventures of Tom Sawyer', grade: '중급', desc: '사투리 대화가 많은 미국 고전', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/74', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/ebooks/mark-twain/the-adventures-of-tom-sawyer' } },
  // ---- 중상급
  { title: 'Alice’s Adventures in Wonderland', grade: '중상급', desc: '말장난과 고전 표현이 많은 소설', source: 'Planet eBook', url: 'https://www.planetebook.com/free-ebooks/alices-adventures-in-wonderland.pdf', pdf: true },
  { title: 'The Adventures of Sherlock Holmes', grade: '중상급', desc: '12편의 짧은 추리 단편 · 한 편씩 읽기 좋아요', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/1661', pdf: false, alt: { name: 'Standard Ebooks', url: 'https://standardebooks.org/collections/sherlock-holmes' } },
  // ---- 상급
  { title: 'Frankenstein', grade: '상급', desc: '긴 문장과 고전 어휘가 많은 소설', source: 'Project Gutenberg', url: 'https://www.gutenberg.org/ebooks/84', pdf: false },
]

export const FREE_SITES = [
  { name: 'Oxford Owl(무료 가입)', url: 'https://www.oxfordowl.co.uk/' },
  { name: 'Unite for Literacy(낭독)', url: 'https://www.uniteforliteracy.com/' },
  { name: 'Extensive Reading Foundation(무료 읽을거리)', url: 'https://erfoundation.org/wordpress/?p=3361' },
  { name: 'Free Graded Readers(단계별 읽기책 모음)', url: 'https://freegradedreaders.com' },
  { name: '서울도서관 외국어 전자책 · 오디오북(회원증 필요)', url: 'https://mediahub.seoul.go.kr/archives/2019736' },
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
