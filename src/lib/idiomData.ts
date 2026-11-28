// 내장 숙어(고정 표현) 사전. because of · in spite of 처럼 동사가 아니어도 덩어리로 외우는 표현.
// 한 줄 = `표현 | - | 한국어 뜻 | 영어 뜻`. 활용하지 않고 이 모양 그대로 나오는 것만 담는다(헷갈리기 쉬운 것 — kind of · used to 등 — 은 뺌).
export const IDIOM_RAW = `
because of|-|~ 때문에|by reason of; on account of
due to|-|~ 때문에, ~ 덕분에|because of
owing to|-|~ 때문에|because of
thanks to|-|~ 덕분에|because of; as a result of
on account of|-|~ 때문에|because of
as a result of|-|~의 결과로|because of
as a result|-|그 결과|therefore
in spite of|-|~에도 불구하고|despite
despite the fact that|-|~라는 사실에도 불구하고|although
regardless of|-|~에 상관없이|without being affected by
instead of|-|~ 대신에|in place of
rather than|-|~보다는, ~ 대신에|instead of
according to|-|~에 따르면|as stated by
in addition to|-|~뿐만 아니라|as well as
as well as|-|~뿐만 아니라, ~ 또한|in addition to
along with|-|~와 함께|together with
together with|-|~와 함께|along with
apart from|-|~ 외에, ~를 제외하고|except for; in addition to
aside from|-|~ 외에, ~를 제외하고|apart from
except for|-|~를 제외하고|not including
in terms of|-|~의 측면에서|with regard to
with regard to|-|~에 관해서|concerning
with respect to|-|~에 관해서|concerning
as for|-|~로 말하자면|regarding
as to|-|~에 관해서|regarding
in front of|-|~ 앞에|before; facing
in charge of|-|~를 맡은, ~를 담당하는|responsible for
in favor of|-|~에 찬성하여, ~에 유리하게|supporting
in case of|-|~의 경우에는|if there is
in case|-|혹시 ~할 경우에 대비해|as a precaution
on behalf of|-|~를 대표하여, ~를 대신하여|as a representative of
on top of|-|~ 위에, ~에 더하여|in addition to
ahead of|-|~보다 앞서, ~ 전에|before; in front of
prior to|-|~에 앞서, ~ 이전에|before
next to|-|~ 옆에|beside
close to|-|~에 가까이|near
out of|-|~ 밖으로, ~ 중에서, ~가 떨어져|from inside; from among; no longer having
up to|-|~까지, ~에 달려 있는|as far as; depending on
by means of|-|~에 의해, ~를 써서|using
by the time|-|~할 때쯤에는|before or when
as soon as|-|~하자마자|immediately when
as long as|-|~하는 한, ~하기만 하면|if; provided that
as far as|-|~하는 한, ~까지|to the extent that
so far|-|지금까지|until now
as if|-|마치 ~인 것처럼|as though
as though|-|마치 ~인 것처럼|as if
even though|-|비록 ~이지만|although
so that|-|~하도록, ~하기 위해|in order that
in order to|-|~하기 위해서|so as to
so as to|-|~하기 위해서|in order to
such as|-|~와 같은|for example
no matter|-|~일지라도, 아무리 ~해도|regardless of
at least|-|적어도|not less than
at last|-|마침내|finally
at once|-|즉시, 동시에|immediately; at the same time
at first|-|처음에는|in the beginning
at all|-|전혀, 조금이라도|in any way
at the same time|-|동시에, 그와 동시에|simultaneously
in fact|-|사실, 실제로|actually
as a matter of fact|-|사실은|actually
in general|-|일반적으로|usually
in particular|-|특히|especially
in the end|-|결국, 마침내|finally
in the meantime|-|그 사이에, 그동안|meanwhile
in the long run|-|결국에는, 장기적으로|over a long period
for example|-|예를 들어|for instance
for instance|-|예를 들어|for example
on the other hand|-|반면에|in contrast
on the whole|-|전반적으로|in general
by the way|-|그런데|incidentally
of course|-|물론|naturally
after all|-|결국, 어쨌든, 역시|in spite of everything
all of a sudden|-|갑자기|suddenly
once in a while|-|가끔|occasionally
sooner or later|-|조만간|eventually
more or less|-|거의, 대략|approximately
now and then|-|가끔|sometimes
from now on|-|지금부터, 앞으로|starting now
each other|-|서로|one another
one another|-|서로|each other
a lot of|-|많은|many; much
lots of|-|많은|many; much
plenty of|-|충분히 많은|a large amount of
a number of|-|여러, 다수의|several
a couple of|-|두어 개의, 몇몇의|two or a few
a bit of|-|약간의|a little
a variety of|-|다양한|many different kinds of
a kind of|-|일종의|a type of
a sort of|-|일종의|a type of
for the sake of|-|~를 위해서|for the benefit of
for the purpose of|-|~를 위해서|in order to
in the middle of|-|~의 한가운데에, ~하는 중에|during; at the center of
in the face of|-|~에 직면하여|when dealing with
in the case of|-|~의 경우에는|regarding
in need of|-|~를 필요로 하는|needing
in search of|-|~를 찾아서|looking for
in honor of|-|~를 기념하여|to show respect for
in return for|-|~의 대가로|as payment for
in exchange for|-|~와 교환하여|as a trade for
at the end of|-|~의 끝에|at the final part of
at the beginning of|-|~의 처음에|at the start of
at the moment|-|지금, 현재|now
by accident|-|우연히|unintentionally
by mistake|-|실수로|accidentally
on purpose|-|일부러|deliberately
on time|-|제시간에|punctually
in time|-|늦지 않게|early enough
in advance|-|미리|beforehand
in public|-|공공연히, 사람들 앞에서|openly
in private|-|비공개로, 개인적으로|secretly
in common|-|공통으로|shared
in turn|-|차례로, 결과적으로|one after another
in vain|-|헛되이|without success
out of date|-|구식의|old-fashioned
up to date|-|최신의|modern; current
had better|-|~하는 게 좋겠다|should
would rather|-|차라리 ~하겠다|prefer to
be able to|-|~할 수 있다|can
be going to|-|~할 예정이다|will
be about to|-|막 ~하려는 참이다|be on the point of
be supposed to|-|~하기로 되어 있다|be expected to
be used to|-|~에 익숙하다|be accustomed to
get used to|-|~에 익숙해지다|become accustomed to
`
