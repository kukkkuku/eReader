// 내장 구동사 사전. 한 줄 = `구동사 | 목적어가 사이에 낄 수 있나(s=가능, -=불가) | 한국어 뜻 | 영어 뜻`
// 한국어 뜻은 쉼표로 여러 개. 자주 쓰는 구동사 위주이고, 문장에 따라 뜻이 달라질 수 있다.
export const PHRASAL_RAW = `
ask around|-|여기저기 물어보다|ask several people for information
ask out|s|데이트 신청하다|invite someone on a date
back up|s|뒷받침하다, 백업하다|support; make a copy
break down|s|고장 나다, 무너지다, 분석하다|stop working; collapse; analyse
break in|-|침입하다, 끼어들다|enter by force; interrupt
break into|-|~에 침입하다|enter illegally
break out|-|발발하다, 탈출하다|start suddenly; escape
break up|s|헤어지다, 해산하다, 쪼개다|end a relationship; split
bring about|s|초래하다|cause to happen
bring back|s|되돌려주다, 상기시키다|return; remind
bring down|s|무너뜨리다, 낮추다|cause to fall; reduce
bring up|s|키우다, (화제를) 꺼내다|raise a child; mention
build up|s|쌓아 올리다, 증가하다|increase gradually
burn down|s|전소시키다, 불에 타 무너지다|destroy by fire
call back|s|다시 전화하다|return a phone call
call off|s|취소하다|cancel
call on|-|방문하다, 요청하다|visit; ask
call up|s|전화하다, 소집하다|phone; summon
calm down|s|진정하다, 진정시키다|become less upset
carry on|-|계속하다|continue
carry out|s|수행하다, 실행하다|do; perform
catch up|-|따라잡다|reach the same level
catch up with|-|~을 따라잡다|reach someone ahead
check in|-|체크인하다|register on arrival
check out|s|확인해 보다, 체크아웃하다|examine; leave a hotel
cheer up|s|기운 내다, 힘을 북돋우다|become or make happier
clean up|s|청소하다, 정리하다|make tidy
clear up|s|정리하다, 해결하다, 날이 개다|tidy; solve; become clear
close down|s|폐쇄하다|stop operating
come across|-|우연히 마주치다|find by chance
come along|-|함께 가다, 진행되다|accompany; progress
come back|-|돌아오다|return
come down|-|내려오다, 떨어지다|descend; fall
come down with|-|(병에) 걸리다|become ill with
come in|-|들어오다|enter
come off|-|떨어져 나가다, 성공하다|detach; succeed
come on|-|어서, 힘내|hurry; encourage
come out|-|나오다, 드러나다|emerge; become known
come over|-|들르다|visit
come up|-|다가오다, 생기다|approach; arise
come up with|-|생각해 내다|think of an idea
count on|-|~을 믿다, 의지하다|rely on
cross out|s|줄을 그어 지우다|draw a line through
cut back|s|줄이다|reduce
cut down|s|줄이다, 베다|reduce; fell
cut down on|-|~을 줄이다|reduce consumption of
cut off|s|잘라 내다, 끊다|remove; disconnect
cut out|s|잘라 내다, 그만두다|remove; stop
deal with|-|다루다, 처리하다|handle
die down|-|잦아들다|become weaker
die out|-|멸종하다, 사라지다|disappear
dig up|s|파내다, 찾아내다|unearth; discover
do away with|-|없애다, 폐지하다|get rid of
do over|s|다시 하다|do again
dress up|-|옷을 차려입다|wear formal or fancy clothes
drop by|-|잠깐 들르다|visit briefly
drop in|-|불쑥 들르다|visit casually
drop off|s|내려 주다, 잠들다|deliver; fall asleep
drop out|-|중퇴하다, 그만두다|leave school or a course
drop out of|-|~을 중퇴하다|leave
eat out|-|외식하다|eat at a restaurant
end up|-|결국 ~하게 되다|finally be in a situation
fall apart|-|무너지다, 해체되다|break into pieces
fall behind|-|뒤처지다|fail to keep pace
fall down|-|넘어지다|drop to the ground
fall for|-|~에게 반하다, 속다|fall in love with; be tricked by
fall off|-|떨어지다, 줄다|decrease
fall out|-|사이가 틀어지다|quarrel
figure out|s|알아내다, 이해하다|understand; solve
fill in|s|채워 넣다, 대신하다|complete; substitute
fill out|s|(서식을) 작성하다|complete a form
fill up|s|가득 채우다|make full
find out|s|알아내다|discover
get along|-|사이좋게 지내다|have a good relationship
get along with|-|~와 잘 지내다|have good relations with
get around|-|돌아다니다, 피하다|move about; avoid
get away|-|도망치다, 벗어나다|escape
get away with|-|(처벌 없이) 모면하다|avoid punishment for
get back|-|돌아오다, 돌려받다|return; recover
get by|-|그럭저럭 살아가다|manage
get down|s|내려오다, 우울하게 하다|descend; depress
get in|-|들어가다, 도착하다|enter; arrive
get into|-|~에 들어가다|enter
get off|-|내리다, 떠나다|leave a vehicle
get on|-|타다, 지내다|board; progress
get on with|-|~와 잘 지내다, 계속하다|have good relations with; continue
get out|-|나가다, 빠져나오다|leave
get over|-|극복하다, 회복하다|recover from
get through|-|통과하다, 끝내다|finish; survive
get together|-|모이다|meet
get up|-|일어나다|rise from bed
give away|s|나눠 주다, 폭로하다|donate; reveal
give back|s|돌려주다|return
give in|-|굴복하다, 제출하다|surrender; submit
give off|s|(냄새 · 빛을) 내뿜다|emit
give out|s|나눠 주다, 고갈되다|distribute; run out
give up|s|포기하다, 그만두다|stop trying; quit
go after|-|뒤쫓다, 추구하다|chase; pursue
go ahead|-|진행하다, 먼저 하세요|proceed
go along with|-|~에 동의하다, 따르다|agree with
go away|-|떠나다, 사라지다|leave
go back|-|돌아가다|return
go by|-|지나가다|pass
go down|-|내려가다, 줄다|decrease; sink
go for|-|~을 선택하다, 노리다|choose; attempt
go off|-|울리다, 터지다, 상하다|ring; explode; spoil
go on|-|계속하다, 일어나다|continue; happen
go out|-|외출하다, 꺼지다|leave home; stop burning
go over|-|검토하다|review
go through|-|겪다, 검토하다|experience; examine
go up|-|올라가다, 오르다|rise
go without|-|~없이 지내다|manage without
grow up|-|자라다, 성장하다|become an adult
hand in|s|제출하다|submit
hand out|s|나눠 주다|distribute
hang on|-|잠깐 기다리다, 버티다|wait; endure
hang out|-|어울려 놀다|spend time
hang up|s|전화를 끊다, 걸어 놓다|end a call; suspend
hold back|s|참다, 억제하다|restrain
hold on|-|기다리다, 꽉 잡다|wait; grip
hold up|s|지연시키다, 강도질하다|delay; rob
hurry up|-|서두르다|move faster
join in|-|참여하다|take part
keep on|-|계속하다|continue
keep up|s|계속 유지하다|continue
keep up with|-|~에 뒤처지지 않다|stay level with
kick off|s|시작하다|begin
knock down|s|쓰러뜨리다, 허물다|demolish
knock out|s|기절시키다, 탈락시키다|make unconscious; eliminate
lay off|s|해고하다|dismiss workers
leave out|s|빼다, 제외하다|omit
let down|s|실망시키다|disappoint
let in|s|들여보내다|allow to enter
let out|s|내보내다, 풀어 주다|release
light up|s|밝아지다, 불을 붙이다|illuminate
line up|s|줄을 서다|form a queue
live on|-|~으로 먹고살다|survive on
live up to|-|(기대에) 부응하다|meet expectations
lock up|s|가두다, 잠그다|imprison; secure
log in|-|로그인하다|enter an account
log out|-|로그아웃하다|exit an account
look after|-|돌보다|take care of
look around|-|둘러보다|inspect surroundings
look back|-|돌아보다, 회상하다|remember
look down on|-|~을 얕보다|regard as inferior
look for|-|찾다|search
look forward to|-|~을 기대하다|anticipate
look into|-|조사하다|investigate
look out|-|조심하다|be careful
look out for|-|~을 조심하다, 살피다|watch for
look over|s|훑어보다, 검토하다|examine quickly
look up|s|찾아보다, 나아지다|search for information; improve
look up to|-|~을 존경하다|admire
make out|s|알아보다, 이해하다|see; understand
make up|s|화해하다, 지어내다, 구성하다|reconcile; invent; compose
make up for|-|보상하다, 만회하다|compensate for
mix up|s|혼동하다|confuse
move in|-|이사 들어오다|begin living somewhere
move on|-|넘어가다, 다음으로 나아가다|proceed
move out|-|이사 나가다|leave home
opt out|-|탈퇴하다, 거부하다|choose not to take part
pass away|-|돌아가시다|die
pass out|-|기절하다, 나눠 주다|faint; distribute
pay back|s|갚다|repay
pay off|s|다 갚다, 성과를 내다|finish paying; succeed
pick out|s|골라내다|choose
pick up|s|집어 들다, 태우러 가다, 배우다|lift; collect; learn
play around|-|장난치다, 빈둥거리다|behave playfully
point out|s|지적하다|indicate
pull off|s|해내다|succeed in doing
pull over|-|(차를) 길가에 세우다|stop at the roadside
pull through|-|회복하다, 극복하다|survive
put away|s|치우다|store
put back|s|제자리에 놓다|return
put down|s|내려놓다, 적어 두다|set down; write
put off|s|미루다|postpone
put on|s|입다, 켜다, 살찌다|wear; switch on; gain
put out|s|(불을) 끄다|extinguish
put together|s|조립하다, 모으다|assemble
put up|s|세우다, 숙박시키다|erect; accommodate
put up with|-|참다, 견디다|tolerate
reach out|-|연락하다, 손을 뻗다|contact
rip off|s|바가지 씌우다|cheat
rule out|s|배제하다|exclude
run across|-|우연히 만나다|find by chance
run away|-|도망치다|escape
run into|-|우연히 마주치다, 부딪치다|meet by chance; hit
run out|-|떨어지다, 바닥나다|have none left
run out of|-|~이 바닥나다|use up
run over|s|(차로) 치다, 넘치다|hit with a vehicle
see off|s|배웅하다|say goodbye to
sell out|-|매진되다, 다 팔다|have none left
set off|-|출발하다, 터뜨리다|start a journey; trigger
set out|-|출발하다, 착수하다|begin
set up|s|설치하다, 설립하다|establish
settle down|-|정착하다, 진정하다|start a stable life
show off|s|자랑하다, 뽐내다|display proudly
show up|-|나타나다|appear
shut down|s|폐쇄하다, 끄다|stop operating
shut up|-|입 다물다|stop talking
sign in|-|로그인하다, 서명하고 들어가다|register
sign up|-|등록하다, 가입하다|register
sit down|-|앉다|take a seat
slow down|s|속도를 늦추다|reduce speed
sort out|s|정리하다, 해결하다|organise; solve
speak up|-|큰 소리로 말하다, 의견을 말하다|speak louder
speed up|s|속도를 높이다|go faster
stand by|-|대기하다, 곁을 지키다|wait; support
stand for|-|~을 의미하다, 지지하다|represent; support
stand out|-|두드러지다|be noticeable
stand up|-|일어서다|rise
stand up for|-|~을 옹호하다|defend
start over|-|다시 시작하다|begin again
stay up|-|깨어 있다|not go to bed
step down|-|물러나다|resign
stick to|-|~을 고수하다|keep following
switch off|s|끄다|turn off
switch on|s|켜다|turn on
take after|-|닮다|resemble
take apart|s|분해하다|dismantle
take away|s|가져가다, 빼앗다|remove
take back|s|취소하다, 돌려주다|retract; return
take care of|-|돌보다, 처리하다|look after
take down|s|적어 두다, 내리다|write; lower
take in|s|이해하다, 속이다, 받아들이다|understand; deceive
take off|s|이륙하다, 벗다, 쉬다|leave the ground; remove
take on|s|맡다, 고용하다|accept; employ
take out|s|꺼내다, 데리고 나가다|remove; invite out
take over|s|인수하다, 넘겨받다|take control
take up|s|시작하다, 차지하다|begin; occupy
talk over|s|상의하다|discuss
tear down|s|허물다|demolish
tell off|s|꾸짖다|scold
think over|s|곰곰이 생각하다|consider
throw away|s|버리다|discard
throw out|s|버리다, 쫓아내다|discard; expel
throw up|-|토하다|vomit
try on|s|입어 보다|test clothing
try out|s|시험해 보다|test
turn around|s|돌아서다, 방향을 바꾸다|reverse direction
turn away|s|돌려보내다, 외면하다|refuse entry
turn back|s|되돌아가다|return
turn down|s|거절하다, 소리를 줄이다|refuse; lower
turn in|s|제출하다, 잠자리에 들다|submit; go to bed
turn into|-|~으로 변하다|become
turn off|s|끄다|switch off
turn on|s|켜다|switch on
turn out|-|~로 판명되다, 끄다|prove to be
turn up|-|나타나다, 소리를 높이다|appear; raise volume
use up|s|다 써 버리다|consume completely
wake up|s|깨다, 깨우다|stop sleeping
warm up|s|준비 운동하다, 데우다|prepare; heat
wash up|-|설거지하다|clean dishes
watch out|-|조심하다|be careful
wear out|s|닳다, 지치게 하다|become useless; exhaust
work out|s|운동하다, 해결하다, 잘 풀리다|exercise; solve; succeed
write down|s|적어 두다|record
write off|s|손실 처리하다|cancel
zoom in|-|확대하다|magnify
`
