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
  { name: 'British Council LearnEnglish · 읽기', from: '초급', to: '초급', kind: ['읽기'], desc: 'A1~C1 수준별 읽기 글과 이해 문제 · 가입 없이 무료 · A2~B1 짧은 이야기 코너도 있어요(글을 복사해 앱에 붙여넣어 읽어요)', url: 'https://learnenglish.britishcouncil.org/free-resources/reading' },
  { name: 'News in Levels', from: '초급', to: '초급', kind: ['읽기', '듣기'], desc: '같은 뉴스를 3단계로 · Level 1은 가장 쉬운 1,000단어, Level 3은 3,000단어 · 기사 주소를 앱에 붙여넣으면 본문과 영상을 가져와요', url: 'https://www.newsinlevels.com/' },
  { name: 'Global Grey Ebooks', from: '중급', to: '중급', kind: ['PDF', '읽기'], desc: '저작권이 끝난 고전 소설(Anne of Green Gables, The Secret Garden 등) · 가입 없이 온라인 읽기, PDF · EPUB · Kindle 다운로드 · 쉽게 다시 쓴 판이 아니라 원작이라 문장과 어휘가 어려울 수 있어요', url: 'https://www.globalgreyebooks.com/' },
  { name: 'Free Graded Readers (Paul Nation)', from: '초급', to: '초급', kind: ['PDF'], desc: '어휘 수준별로 쓴 단계별 읽기책 · 저작권이 끝나 무료로 나눠 쓸 수 있어요(freegradedreaders.com도 안내)', url: 'https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/readers' },
  { name: 'Project Gutenberg', from: '중급', to: '중급', kind: ['읽기'], desc: '저작권이 끝난 고전을 무료로 · 책마다 읽기 점수(Easy 등)가 있어 쉬운 책을 고를 수 있어요(점검으로 접속이 안 될 때가 있어요 · 안 되면 Global Grey Ebooks를 쓰세요)', url: 'https://www.gutenberg.org/' },
  { name: 'Standard Ebooks', from: '중상급', to: '중상급', kind: ['읽기'], desc: '고전을 읽기 좋게 다시 만든 무료 전자책(ePub) · 글자 크기를 바꿔 읽어요', url: 'https://standardebooks.org/ebooks' },
]

/** 분야별 읽을거리. 주소는 검색으로 실제 사이트가 확인된 것만 넣었다(검색 도구가 접근하지 못하는 사이트는 뺐다). 난이도(level)는 내 판단(어휘 · 문장 길이 기준)이며 측정값이 아니다. */
export const TOPICS = ['쉬운 영어', '뉴스·경제', '과학·기술·건강', '생각·문화', '디자인', '무료 책·PDF'] as const
export type Topic = (typeof TOPICS)[number]
/** 이 분야는 사이트 목록 대신 「무료 책·PDF」 화면(등급별 무료 사이트 모음)을 보여 준다 */
export const FREE_TOPIC: Topic = '무료 책·PDF'

export interface TopicSource {
  topic: Topic
  name: string
  level: string
  desc: string
  url: string
  /** 분야 안의 세부 갈래(예: 디자인의 「웹 · UX」) */
  sub?: string
  /** true면 글 목록을 앱 안에서 보여 주지 않고 사이트를 연다(가입이 필요하거나 글이 아닌 사이트) */
  external?: boolean
  /** 이 사이트에 영상(video)이나 PDF가 있는지(추천 화면의 표시 · 거르기용) */
  tags?: ('video' | 'pdf')[]
}

