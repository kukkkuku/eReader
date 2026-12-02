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

/** 분야별 읽을거리. 주소는 검색으로 실제 사이트가 확인된 것만 넣었다(검색 도구가 접근하지 못하는 사이트는 뺐다). 난이도(level)는 내 판단(어휘 · 문장 길이 기준)이며 측정값이 아니다. */
export const TOPICS = ['쉬운 영어', '뉴스·시사', '무료 책·PDF', '디자인', '과학·우주', '기술·AI', '비즈니스·경제', '건강', '심리·생각', '문화·예술·책', '역사', '환경', '여행·자연', '스포츠·음악'] as const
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
}

export const TOPIC_SOURCES: TopicSource[] = [
  // 쉬운 영어
  { topic: '쉬운 영어', name: 'BBC Learning English', level: '입문~', desc: '영국 BBC의 영어 학습 서비스 · 처음에 Easy / Medium / Hard로 수준을 골라 시작하고, 유튜브에는 약 6분짜리 짧은 영상도 많아요.', url: 'https://www.bbc.co.uk/learningenglish' },
  { topic: '쉬운 영어', name: 'Breaking News English', level: '초급~중급', desc: '같은 주제의 글을 난이도와 음원 속도에 맞춰 골라요.', url: 'https://breakingnewsenglish.com/' },
  { topic: '쉬운 영어', name: 'VOA Learning English', level: '초급~중급', desc: '영어 학습자를 위해 쉽게 쓴 뉴스와 이야기 · 보통 VOA보다 3분의 1쯤 느리게 읽어 주고, 과학 · 건강 · 교육 · 미국 역사 등 주제별로 골라요(글 · MP3 무료)', url: 'https://learningenglish.voanews.com/' },
  { topic: '쉬운 영어', name: 'VOA Learning English · 다른 목록 화면', level: '초급~중급', desc: 'VOA 사이트의 또 다른 목록 화면(learningenglish.voanews.com/z/6042)에서 기사를 골라요 · 첫 화면에 걸린 기사 몇 개 대신 이 목록에서 골라 보세요(목록 창 위에 이 화면의 제목이 나와요)', url: 'https://learningenglish.voanews.com/z/6042' },
  { topic: '쉬운 영어', name: 'Simple English Wikipedia', level: '초급~중급', desc: '쉬운 단어와 짧은 문장으로 쓴 위키백과 · 궁금한 주제를 쉬운 영어로 먼저 읽어 보기 좋아요', url: 'https://simple.wikipedia.org/wiki/Main_Page' },
  { topic: '쉬운 영어', name: 'CommonLit', level: '중급~중상급', desc: '학년별 읽기 지문이 수천 편 · 원어민 학생용이라 초급자에게는 어려울 수 있어요 · 일부는 무료 가입이 필요할 수 있어요', url: 'https://www.commonlit.org/en', external: true },
  { topic: '쉬운 영어', name: 'TED Talks', level: '중급~', desc: '목록에서 강연을 고르면 대본(시간 표시는 지워서)과 영상을 같이 서재에 담아요 · 강연마다 대본이 있어요', url: 'https://www.ted.com/talks' },
  // 뉴스 · 시사
  { topic: '뉴스·시사', name: 'CNN 5 Things', level: '중급', desc: '주요 뉴스 다섯 가지를 짧게 듣는 팟캐스트예요.', url: 'https://www.cnn.com/audio/podcasts/5-things' },
  { topic: '뉴스·시사', name: 'TIME', level: '중상급', desc: '국제 뉴스 원문으로 독해를 연습해요.', url: 'https://time.com/' },
  { topic: '뉴스·시사', name: 'The Guardian', level: '상급', desc: '국제 뉴스와 심층 기사를 읽어요.', url: 'https://www.theguardian.com/' },
  // 디자인
  { topic: '디자인', sub: '건축 · 인테리어 · 제품 · 그래픽', name: 'Dezeen', level: '중급', desc: '건축 · 인테리어 · 제품 · 그래픽 디자인 뉴스 · 소식형이라 글이 짧고 사진이 많아요', url: 'https://www.dezeen.com/design/' },
  { topic: '디자인', sub: '디자인 전반 · 그래픽', name: 'Eye on Design (AIGA)', level: '중상급', desc: '미국 최대 비영리 디자인 단체(AIGA)의 매체 · 디자이너가 겪는 이슈와 문화를 다루는 에세이형 글 · 일부 글은 무료, 주간 뉴스레터도 있어요', url: 'https://eyeondesign.aiga.org/' },
  { topic: '디자인', sub: '그래픽 디자인 · 브랜딩', name: 'PRINT Magazine', level: '중급', desc: '2017년 인쇄를 마치고 온라인 전용이 된 그래픽 디자인 매체 · 브랜딩 · 타이포그래피 · 일러스트 · 포스터 · 패키지 등 분야별 글과 디자이너 인터뷰 · 글 날짜는 직접 확인하세요', url: 'https://www.printmag.com/all-articles/' },
  { topic: '디자인', sub: '광고 · 브랜딩 · 디자인', name: 'Creative Review', level: '중상급', desc: '광고 · 브랜드 디자인 작업과 업계 분석(Creative Insight) · 분기별 인쇄판이 있고, 일부 글은 구독이 필요할 수 있어요', url: 'https://www.creativereview.co.uk/all-articles/' },
  { topic: '디자인', sub: '웹 · UX 연구', name: 'Nielsen Norman Group (NN/G)', level: '중급', desc: '연구에 기반한 UX · 사용성 글(예: 10가지 사용성 원칙) · UX를 처음 하는 사람에게는 어려울 수 있어요 · 무료 연구 보고서도 있어요', url: 'https://www.nngroup.com/articles/' },
  { topic: '디자인', sub: '웹 · UX · 제품 디자인', name: 'UX Collective', level: '중급', desc: 'Medium의 독립 디자인 매체 · UX · 제품 · 비주얼 디자인 의견 글과 주간 뉴스레터', url: 'https://uxdesign.cc/' },
  { topic: '디자인', sub: '웹 · UX', name: 'UX Planet', level: '중상급', desc: '연구에 기반한 UX 글이 이해하기 쉽게 쓰였다고 소개돼요', url: 'https://uxplanet.org/' },
  { topic: '디자인', sub: '웹 · UX', name: 'Smashing Magazine', level: '상급', desc: '웹 디자인 · UX 글이 깊이 있기로 알려진 온라인 매거진 · 기술 용어가 많아요', url: 'https://www.smashingmagazine.com/' },
  { topic: '디자인', sub: '매체 모음(정리 글)', name: 'Hongkiat · 디자이너를 위한 무료 온라인 매거진 모음', level: '—', desc: '디자이너가 볼 만한 무료 온라인 매거진을 한 글에 정리한 목록이에요(다른 매체를 더 찾을 때)', url: 'https://www.hongkiat.com/blog/42-free-online-magazines-for-designers/', external: true },
  { topic: '디자인', sub: '매체 모음(정리 글)', name: 'Creative Bloq · 읽을 만한 디자인 잡지 10선', level: '—', desc: '읽을 만한 디자인 잡지 10곳을 소개한 글이에요(다른 매체를 더 찾을 때)', url: 'https://www.creativebloq.com/features/10-ace-design-magazines-to-add-to-your-reading-list', external: true },
  // 과학 · 우주
  { topic: '과학·우주', name: 'Science News Explores', level: '초중급~중급', desc: '미국 Society for Science가 만드는 학생용 과학 뉴스 · 기사가 350~800단어로 짧고 어려운 낱말 풀이(Power Words)가 붙어요', url: 'https://www.snexplores.org/' },
  { topic: '과학·우주', name: 'NASA', level: '중급', desc: '우주 탐사 · 우주정거장 · 천문 소식을 NASA가 직접 알려요 · 소식형이라 글이 짧아요', url: 'https://www.nasa.gov/news/recently-published/' },
  { topic: '과학·우주', name: 'Popular Science', level: '중급', desc: '1872년에 시작한 과학 · 기술 매체 · 일상의 과학을 쉽게 풀어 주는 설명 글과 최신 소식', url: 'https://www.popsci.com/' },
  { topic: '과학·우주', name: 'Scientific American', level: '중상급', desc: '과학 뉴스와 전문가 해설 · 우주 · 건강 · 기술 분야별로 읽어요 · 일부 글은 구독이 필요할 수 있어요', url: 'https://www.scientificamerican.com/' },
  { topic: '과학·우주', name: 'Quanta Magazine', level: '상급', desc: '수학 · 이론물리 · 컴퓨터과학 · 생명과학을 깊이 있게 다루는 비영리 매체 · 개념이 어려워요', url: 'https://www.quantamagazine.org/' },
  { topic: '과학·우주', name: 'Nautilus', level: '상급', desc: '매달 한 가지 주제를 여러 각도로 풀어내는 과학 매거진 · 무료로는 한 달에 읽을 수 있는 글 수가 제한돼요', url: 'https://nautil.us/' },
  // 기술 · AI
  { topic: '기술·AI', name: 'TechCrunch', level: '중급', desc: '스타트업 · 투자 · 기술 소식 · 소식형이라 글이 짧고 비즈니스 용어가 많이 나와요', url: 'https://techcrunch.com/' },
  { topic: '기술·AI', name: 'MIT Technology Review', level: '중상급', desc: 'AI · 기후 기술 · 바이오 등 새 기술을 분석하는 글 · 주제별 뉴스레터도 있고, 일부 글은 구독이 필요할 수 있어요', url: 'https://www.technologyreview.com/' },
  // 비즈니스 · 경제
  { topic: '비즈니스·경제', name: 'NPR Planet Money', level: '중급', desc: '경제를 이야기처럼 풀어 주는 팟캐스트 · 방송 글(대본)이 올라와 있어서 듣고 읽기 좋아요', url: 'https://www.npr.org/podcasts/510289/planet-money' },
  { topic: '비즈니스·경제', name: 'Fast Company', level: '중상급', desc: '기업 · 혁신 · 디자인 · 리더십 기사 · 해마다 Innovation by Design 어워드를 소개해요', url: 'https://www.fastcompany.com/' },
  { topic: '비즈니스·경제', name: 'Harvard Business Review', level: '상급', desc: '경영 · 리더십 · 자기관리 글 · 「오늘의 경영 팁」 뉴스레터가 있고, 많은 글이 구독 전용이에요', url: 'https://hbr.org/' },
  // 건강
  { topic: '건강', name: 'NHS', level: '초급~중급', desc: '영국 국민보건서비스(NHS)의 건강 정보 · 식사 · 운동 · 질환을 쉬운 말로 설명해요', url: 'https://www.nhs.uk/' },
  { topic: '건강', name: 'Harvard Health Publishing', level: '중급', desc: '하버드 의대의 건강 정보 · 건강하게 오래 사는 법 · 질환별 글', url: 'https://www.health.harvard.edu/' },
  { topic: '건강', name: 'Mayo Clinic', level: '중급', desc: '증상 · 질환 · 검사 · 생활습관을 쉬운 말로 정리한 건강 정보(증상 사전 포함)', url: 'https://www.mayoclinic.org/' },
  { topic: '건강', name: 'Healthline', level: '중급', desc: '영양 · 생활습관 · 질환 설명 글 · 글마다 소제목이 잘 나뉘어 있어요', url: 'https://www.healthline.com/' },
  // 심리 · 생각
  { topic: '심리·생각', name: 'Greater Good Magazine', level: '중급', desc: '버클리대 Greater Good 센터의 행복 · 친절 · 관계 · 마음챙김에 관한 글', url: 'https://greatergood.berkeley.edu/' },
  { topic: '심리·생각', name: 'Psychology Today', level: '중급', desc: '전문가 블로그가 모인 심리 매체 · 습관 · 관계 · 감정 · 행복에 관한 글', url: 'https://www.psychologytoday.com/' },
  { topic: '심리·생각', name: 'Farnam Street', level: '중상급', desc: 'Shane Parrish의 사고법 블로그 · 멘탈 모델 · 의사결정 · 배우는 법에 관한 글', url: 'https://fs.blog/' },
  { topic: '심리·생각', name: 'Big Think', level: '중상급', desc: '과학 · 철학 · 비즈니스 · 문화를 가로지르는 아이디어 글과 영상 · 칼럼별로 골라 읽어요', url: 'https://bigthink.com/' },
  { topic: '심리·생각', name: 'Aeon', level: '상급', desc: '철학 · 심리 · 과학 · 역사를 길게 파고드는 에세이 · 학자와 작가가 쓴 글이라 어려워요', url: 'https://aeon.co/essays' },
  { topic: '심리·생각', name: 'The Marginalian', level: '상급', desc: 'Maria Popova가 혼자 쓰는 블로그(예전 Brain Pickings) · 과학 · 철학 · 시 · 그림책을 넘나드는 글 · 광고가 없어요', url: 'https://www.themarginalian.org/' },
  // 문화 · 예술 · 책
  { topic: '문화·예술·책', name: 'Open Culture', level: '중급', desc: '무료 강의 · 영화 · 오디오북 · 전자책을 모아 소개하는 사이트 · 문화 소식 글이 짧아요', url: 'https://www.openculture.com/' },
  { topic: '문화·예술·책', name: 'Colossal', level: '중급', desc: '현대미술 · 공예 · 사진 · 디자인 작업을 소개하는 독립 아트 매거진 · 사진이 많아 글이 짧아요', url: 'https://www.thisiscolossal.com/' },
  { topic: '문화·예술·책', name: 'Literary Hub', level: '중상급', desc: '서평 · 책 발췌 · 에세이 · 추천 도서 목록 · 이번 주 서평 모음(Book Marks)도 있어요', url: 'https://lithub.com/' },
  { topic: '문화·예술·책', name: 'Hyperallergic', level: '상급', desc: '미술 비평 · 전시 리뷰 · 의견 글 · 미술 용어와 비평 문체가 어려워요', url: 'https://hyperallergic.com/' },
  // 역사
  { topic: '역사', name: 'History.com', level: '중급', desc: '「This Day in History」로 하루에 한 건씩 짧게 읽기 좋아요 · 시대 · 사건별 글도 있어요', url: 'https://www.history.com/this-day-in-history' },
  { topic: '역사', name: 'Smithsonian Magazine', level: '중상급', desc: '역사 · 고고학 · 과학 · 예술 · 문화 기사 · 「Smart News」로 짧은 소식부터 읽어요', url: 'https://www.smithsonianmag.com/' },
  // 환경
  { topic: '환경', name: 'Grist', level: '중급', desc: '기후 · 환경 · 정의를 다루는 비영리 매체 · 읽기 쉬운 문체의 해설이 많아요', url: 'https://grist.org/' },
  { topic: '환경', name: 'Carbon Brief', level: '상급', desc: '기후 과학 · 정책 · 에너지를 데이터와 함께 분석하는 매체 · 용어가 전문적이에요', url: 'https://www.carbonbrief.org/' },
  { topic: '환경', name: 'Yale Environment 360', level: '상급', desc: '예일대 산림환경대학원의 환경 보도와 분석 · 기사가 길고 전문 용어가 있어요', url: 'https://e360.yale.edu/' },
  // 여행 · 자연
  { topic: '여행·자연', name: 'Atlas Obscura', level: '중급', desc: '세계의 숨은 명소와 독특한 장소 이야기 · 장소마다 짧은 설명이 있어서 끊어 읽기 좋아요', url: 'https://www.atlasobscura.com/' },
  { topic: '여행·자연', name: 'National Geographic', level: '중급', desc: '동물 · 자연 · 과학 · 탐험 기사 · 사진이 많아요 · 일부 글은 구독이 필요할 수 있어요', url: 'https://www.nationalgeographic.com/' },
  // 스포츠 · 음악
  { topic: '스포츠·음악', name: 'ESPN', level: '중급', desc: '미국 스포츠(NBA · NFL · MLB)와 축구 소식 · 속보 문체의 짧은 기사가 많아요', url: 'https://www.espn.com/' },
  { topic: '스포츠·음악', name: 'Rolling Stone', level: '중상급', desc: '음악 뉴스 · 인터뷰 · 리뷰 · 대중음악 용어와 속어가 나와요', url: 'https://www.rollingstone.com/music/music-news/' },
]
