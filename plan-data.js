/* =========================================================================
   CPA 2차 4유예 6개월 공부 점검 — 확정 계획 기본값 (2026-12-28 확정 · 2026-12-31 시작일 2027-01-01로 변경)
   -------------------------------------------------------------------------
   · 나중에 대화로 계획을 고칠 때는 이 파일의 PLAN_DATA 만 수정하고
     index.html / sw.js / 이 파일의 revision·appVersion 을 함께 올리면 된다.
   · 사용자가 앱 안에서 직접 바꾼 값(localStorage)은 이 기본값으로 덮어쓰지 않는다.
     기본값 병합은 "없는 항목만 추가" 방식으로만 이뤄진다 (app.js 의 migrate 참고).
   · revision 을 올리면 업데이트 시 새 기본 교재·주차·체크리스트·원칙이
     기존 데이터를 건드리지 않고 빠진 것만 추가된다.
   ========================================================================= */
window.PLAN_DATA = {
  revision: 3,
  appVersion: '2.1.6',
  appName: 'CPA 2차 6개월 공부 점검',
  shortName: 'CPA 6M',

  /* 기간 · 목표 */
  period: {
    start: '2027-01-01',     // 1단계 시작 (금) · 1~25주차 체크리스트는 1/4(월)부터
    exam: '2027-06-26',      // 제62회 2차 시험 첫날 (D-day 기준 · 공고 제2026-767호)
    examEnd: '2027-06-27',   // 2차 시험 마지막 날 (6/26 토 ~ 6/27 일)
    applyStart: '2027-05-06',// 원서접수 시작
    applyEnd: '2027-05-18',  // 원서접수 마감 (18:00)
    resultDate: '2027-09-03',// 합격자 발표
    stage2: '2027-03-01',    // 2단계 전환일
    stage3: '2027-05-01',    // 3단계 전환일
    newBookBan: '2027-05-15',// 5월 중순 — 새 교재 추가 금지일
    gsCheck: '2027-04-20'    // 4월 말 — 5월 GS 추가 여부 점검일
  },
  goals: {
    daily: 10,      // 평일(월~토) 순공 목표 시간
    weekly: 60,     // 주간 목표 시간
    sunday: 2.5     // 일요일 오전 목표 시간 (하끝 인출 + 주간 오답)
  },

  /* 과목 (약한 순) */
  subjects: [
    { id: 'audit', name: '회계감사',   short: '감사', tag: '최약', goals: { early: 3.5, late: 4.0 } },
    { id: 'cost',  name: '원가관리회계', short: '원가', tag: '',     goals: { early: 2.5, late: 2.0 } },
    { id: 'fin',   name: '재무관리',   short: '잼관', tag: '',     goals: { early: 2.0, late: 2.0 } },
    { id: 'adv',   name: '중급회계',   short: '중급', tag: '최강', goals: { early: 2.0, late: 2.0 } }
  ],

  /* 3단계 로드맵 */
  stages: [
    {
      num: 1, name: '1단계', title: '뼈대 재정비',
      goal: '원가 연습서 +1회독 완주 · 감사 기준서 감 잡기',
      tasks: [
        { subject: 'audit', text: '손보승 기본서(1.5h) + 하끝 인출(2h) · 1월 말 기출 1~2개년 먼저 눈으로 훑기' },
        { subject: 'cost',  text: 'TNW 표준원가(1/2까지 완강 예정) → 연습서 +1회독 완주 (관리 파트 먼저 → 원가계산 순서 · 막힌 것·빈출만 손풀이)' },
        { subject: 'fin',   text: '기출 5개년(2주 컷, O/△/X 표시) → 70제 1회독 시작' },
        { subject: 'adv',   text: '기출 5개년(O/△/X 표시) → 한파 초반 회차 시작' }
      ]
    },
    {
      num: 2, name: '2단계', title: '고난도 집중',
      goal: '한파·승근모·민환모·재형모 본격 회독 + 감사 200제',
      tasks: [
        { subject: 'audit', text: '3월 기출 단권화 → 4월 200제 돌입 (하끝 매일 1~1.5h 고정)' },
        { subject: 'cost',  text: '기출 5개년 타임어택(10~15분 단축) → 승근모 1회독' },
        { subject: 'fin',   text: '70제 마무리·오답 → 민환모 1회독' },
        { subject: 'adv',   text: '한파 완주 → 재형모 1회독 (밀리면 재형모 회차 축소, 한파 집중)' }
      ]
    },
    {
      num: 3, name: '3단계', title: '오답 압축·실전',
      goal: '새 교재 금지 · 틀린 것 + 하끝만 무한 회전',
      tasks: [
        { subject: 'audit', text: '200제 오답 2회독 + 하끝 무한 인출 (4월 말 기준 덜 익었으면 GS 패스!)' },
        { subject: 'cost',  text: '승근모 오답 2회독 + 최신 기출 타임어택' },
        { subject: 'fin',   text: '70제·민환모 오답(△·X)만 압축 회독' },
        { subject: 'adv',   text: '한파·재형모 오답(△·X)만 압축 회독' },
        { subject: 'all',   text: '매주 토요일: 실전 시간표대로 전 과목 모의고사 1세트' }
      ]
    }
  ],

  /* 확정 교재 — targets: [1단계 말 %, 2단계 말 %, 3단계 말 %] */
  books: [
    { id: 'a-son',  subject: 'audit', title: '손보승 기본서', note: '1단계 뼈대 · 흐름 잡기 (1.5h/일)', targets: [100, 100, 100], kind: 'slider', optional: false },
    { id: 'a-hk',   subject: 'audit', title: '하끝', note: '매일 말로/백지 인출 (2h → 최소 1~1.5h 고정)', targets: [100, 100, 100], kind: 'slider', optional: false },
    { id: 'a-gi',   subject: 'audit', title: '기출', note: '1단계 말 1~2개년 훑기 → 3월 단권화', targets: [15, 100, 100], kind: 'slider', optional: false },
    { id: 'a-200',  subject: 'audit', title: '200제', note: '4월 돌입 → 오답 2회독', targets: [0, 60, 100], kind: 'slider', optional: false },
    { id: 'a-gs',   subject: 'audit', title: '(조건부) 5월 GS 1개', note: '4월 말 점검 후 여유 있으면 추가 · 덜 익었으면 패스', targets: [0, 0, 100], kind: 'slider', optional: true },

    { id: 'c-tnw',  subject: 'cost', title: 'TNW 표준원가 (11~15강·9문제)', note: '1/2까지 완강 예정 · 9문제 개별 체크', status: '1/2 완강 예정', targets: [100, 100, 100], kind: 'nine', items: 9, optional: false },
    { id: 'c-work', subject: 'cost', title: '연습서 +1회독', note: '아는 문제 패스, 틀린·헷갈린 것만 손풀이', targets: [100, 100, 100], kind: 'slider', optional: false },
    { id: 'c-gi',   subject: 'cost', title: '기출 5개년 (타임어택)', note: '실전보다 10~15분 짧게 · 1단계에 2022~2025 → 2단계에 2026 완료', targets: [80, 100, 100], kind: 'slider', optional: false },
    { id: 'c-seung',subject: 'cost', title: '승근모', note: '2단계 진도별 → 전범위 → △·X 재풀이 → 3단계 오답 회독', targets: [0, 100, 100], kind: 'slider', optional: false },

    { id: 'f-gi',   subject: 'fin', title: '기출 5개년', note: '1월 2주 컷 (O/△/X 표시)', targets: [100, 100, 100], kind: 'slider', optional: false },
    { id: 'f-70',   subject: 'fin', title: '70제', note: '기출 다음 → △·X 재풀이', targets: [60, 100, 100], kind: 'slider', optional: false },
    { id: 'f-min',  subject: 'fin', title: '민환모', note: '계산·조건 실수 잡기 → 오답 압축', targets: [0, 80, 100], kind: 'slider', optional: false },

    { id: 'g-gi',   subject: 'adv', title: '기출 5개년', note: '빈출·실수 유형 선별 복습 (O/△/X)', targets: [100, 100, 100], kind: 'slider', optional: false },
    { id: 'g-han',  subject: 'adv', title: '한파', note: '60~70점이어도 시간만 지켜서 넘기기', targets: [15, 100, 100], kind: 'slider', optional: false },
    { id: 'g-jae',  subject: 'adv', title: '재형모', note: '밀리면 회차 축소 · 한파 집중', targets: [0, 80, 100], kind: 'slider', optional: false }
  ],

  /* 1~25주차 세부 체크리스트 (월~일) */
  weeks: [
    { num: 1, dateText: '1/4~1/10', note: '', tasks: [
      { id: 'w1t1', subject: 'audit', text: '손보승 기본서 1~3장 + 하끝 1~3일차' },
      { id: 'w1t2', subject: 'cost',  text: '연습서 +1회독 [관리] CVP · 서비스업 CVP · 변동/전부원가' },
      { id: 'w1t3', subject: 'fin',   text: '기출 2022~2024' },
      { id: 'w1t4', subject: 'adv',   text: '기출 2022~2023' }
    ]},
    { num: 2, dateText: '1/11~1/17', note: '', tasks: [
      { id: 'w2t1', subject: 'audit', text: '기본서 4~6장 + 하끝 4~6일차' },
      { id: 'w2t2', subject: 'cost',  text: '연습서 +1회독 [관리] 관련원가(의사결정) · 단기특수의사결정' },
      { id: 'w2t3', subject: 'fin',   text: '기출 2025~2026 (완료!)' },
      { id: 'w2t4', subject: 'adv',   text: '기출 2024~2025' }
    ]},
    { num: 3, dateText: '1/18~1/24', note: '', tasks: [
      { id: 'w3t1', subject: 'audit', text: '기본서 7~9장 + 하끝 7~9일차' },
      { id: 'w3t2', subject: 'cost',  text: '연습서 +1회독 [관리] 사내대체가격(대체원가) · 분권화·성과평가' },
      { id: 'w3t3', subject: 'fin',   text: '70제 1~15번' },
      { id: 'w3t4', subject: 'adv',   text: '기출 2026(완료!) + 오답정리' }
    ]},
    { num: 4, dateText: '1/25~1/31', note: '', tasks: [
      { id: 'w4t1', subject: 'audit', text: '기본서 10~12장 + 하끝 10~12일차 + 기출 1~2개년 훑기' },
      { id: 'w4t2', subject: 'cost',  text: '연습서 +1회독 [관리] 전략적 원가관리 · 균형성과표 · 불확실성 (관리 파트 완주!)' },
      { id: 'w4t3', subject: 'fin',   text: '70제 16~30번' },
      { id: 'w4t4', subject: 'adv',   text: '한파 1회차' }
    ]},
    { num: 5, dateText: '2/1~2/7', note: '', tasks: [
      { id: 'w5t1', subject: 'audit', text: '기본서 13~15장 + 하끝 13~15일차' },
      { id: 'w5t2', subject: 'cost',  text: '연습서 +1회독 [원가] 개별·종합·결합·ABC원가 (CVP 전 원가계산)' },
      { id: 'w5t3', subject: 'fin',   text: '70제 31~45번' },
      { id: 'w5t4', subject: 'adv',   text: '한파 2회차' }
    ]},
    { num: 6, dateText: '2/8~2/14', note: '', tasks: [
      { id: 'w6t1', subject: 'audit', text: '기본서 잔여 + 2027 윤리기준 점검 + 하끝 16~18일차' },
      { id: 'w6t2', subject: 'cost',  text: '연습서 +1회독 [원가] 표준원가 복습 · 전체 오답 정리 (연습서 +1회독 완주!)' },
      { id: 'w6t3', subject: 'fin',   text: '70제 46~60번' },
      { id: 'w6t4', subject: 'adv',   text: '한파 1~2회 오답' }
    ]},
    { num: 7, dateText: '2/15~2/21', note: '', tasks: [
      { id: 'w7t1', subject: 'audit', text: '하끝 1회독 완료 + 약점 단원 보강' },
      { id: 'w7t2', subject: 'cost',  text: '기출 2022~2023(타임어택)' },
      { id: 'w7t3', subject: 'fin',   text: '70제 61~70번(완료!)' },
      { id: 'w7t4', subject: 'adv',   text: '한파 3회차' }
    ]},
    { num: 8, dateText: '2/22~2/28', note: '', tasks: [
      { id: 'w8t1', subject: 'audit', text: '하끝 2회독 전반 + 기출 2개년 정독' },
      { id: 'w8t2', subject: 'cost',  text: '기출 2024~2025(타임어택)' },
      { id: 'w8t3', subject: 'fin',   text: '70제 △·X 재풀이' },
      { id: 'w8t4', subject: 'adv',   text: '한파 4회차' }
    ]},
    { num: 9, dateText: '3/1~3/7', note: '', tasks: [
      { id: 'w9t1', subject: 'audit', text: '기출 2022~2023 단권화 + 하끝' },
      { id: 'w9t2', subject: 'cost',  text: '기출 2026+오답(완료!)' },
      { id: 'w9t3', subject: 'fin',   text: '민환모 1회' },
      { id: 'w9t4', subject: 'adv',   text: '한파 5회차(완료!)' }
    ]},
    { num: 10, dateText: '3/8~3/14', note: '', tasks: [
      { id: 'w10t1', subject: 'audit', text: '기출 2024~2025 단권화 + 하끝' },
      { id: 'w10t2', subject: 'cost',  text: '승근모 진도별 전반' },
      { id: 'w10t3', subject: 'fin',   text: '민환모 2회' },
      { id: 'w10t4', subject: 'adv',   text: '한파 오답 전체 압축' }
    ]},
    { num: 11, dateText: '3/15~3/21', note: '', tasks: [
      { id: 'w11t1', subject: 'audit', text: '기출 2026 단권화 완료 + 하끝' },
      { id: 'w11t2', subject: 'cost',  text: '승근모 진도별 후반' },
      { id: 'w11t3', subject: 'fin',   text: '민환모 3회' },
      { id: 'w11t4', subject: 'adv',   text: '재형모 1회' }
    ]},
    { num: 12, dateText: '3/22~3/28', note: '', tasks: [
      { id: 'w12t1', subject: 'audit', text: '기출 오답 키워드 정리 + 하끝' },
      { id: 'w12t2', subject: 'cost',  text: '승근모 전범위 1~2회' },
      { id: 'w12t3', subject: 'fin',   text: '민환모 4회' },
      { id: 'w12t4', subject: 'adv',   text: '재형모 2회' }
    ]},
    { num: 13, dateText: '3/29~4/4', note: '', tasks: [
      { id: 'w13t1', subject: 'audit', text: '200제 1~40번 + 하끝' },
      { id: 'w13t2', subject: 'cost',  text: '승근모 전범위 3~4회' },
      { id: 'w13t3', subject: 'fin',   text: '민환모 5회(완료!)' },
      { id: 'w13t4', subject: 'adv',   text: '재형모 3회' }
    ]},
    { num: 14, dateText: '4/5~4/11', note: '', tasks: [
      { id: 'w14t1', subject: 'audit', text: '200제 41~80번 + 하끝' },
      { id: 'w14t2', subject: 'cost',  text: '승근모 전범위 잔여(완료!)' },
      { id: 'w14t3', subject: 'fin',   text: '민환모 1~3회 오답' },
      { id: 'w14t4', subject: 'adv',   text: '재형모 4회' }
    ]},
    { num: 15, dateText: '4/12~4/18', note: '', tasks: [
      { id: 'w15t1', subject: 'audit', text: '200제 81~120번 + 하끝' },
      { id: 'w15t2', subject: 'cost',  text: '승근모 △·X 재풀이 전반' },
      { id: 'w15t3', subject: 'fin',   text: '민환모 4~5회 오답' },
      { id: 'w15t4', subject: 'adv',   text: '재형모 5회(완료!)' }
    ]},
    { num: 16, dateText: '4/19~4/25', note: '', tasks: [
      { id: 'w16t1', subject: 'audit', text: '200제 121~160번 + 하끝' },
      { id: 'w16t2', subject: 'cost',  text: '승근모 △·X 재풀이 후반' },
      { id: 'w16t3', subject: 'fin',   text: '기출 5개년 X 재점검' },
      { id: 'w16t4', subject: 'adv',   text: '한파·재형모 X 모음 전반' }
    ]},
    { num: 17, dateText: '4/26~5/2', note: '★ 5월 GS 여부 최종 판정 주간', tasks: [
      { id: 'w17t1', subject: 'audit', text: '200제 161~200번(완료!) + 5월 GS 여부 최종 판정' },
      { id: 'w17t2', subject: 'cost',  text: '기출 5개년 X 약점 집중(여유 1주 확보!)' },
      { id: 'w17t3', subject: 'fin',   text: '70제 X 재점검' },
      { id: 'w17t4', subject: 'adv',   text: '한파·재형모 X 모음 후반' }
    ]},
    { num: 18, dateText: '5/3~5/9', note: '', tasks: [
      { id: 'w18t1', subject: 'audit', text: '200제 오답 전반 + 하끝(또는 GS 1주차)' },
      { id: 'w18t2', subject: 'cost',  text: '기출 최근 3개년 타임어택' },
      { id: 'w18t3', subject: 'fin',   text: '민환모 오답 압축' },
      { id: 'w18t4', subject: 'adv',   text: '한파 오답 압축' }
    ]},
    { num: 19, dateText: '5/10~5/16', note: '★ 5월 15일 이후 새 교재 추가 금지', tasks: [
      { id: 'w19t1', subject: 'audit', text: '200제 오답 후반 + 하끝(또는 GS 2주차)' },
      { id: 'w19t2', subject: 'cost',  text: '승근모 X 재풀이' },
      { id: 'w19t3', subject: 'fin',   text: '실전 세트(토 모고)' },
      { id: 'w19t4', subject: 'adv',   text: '재형모 오답 압축' }
    ]},
    { num: 20, dateText: '5/17~5/23', note: '', tasks: [
      { id: 'w20t1', subject: 'audit', text: '하끝 3회독 + 사례 서술 2회' },
      { id: 'w20t2', subject: 'cost',  text: '실전 세트 + 계산 실수 점검' },
      { id: 'w20t3', subject: 'fin',   text: '오답 최종 노트' },
      { id: 'w20t4', subject: 'adv',   text: '오답 최종 노트' }
    ]},
    { num: 21, dateText: '5/24~5/30', note: '', tasks: [
      { id: 'w21t1', subject: 'audit', text: '200제 X 집중 + 하끝' },
      { id: 'w21t2', subject: 'cost',  text: '기출 5개년 X 최종 점검' },
      { id: 'w21t3', subject: 'fin',   text: '모의 1세트 + 오답' },
      { id: 'w21t4', subject: 'adv',   text: '모의 1세트 + 오답' }
    ]},
    { num: 22, dateText: '5/31~6/6', note: '', tasks: [
      { id: 'w22t1', subject: 'audit', text: '하끝 약점 무한 인출' },
      { id: 'w22t2', subject: 'cost',  text: '시간 배분·버릴 문제 리허설' },
      { id: 'w22t3', subject: 'fin',   text: '모의 1세트 + 오답' },
      { id: 'w22t4', subject: 'adv',   text: '모의 1세트 + 오답' }
    ]},
    { num: 23, dateText: '6/7~6/13', note: '전 과목 토요일 실전 시간표 리허설', tasks: [
      { id: 'w23t1', subject: 'audit', text: '하끝·200제 X 최종 회독' },
      { id: 'w23t2', subject: 'cost',  text: '계산 과목 X만 1바퀴' },
      { id: 'w23t3', subject: 'fin',   text: '계산 과목 X만 1바퀴' },
      { id: 'w23t4', subject: 'adv',   text: '계산 과목 X만 1바퀴' }
    ]},
    { num: 24, dateText: '6/14~6/20', note: '새벽 기상 · 시험 리듬 고정', tasks: [
      { id: 'w24t1', subject: 'audit', text: '기준서 키워드·GPT 오답 표 총정리' },
      { id: 'w24t2', subject: 'cost',  text: '핵심 공식·GPT 오답 표 총정리' },
      { id: 'w24t3', subject: 'fin',   text: '핵심 공식·GPT 오답 표 총정리' },
      { id: 'w24t4', subject: 'adv',   text: '핵심 공식·GPT 오답 표 총정리' }
    ]},
    { num: 25, dateText: '6/21~6/27', note: '시험 직전 1주 · 컨디션·수면 최우선', tasks: [
      { id: 'w25t1', subject: 'audit', text: '하끝 전범위 눈도장' },
      { id: 'w25t2', subject: 'cost',  text: '대표 X문제 감 유지' },
      { id: 'w25t3', subject: 'fin',   text: '대표 X문제 감 유지' },
      { id: 'w25t4', subject: 'adv',   text: '대표 X문제 감 유지' }
    ]}
  ],

  /* 오늘의 체크리스트 */
  checklist: [
    { id: 'c-hk',   text: '하끝 인출 (말로/백지)' },
    { id: 'c-eth',  text: '2027 개정 윤리기준(290→400번대) 체크' },
    { id: 'c-err',  text: '오늘 틀린 문제 오답 기록' },
    { id: 'c-plan', text: '내일 첫 과목·할 양 정하기' }
  ],

  /* 절대 원칙 3가지 */
  principles: [
    { id: 'p-audit',  text: '다른 과목 모의고사 풀다가도 감사 3.5~4시간 절대 깎지 않기' },
    { id: 'p-nobook', text: '5월 중순 이후 새 교재 추가 금지 — 틀린 것 + 하끝만 무한 회전' },
    { id: 'p-ethics', text: '2027.1 시행 개정 회계사 윤리기준(290→400번대) 반영해서 공부하기' }
  ],

  /* 하루 생활 루틴 타임라인 (총 순공 10h, 수면 7.5h, 안약 08:00/20:00) */
  routine: [
    { id: 'r01', time: '07:00', kind: 'life',  title: '기상 · 물 한 잔 (알람 고정 · 씻기)' },
    { id: 'r02', time: '07:30', kind: 'life',  title: '아침 식사' },
    { id: 'r03', time: '08:00', kind: 'med',   title: '💧 안약 점안 (녹내장)' },
    { id: 'r04', time: '08:15~10:15', kind: 'adv',   title: '중급회계 (2h 00m · 아침 워밍업)' },
    { id: 'r05', time: '10:15~10:30', kind: 'life',  title: '휴식 · 눈 쉬기' },
    { id: 'r06', time: '10:30~11:30', kind: 'fin',   title: '재무관리 1부 (1h 00m)' },
    { id: 'r07', time: '11:30~12:15', kind: 'life',  title: '점심 식사 (45m)' },
    { id: 'r08', time: '12:15~13:15', kind: 'fin',   title: '재무관리 2부 (1h 00m · 합계 2h)' },
    { id: 'r09', time: '13:15~15:15', kind: 'audit', title: '회계감사 1부 (2h 00m)' },
    { id: 'r10', time: '15:15~15:45', kind: 'life',  title: '간식 타임 · 눈 휴식 (30m)' },
    { id: 'r11', time: '15:45~17:15', kind: 'audit', title: '회계감사 2부 (1h 30m · 합계 3h 30m · 오후 피크 집중!)' },
    { id: 'r12', time: '17:15~17:30', kind: 'life',  title: '짧은 휴식 · 정리 (15m)' },
    { id: 'r13', time: '17:30~18:15', kind: 'life',  title: '저녁 식사 (45m)' },
    { id: 'r14', time: '18:15~19:55', kind: 'cost',  title: '원가관리회계 1부 (1h 40m)' },
    { id: 'r15', time: '20:00', kind: 'med',   title: '💧 안약 점안 (녹내장)' },
    { id: 'r16', time: '20:05~20:55', kind: 'cost',  title: '원가관리회계 2부 (50m · 합계 2h 30m, 순공 10h 완료!)' },
    { id: 'r17', time: '20:55~21:20', kind: 'life',  title: '오늘 오답 · 타이머 · 루틴 점검 마감' },
    { id: 'r18', time: '21:20~21:40', kind: 'exercise', title: '실내 운동 20분 (월·수·금·일 · 안압 안전: 제자리 유산소+의자스쿼트+스트레칭 / 화·목·토는 5분 스트레칭)' },
    { id: 'r19', time: '21:40~22:30', kind: 'life',  title: '버퍼 (밀린 분량 · 하끝 눈도장)' },
    { id: 'r20', time: '22:30~23:30', kind: 'life',  title: '샤워 · 내일 준비 · 취침 전 화면 줄이기' },
    { id: 'r21', time: '23:30', kind: 'life',  title: '취침 (폰 끄고 불 줄이기 · 07:00 기상)' }
  ],

  /* 수면 · 기상 최종 규칙 (2026-12-29 확정) — 오늘 > 루틴 > 수면 규칙 시트 */
  sleepRules: [
    { id: 'sl-wake',  when: '07:00 기상',     tone: 'good',    text: '매일 알람 고정. 7시간 반 잤는데 피곤한 건 수면 관성이니 불 켜고 물 한 잔 마시기' },
    { id: 'sl-alarm', when: '알람 울리기 전', tone: 'plain',   text: '피곤하면 시계 안 보고 다시 잠. 완전 개운할 때만 시계 보고 7시 다 됐으면 기상' },
    { id: 'sl-early', when: '22:00 이전',     tone: 'plain',   text: '너무 일찍 자면 새벽에 깰 수 있으니 웬만하면 22시까지 버티기' },
    { id: 'sl-ok',    when: '22:00 ~ 23:30',  tone: 'primary', text: '졸리면 바로 자도 OK' },
    { id: 'sl-late',  when: '23:30 이후',     tone: 'warn',    text: '공부·폰 끄고 불 줄여서 웬만하면 자기. 안 졸려도 1시까지 빡센 공부 이어가는 건 비추 (어둡게 쉬거나 가볍게 정리하다 졸릴 때 취침)' },
    { id: 'sl-exc',   when: '예외',           tone: 'info',    text: '어쩌다 새벽 2~3시 넘어 잔 날만 08:00 기상 (낮잠은 20분 이내)' },
    { id: 'sl-etc',   when: '기타',           tone: 'plain',   text: '1.5시간 사이클 계산·멜라토닌 매일 복용은 둘 다 불필요' }
  ],

  /* 폰 집중 모드 — 허용 앱 · 추천 차단 스케줄 · 안내 경로 */
  focus: {
    apps: [
      { id: 'fa-music',   text: '음악 (멜론·유튜브 뮤직)' },
      { id: 'fa-gpt',     text: 'ChatGPT' },
      { id: 'fa-call',    text: '전화·문자' },
      { id: 'fa-tracker', text: 'CPA 트래커 (이 앱)' }
    ],
    schedule: [
      { label: '오전 집중', time: '08:15~11:30' },
      { label: '오후 집중 1', time: '12:15~15:15' },
      { label: '오후 집중 2', time: '15:45~17:15' },
      { label: '저녁 집중', time: '18:15~20:55' }
    ],
    guidePath: '설정 → 디지털 웰빙 및 자녀 보호 → 집중 모드'
  },

  /* 원가관리회계 시간 사수 트래커 (하루 목표 150분 = 2h 30m, 주 6일 = 15h) */
  costGuard: { goalMin: 150, weekDays: 6 },

  /* 과목별 취약 단원 — status: danger(위험) / caution(주의) / done(정복) */
  weakUnits: [
    { id: 'wu-adv-tax', subject: 'adv',  title: '법인세', memo: '' },
    { id: 'wu-adv-rev', subject: 'adv',  title: '수익', memo: '' },
    { id: 'wu-cost-alt', subject: 'cost', title: '대체원가 (사내대체가격)', memo: '', tag: '관리 우선' },
    { id: 'wu-cost-rel', subject: 'cost', title: '관련원가 (의사결정)', memo: '', tag: '관리 우선' },
    { id: 'wu-cost-cvp', subject: 'cost', title: '서비스업 CVP', memo: '', tag: '관리 우선' }
  ],
  weakHints: {
    audit: '하끝·기출 풀면서 바로 추가하세요',
    fin: '발견하면 바로 추가하세요'
  },

  /* 요일별 20분 실내 운동 (안압 안전) — 요일 인덱스: 일=0 … 토=6 */
  exerciseInfo: {
    safetyTip: '숨 참기 금지 · 힘쓸 때 후~ 내쉬기 · 머리 심장 아래로 오래 숙이지 않기',
    equipment: '덤벨 7kg · 매트 · 폼롤러'
  },
  exercise: [
    { day: 0, title: '유산소·리셋 20분', items: [
      { id: 'ex-d0-1', text: '제자리 걷기·사이드스텝 (7분)' },
      { id: 'ex-d0-2', text: '매트 글루트 브릿지 (15회×2세트)' },
      { id: 'ex-d0-3', text: '폼롤러 전신 (8분)' }
    ]},
    { day: 1, title: '하체·코어 20분', items: [
      { id: 'ex-d1-1', text: '제자리 걷기·무릎 들기 (3분)' },
      { id: 'ex-d1-2', text: '7kg 고블릿 스쿼트 (12회×3세트, 올라올 때 내쉬기)' },
      { id: 'ex-d1-3', text: '리버스 런지 (각 10회×2세트)' },
      { id: 'ex-d1-4', text: '매트 데드버그 (각 8회×2세트)' },
      { id: 'ex-d1-5', text: '폼롤러 허벅지·종아리 (4분)' }
    ]},
    { day: 2, title: '5분 회복', items: [
      { id: 'ex-d2-1', text: '폼롤러 등 상부 (2분)' },
      { id: 'ex-d2-2', text: '목·가슴·어깨 스트레칭 (3분)' }
    ]},
    { day: 3, title: '상체·등·자세 20분', items: [
      { id: 'ex-d3-1', text: '팔 돌리기·가슴 펴기 (2분)' },
      { id: 'ex-d3-2', text: '7kg 원암 덤벨 로우 (각 12회×3세트)' },
      { id: 'ex-d3-3', text: '7kg 덤벨 숄더 프레스 (10~12회×2세트, 올릴 때 내쉬기)' },
      { id: 'ex-d3-4', text: '푸쉬업·무릎푸쉬업 (10~12회×2세트)' },
      { id: 'ex-d3-5', text: '폼롤러 등·날개뼈 (4분)' }
    ]},
    { day: 4, title: '5분 회복', items: [
      { id: 'ex-d4-1', text: '폼롤러 등 상부 (2분)' },
      { id: 'ex-d4-2', text: '목·가슴·어깨 스트레칭 (3분)' }
    ]},
    { day: 5, title: '전신 순환 20분', items: [
      { id: 'ex-d5-1', text: '제자리 스텝·팔치기 (4분)' },
      { id: 'ex-d5-2', text: '7kg 스쿼트+컬 (10회×3세트)' },
      { id: 'ex-d5-3', text: '7kg 해머컬 (12회×2세트)' },
      { id: 'ex-d5-4', text: '매트 버드독 (각 8회×2세트)' },
      { id: 'ex-d5-5', text: '폼롤러 등·종아리 (4분)' }
    ]},
    { day: 6, title: '5분 회복', items: [
      { id: 'ex-d6-1', text: '폼롤러 등 상부 (2분)' },
      { id: 'ex-d6-2', text: '목·가슴·어깨 스트레칭 (3분)' }
    ]}
  ],

  /* 취약 단원 데일리 로테이션 — 요일 인덱스: 일=0, 월=1 … 토=6 */
  rotation: {
    masteryNote: '정복 기준: 2회 연속 정답→주의 / 2주 뒤 재정답→정복',
    rules: [
      { id: 'rot-adv', subject: 'adv', minutes: 25, count: '1~2문제', desc: '첫 25분 · 1~2문제',
        byDay: ['주간 오답 정리', '법인세', '수익', '법인세', '수익', '법인세', '수익'] },
      { id: 'rot-cost', subject: 'cost', minutes: 30, count: '1문제', desc: '첫 30분 · 1문제',
        byDay: ['주간 오답 정리', '대체원가', '관련원가', '서비스업 CVP', '대체원가', '관련원가', '서비스업 CVP'] }
    ]
  },

  /* 5개년 기출 O/△/X — 과목 × 연도 × 회차 */
  examYears: [2026, 2025, 2024, 2023, 2022],
  examSubjects: ['audit', 'cost', 'fin', 'adv']
};