export const TOPIC_SOURCES: TopicSource[] = [
  // 쉬운 영어
  { topic: '쉬운 영어', name: 'BBC Learning English', level: '입문~', desc: '영국 BBC의 영어 학습 서비스 · 처음에 Easy / Medium / Hard로 수준을 골라 시작하고, 유튜브에는 약 6분짜리 짧은 영상도 많아요 · 글을 가져오면 BBC 오디오(MP3)가 같이 담겨요(영상은 BBC가 밖으로 내주지 않아요. 유튜브 주소를 「붙여넣기」에 넣으면 영상과 대본을 담아요)', url: 'https://www.bbc.co.uk/learningenglish', tags: ['video'] },
  { topic: '쉬운 영어', name: 'Breaking News English', level: '초급~중급', desc: '같은 주제의 글을 7단계 난이도로 골라요 · 레슨마다 PDF와 오디오(영국 · 미국식)가 있고 주 2회 새 글이 올라와요.', url: 'https://breakingnewsenglish.com/' , tags: ['pdf'] },
  { topic: '쉬운 영어', name: 'VOA Learning English', level: '초급~중급', desc: '영어 학습자를 위해 쉽게 쓴 뉴스와 이야기 · 보통 VOA보다 3분의 1쯤 느리게 읽어 주고, 과학 · 건강 · 교육 · 미국 역사 등 주제별로 골라요(글 · MP3 무료)', url: 'https://learningenglish.voanews.com/' , tags: ['video'] },
  { topic: '쉬운 영어', name: 'Simple English Wikipedia', level: '초급~중급', desc: '쉬운 단어와 짧은 문장으로 쓴 위키백과 · 궁금한 주제를 쉬운 영어로 먼저 읽어 보기 좋아요', url: 'https://simple.wikipedia.org/wiki/Main_Page' },
  { topic: '쉬운 영어', name: 'DOGO News', level: '초급~중급', desc: '어린이용 뉴스 · 기사마다 쉬운 판 / 원문 판을 고르고, 1~9학년 단계나 글자 수로도 거를 수 있어요.', url: 'https://www.dogonews.com/' },
  { topic: '쉬운 영어', name: 'TIME for Kids', level: '초급~중급', desc: '학년(K-1 · 2 · 3-4 · 5-6)으로 고르는 어린이 뉴스 · 주요 기사는 3단계 난이도로 나와요 · 일부는 구독이 필요해요.', url: 'https://www.timeforkids.com/' },
  { topic: '쉬운 영어', name: 'Lingua.com', level: '입문~중상급', desc: 'A1~C1 짧은 글에 퀴즈가 붙어 있고 글 · 문제를 PDF로 내려받아요 · 많은 글이 유료(프리미엄)라 무료로 열리는 글만 읽을 수 있어요.', url: 'https://lingua.com/english/reading/', tags: ['pdf'] },
  { topic: '생각·문화', sub: 'TED', name: 'TED Talks', level: '중급~', desc: '목록에서 강연을 고르면 대본(시간 표시는 지워서)과 영상을 같이 서재에 담아요 · 유튜브 영상은 주소를 「붙여넣기」에 넣으면 돼요', url: 'https://www.ted.com/talks?sort=popular', tags: ['video'] },
  { topic: '생각·문화', sub: 'TED', name: 'TED-Ed', level: '중급', desc: '5분 안팎의 애니메이션 레슨 · 목록에서 레슨을 고르면 대본과 유튜브 영상을 같이 담아요(읽는 화면 위에 영상) · 대본이 없는 레슨은 설명 글을 가져와요', url: 'https://ed.ted.com/lessons', tags: ['video'] },
  // 뉴스 · 시사
  { topic: '뉴스·경제', sub: '뉴스', name: 'The Guardian', level: '상급', desc: '국제 뉴스와 심층 기사를 읽어요.', url: 'https://www.theguardian.com/' },
  { topic: '뉴스·경제', sub: '뉴스', name: 'CNN 10 (CNN Student News)', level: '중급', desc: '학생용으로 만든 10분 뉴스 · CNN은 가장 최근 방송의 대본 한 편만 올려 두어서(지난 방송 대본은 없어요) 「글 보기」를 누르면 오늘의 대본을 가져와요 · 앱에서는 그날 영상도 같이 담아요(파일이 커서 Wi-Fi에서 보세요)', url: 'https://www.cnn10.com/', tags: ['video'] },
  { topic: '뉴스·경제', sub: '뉴스', name: 'BBC News', level: '중상급', desc: '영국 BBC의 국제 · 영국 뉴스 · 기사마다 짧고 문장이 단정해서 독해 연습에 좋아요 · 일부 기사는 사이트가 막아 가져오기가 안 될 수 있어요.', url: 'https://www.bbc.com/news' },
  { topic: '뉴스·경제', sub: '뉴스', name: 'NPR Short Wave', level: '중급', desc: '과학 이야기를 짧게 들려주는 NPR 팟캐스트 · 회차마다 방송 글(대본) 페이지가 있어서 듣고 읽기 좋아요.', url: 'https://www.npr.org/series/771339648/short-wave', tags: ['video'] },
  // 디자인
  { topic: '디자인', sub: '건축 · 인테리어 · 제품 · 그래픽', name: 'Dezeen', level: '중급', desc: '건축 · 인테리어 · 제품 · 그래픽 디자인 뉴스 · 소식형이라 글이 짧고 사진이 많아요', url: 'https://www.dezeen.com/design/' },
  { topic: '디자인', sub: '디자인 전반 · 그래픽', name: 'Eye on Design (AIGA)', level: '중상급', desc: '미국 최대 비영리 디자인 단체(AIGA)의 매체 · 디자이너가 겪는 이슈와 문화를 다루는 에세이형 글 · 일부 글은 무료, 주간 뉴스레터도 있어요', url: 'https://eyeondesign.aiga.org/' },
  { topic: '디자인', sub: '웹 · UX 연구', name: 'Nielsen Norman Group (NN/G)', level: '중급', desc: '연구에 기반한 UX · 사용성 글(예: 10가지 사용성 원칙) · UX를 처음 하는 사람에게는 어려울 수 있어요 · 무료 연구 보고서도 있어요', url: 'https://www.nngroup.com/articles/' },
  { topic: '디자인', sub: '웹 · UX · 제품 디자인', name: 'UX Collective', level: '중급', desc: 'Medium의 독립 디자인 매체 · UX · 제품 · 비주얼 디자인 의견 글과 주간 뉴스레터', url: 'https://uxdesign.cc/' },
  // 과학 · 우주
  { topic: '과학·기술·건강', sub: '과학·우주', name: 'Science News Explores', level: '초중급~중급', desc: '미국 Society for Science가 만드는 학생용 과학 뉴스 · 기사가 350~800단어로 짧고 어려운 낱말 풀이(Power Words)가 붙어요', url: 'https://www.snexplores.org/' },
  { topic: '과학·기술·건강', sub: '과학·우주', name: 'NASA', level: '중급', desc: '우주 탐사 · 우주정거장 · 천문 소식을 NASA가 직접 알려요 · 소식형이라 글이 짧아요', url: 'https://www.nasa.gov/news/recently-published/' },
  { topic: '과학·기술·건강', sub: '과학·우주', name: 'Popular Science', level: '중급', desc: '1872년에 시작한 과학 · 기술 매체 · 일상의 과학을 쉽게 풀어 주는 설명 글과 최신 소식', url: 'https://www.popsci.com/' },
  // 기술 · AI
  { topic: '과학·기술·건강', sub: '기술·AI', name: 'TechCrunch', level: '중급', desc: '스타트업 · 투자 · 기술 소식 · 소식형이라 글이 짧고 비즈니스 용어가 많이 나와요', url: 'https://techcrunch.com/' },
  { topic: '과학·기술·건강', sub: '기술·AI', name: 'MIT Technology Review', level: '중상급', desc: 'AI · 기후 기술 · 바이오 등 새 기술을 분석하는 글 · 주제별 뉴스레터도 있고, 일부 글은 구독이 필요할 수 있어요', url: 'https://www.technologyreview.com/' },
  // 비즈니스 · 경제
  { topic: '뉴스·경제', sub: '경제', name: 'NPR Planet Money', level: '중급', desc: '경제를 이야기처럼 풀어 주는 팟캐스트 · 방송 글(대본)이 올라와 있어서 듣고 읽기 좋아요', url: 'https://www.npr.org/podcasts/510289/planet-money' },
  { topic: '뉴스·경제', sub: '경제', name: 'Fast Company', level: '중상급', desc: '기업 · 혁신 · 디자인 · 리더십 기사 · 해마다 Innovation by Design 어워드를 소개해요', url: 'https://www.fastcompany.com/' },
  // 건강
  { topic: '과학·기술·건강', sub: '건강', name: 'NHS', level: '초급~중급', desc: '영국 국민보건서비스(NHS)의 건강 정보 · 식사 · 운동 · 질환을 쉬운 말로 설명해요', url: 'https://www.nhs.uk/' },
  { topic: '과학·기술·건강', sub: '건강', name: 'Harvard Health Publishing', level: '중급', desc: '하버드 의대의 건강 정보 · 건강하게 오래 사는 법 · 질환별 글', url: 'https://www.health.harvard.edu/' },
  // 심리 · 생각
  { topic: '생각·문화', sub: '심리·생각', name: 'Greater Good Magazine', level: '중급', desc: '버클리대 Greater Good 센터의 행복 · 친절 · 관계 · 마음챙김에 관한 글', url: 'https://greatergood.berkeley.edu/' },
  { topic: '생각·문화', sub: '심리·생각', name: 'Farnam Street', level: '중상급', desc: 'Shane Parrish의 사고법 블로그 · 멘탈 모델 · 의사결정 · 배우는 법에 관한 글', url: 'https://fs.blog/' },
  { topic: '생각·문화', sub: '심리·생각', name: 'Big Think', level: '중상급', desc: '과학 · 철학 · 비즈니스 · 문화를 가로지르는 아이디어 글과 영상 · 칼럼별로 골라 읽어요', url: 'https://bigthink.com/' },
  // 문화 · 예술 · 책
  { topic: '생각·문화', sub: '문화·예술·책', name: 'Open Culture', level: '중급', desc: '무료 강의 · 영화 · 오디오북 · 전자책을 모아 소개하는 사이트 · 문화 소식 글이 짧아요', url: 'https://www.openculture.com/', tags: ['video'] },
  { topic: '생각·문화', sub: '문화·예술·책', name: 'Colossal', level: '중급', desc: '현대미술 · 공예 · 사진 · 디자인 작업을 소개하는 독립 아트 매거진 · 사진이 많아 글이 짧아요', url: 'https://www.thisiscolossal.com/' },
  { topic: '생각·문화', sub: '문화·예술·책', name: 'Literary Hub', level: '중상급', desc: '서평 · 책 발췌 · 에세이 · 추천 도서 목록 · 이번 주 서평 모음(Book Marks)도 있어요', url: 'https://lithub.com/' },
  // 역사
  { topic: '생각·문화', sub: '역사', name: 'History.com', level: '중급', desc: '「This Day in History」로 하루에 한 건씩 짧게 읽기 좋아요 · 시대 · 사건별 글도 있어요', url: 'https://www.history.com/this-day-in-history' },
  { topic: '생각·문화', sub: '역사', name: 'Smithsonian Magazine', level: '중상급', desc: '역사 · 고고학 · 과학 · 예술 · 문화 기사 · 「Smart News」로 짧은 소식부터 읽어요', url: 'https://www.smithsonianmag.com/' },
  // 환경
  { topic: '과학·기술·건강', sub: '환경', name: 'Grist', level: '중급', desc: '기후 · 환경 · 정의를 다루는 비영리 매체 · 읽기 쉬운 문체의 해설이 많아요', url: 'https://grist.org/' },
  // 여행 · 자연
  { topic: '과학·기술·건강', sub: '여행·자연', name: 'Atlas Obscura', level: '중급', desc: '세계의 숨은 명소와 독특한 장소 이야기 · 장소마다 짧은 설명이 있어서 끊어 읽기 좋아요', url: 'https://www.atlasobscura.com/' },
  { topic: '과학·기술·건강', sub: '여행·자연', name: 'National Geographic', level: '중급', desc: '동물 · 자연 · 과학 · 탐험 기사 · 사진이 많아요 · 일부 글은 구독이 필요할 수 있어요', url: 'https://www.nationalgeographic.com/' },
  // 스포츠 · 음악
  { topic: '뉴스·경제', sub: '스포츠', name: 'ESPN', level: '중급', desc: '미국 스포츠(NBA · NFL · MLB)와 축구 소식 · 속보 문체의 짧은 기사가 많아요', url: 'https://www.espn.com/' },
]
