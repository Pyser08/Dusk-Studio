// 조각 프롬프트: 로어북 (근거: RisuAI src/ts/process/lorebook.svelte.ts, index.svelte.ts — 세 앱 공통, 바드 차이는 표시)

export const LORE = [
  {
    id: "lore.basics",
    title: "로어북 기본",
    tasks: ["lorebook", "workshop"],
    hit: /로어북|lorebook|globalLore|alwaysActive|insertorder|secondkey/i,
    text: `[로어북 — 조건이 맞을 때만 프롬프트에 들어가는 설정 글]
로어북 항목 하나는 "키워드가 최근 대화에 나오면 본문을 모델에게 보낸다"는 규칙이다. 설정이 많아도 필요한 것만 보내 토큰을 아낀다.
어디에: 봇 globalLore + 채팅별 localLore + 켜진 모듈의 lorebook이 합쳐져 판정된다.
칸(모두 문자열/불값):
- comment: 항목 이름(화면용, 모델에게 안 감). 다른 항목·데코레이터가 이 이름으로 가리킨다.
- key: 활성화 키. 쉼표로 여러 개. 최근 대화(기본 몇 메시지, scan_depth로 조절)에 하나라도 나오면 켜진다. 대소문자 무시, 부분 일치가 기본.
- secondkey + selective(멀티플 키): selective가 true면 key 중 하나 "그리고" secondkey 중 하나가 같이 나와야 켜진다.
- alwaysActive(언제나 활성화): true면 키워드 없이 늘 들어간다. 세계관 핵심처럼 늘 필요한 것만. 남발하면 토큰이 샌다.
- content(프롬프트): 모델에게 갈 본문. 맨 앞 줄들에 @@데코레이터를 둘 수 있다. CBS가 처리된다.
- insertorder(배치 순서): 숫자가 클수록 프롬프트에서 뒤(모델이 더 무겁게 보는 쪽)에 놓인다. 기본 100.
- useRegex(정규식 사용): true면 key를 정규식으로 본다.
- mode: 'normal' 보통, 'folder' 폴더(다른 항목을 담는 상자, 본문 없음). 폴더 안 항목은 folder 칸에 폴더 키를 둔다.
- id·bookVersion·loreCache: 앱이 관리하는 칸. 새 항목에 쓰지 말고 기존 값은 그대로 둔다.
- activationPercent: 켜질 확률(%) — 앱 버전마다 다르니 확률은 @@probability를 쓴다.
판정 규칙(놓치기 쉬운 것):
- key가 비어 있고 alwaysActive도 false인 항목은 아예 살펴보지 않는다. 그런 항목은 @@activate를 붙여도 안 켜진다. 키워드 없이 조건으로만 켜려면 alwaysActive를 켜고 데코레이터/CBS로 거른다.
- 켜진 항목의 본문도 다시 키워드 검사 대상이 된다(재귀). 연쇄 설정이 의도치 않게 줄줄이 켜질 수 있다 → @@unrecursive/@@no_recursive_search.
- 로어북 토큰 한도를 넘으면 우선순위(@@priority, 기본 0)가 낮은 것부터 빠진다.
- 이름(comment)이 같은 항목을 여러 개 두지 않는다(가리킬 때 헷갈림).
키워드 고르기: 대화에 실제로 나올 말(이름, 별명, 지명)을 쓴다. "그" "것" 같은 흔한 말은 늘 켜져 버린다. 한국어는 조사가 붙으므로 "히나"는 "히나가"에도 맞는다(부분 일치).`
  },
  {
    id: "lore.decorators.activate",
    title: "데코레이터: 켜고 끄기",
    hit: /@@(activate|dont_activate|activate_only|probability|keep_activate|dont_activate_after|is_greeting)|데코레이터/,
    text: `[로어북 데코레이터 — 켜고 끄기]
데코레이터는 content 맨 앞 줄에 "@@이름 인자"로 쓰는 지시다. 인자가 여러 개면 쉼표로 나눈다(@@additional_keys 가,나). 바로 아래 줄을 "@@@이름 인자"로 쓰면 앞 데코레이터를 모르는 앱에서 대신 쓰는 예비 줄이 된다. 데코레이터 줄은 모델에게 가지 않는다. 위에서부터 읽고, activate와 dont_activate가 둘 다 있으면 뒤에 쓴 것이 이긴다.
- @@activate: 키워드와 상관없이 켠다(alwaysActive와 비슷하지만 다른 조건 뒤에 붙여 강제할 때). 단 key가 비고 alwaysActive가 꺼진 항목에는 안 먹는다(lore.basics).
- @@dont_activate: 무조건 끈다. alwaysActive보다도 이긴다. 항목을 지우지 않고 잠시 끌 때 맨 끝 줄에 둔다.
- @@activate_only_after N: 채팅 메시지 수가 N 미만이면 안 켜진다(이야기 초반에 숨길 설정).
- @@activate_only_every N: 메시지 수가 N의 배수일 때만 켜진다(주기적 이벤트).
- @@probability N: N% 확률로만 켜진다(0~100). 리롤마다 다시 굴린다.
- @@keep_activate_after_match: 한 번 켜지면 그 뒤로 계속 켜진 채 둔다(채팅 변수에 기억).
- @@dont_activate_after_match: 한 번 켜진 뒤로는 다시 안 켜진다(일회성 공개).
- @@is_greeting N: N번째 첫 메시지(1=기본 첫 메시지, 2=추가 첫 메시지 1번…)로 시작한 채팅에서만 켜진다.
고를 때: "몇 턴 뒤부터" → activate_only_after, "가끔" → probability, "한 번만" → dont_activate_after_match. 변수 값으로 켜고 끄려면 데코레이터가 아니라 alwaysActive + 본문 CBS({{#if {{greaterequal::{{getvar::호감도}}::50}}}}…{{/if}})로 한다.`
  },
  {
    id: "lore.decorators.position",
    title: "데코레이터: 넣을 위치",
    hit: /@@(depth|reverse_depth|instruct|position|role|inject|prepend|append|replace|end|priority)\b|위치|깊이/,
    text: `[로어북 데코레이터 — 프롬프트 어디에 넣을까]
기본: 켜진 로어북은 프롬프트 템플릿의 로어북 자리에 insertorder 순서로 모인다.
- @@depth N: 대화 기록 끝에서 N번째 메시지 앞에 끼운다(0 = 맨 끝, 모델이 가장 최근에 읽는 자리). 지금 장면에 꼭 반영할 지시에.
- @@reverse_depth N: 대화 기록 맨 앞에서 N번째에 끼운다.
- @@end: @@depth 0과 같다.
- @@role user|assistant|system: 끼울 때 메시지 역할. 기본 system.
- @@position 이름: 위치를 고른다. before_desc(캐릭터 설명 앞)·after_desc(뒤)·personality·scenario, 또는 pt_이름(프롬프트 템플릿에 사용자가 {{position::이름}}을 둔 자리 — 사용자 프리셋에 따라 없을 수 있다).
- @@inject_lore 항목이름: 내 본문을 그 이름(comment)의 다른 켜진 로어북 본문 뒤에 붙인다. 그 항목이 안 켜지면 아무 일도 없다.
- @@inject_at 위치: 프롬프트의 그 자리 글에 붙인다. 아래 inject_prepend/inject_replace와 같이 쓴다.
- @@inject_prepend / @@inject_replace 글: 붙이는 대신 앞에 넣기 / 그 글을 찾아 바꾸기.
- @@priority N: 토큰 한도를 넘을 때 남길 우선순위(높을수록 남는다). 넣는 순서가 아니다.
- @@ignore_on_max_context: 한도가 빠듯하면 가장 먼저 빠지게(priority -1000).
- prepend·append·replace: inject 계열이 쓰는 동작 이름이다(단독 데코레이터 아님).
- @@instruct_depth·@@reverse_instruct_depth: 리스에 instruct 모드가 없어 아무 일도 안 한다. 쓰지 마라.`
  },
  {
    id: "lore.decorators.keys",
    title: "데코레이터: 키워드 판정",
    hit: /@@(additional_keys|exclude_keys|match_|scan_depth|instruct_scan)|키워드/,
    text: `[로어북 데코레이터 — 키워드 판정 바꾸기]
- @@additional_keys 가,나: 이 키워드 중 하나도 "추가로" 나와야 켜진다(key와 AND).
- @@exclude_keys 가,나: 이 중 하나라도 나오면 안 켜진다.
- @@exclude_keys_all 가,나: 이것들이 "모두" 나오면 안 켜진다.
- @@match_full_word: 낱말 전체가 같아야 맞는다(영어 "cat"이 "category"에 안 맞음). 한국어는 조사가 붙어 거의 안 맞게 되니 쓰지 마라.
- @@match_partial_word: 부분 일치(기본값으로 되돌림).
- @@match_word_boundary: [바드 전용] — 쓰지 마라.
- @@scan_depth N: 최근 N개 메시지만 키워드를 찾는다(기본은 사용자 설정). 지난 장면의 말로 계속 켜지는 것을 막을 때.
- @@instruct_scan_depth: 아무 일도 안 한다. 쓰지 마라.`
  },
  {
    id: "lore.decorators.recursion",
    title: "데코레이터: 재귀",
    hit: /@@(recursive|unrecursive|no_recursive_search)|재귀|연쇄/,
    text: `[로어북 데코레이터 — 재귀(켜진 본문이 다른 항목을 켜는 것)]
켜진 항목의 본문 글도 키워드 검색 대상이 되어, 본문에 다른 항목 키워드가 있으면 그것도 켜진다(사용자 설정으로 켜고 끔).
- @@recursive: 사용자 설정과 상관없이 이 항목 본문으로 다른 항목을 켠다.
- @@unrecursive: 이 항목 본문으로는 다른 항목을 켜지 않는다.
- @@no_recursive_search: 이 항목 자신은 다른 항목 본문의 키워드로 켜지지 않는다(대화에 직접 나올 때만).
의도한 연쇄(A가 켜지면 B도)는 Dusk 규칙의 연쇄를 쓰는 편이 정확하다(lore.dusk).`
  },
  {
    id: "lore.decorators.misc",
    title: "데코레이터: 기타",
    hit: /@@(disable_ui_prompt|is_user_icon)/,
    text: `[로어북 데코레이터 — 기타]
- @@disable_ui_prompt system_prompt|post_history_instructions: 이 항목이 켜지면 사용자의 시스템 프롬프트 / 기록 뒤 지시를 끈다. 사용자 설정을 덮으니 꼭 필요할 때만.
- @@is_user_icon: 이름만 있고 아무 일도 안 한다. 쓰지 마라.`
  },
  {
    id: "lore.off",
    title: "항목 끄기",
    hit: /enabled|끄기|꺼|dont_activate/,
    text: `[로어북 항목 끄기]
리스·포켓의 로어북에는 enabled 칸이 없다. enabled:false로 끄면 바드만 꺼지고 리스·포켓에서는 그대로 켜진다.
→ 끄려면 content의 데코레이터 줄 맨 끝에 @@dont_activate를 둔다(뒤의 것이 이기므로 반드시 마지막 데코레이터 줄). 다시 켤 때는 그 줄을 지운다. 항목을 지우지 않아도 되고 세 앱에서 똑같이 꺼진다.`
  },
  {
    id: "lore.dusk",
    title: "Dusk 규칙 항목",
    hit: /da_rule|da_kind|da_folder|da_place|Dusk|연쇄|소속|인물 노드|장소/,
    text: `[Dusk 규칙 항목 — 우리 엔진이 쓰는 로어북]
Dusk 로어북 엔진은 봇에 들어가는 Lua 트리거다. 리스 로어북 칸 말고 extentions(철자 그대로)에 규칙을 저장하고, 엔진이 매 턴 읽어서 켤 항목을 고른다. 리스는 모르는 칸이라 무시한다.
- extentions.da_rule: 켜지는 조건(cond: 키워드·변수·확률…), 켜질 때 바꿀 변수(set), 연쇄(chain: 이 항목이 켜지면 같이 켤 항목 rid와 확률), 확률(prob).
- da_rid: 항목 고유 id(연쇄가 가리키는 값). da_kind: person(인물)·setting(설정)·place(장소)·system(시스템).
- da_folder: 폴더(그룹) 정보. aff가 있으면 "소속 그룹"(인물들의 소속, 호감도 기본값).
- da_place: 장소의 links(소속 그룹 id들)·adj(이어진 장소).
- 본문은 엔진이 만든 "@@activate + {{#if {{getvar::da_…}}}}" 머리를 가진다. 이 머리를 손으로 쓰거나 고치지 마라 — 앱이 규칙에서 다시 만든다.
AI는 이 칸을 직접 쓰지 않고, 작업이 주는 "설계 JSON" 형식(종류·키워드·조건·연쇄를 사람 말에 가까운 칸으로)으로 낸다. 앱이 그것을 규칙과 본문 머리로 바꾼다.`
  }
];
