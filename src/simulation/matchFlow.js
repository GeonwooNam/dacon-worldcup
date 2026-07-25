import matchupData from "../data/wc22_matchup_profiles.json" with { type: "json" };

const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value));

const eventHash = (text) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967296;
};

export const PARAMETER_LABELS = {
  threat: "위협도",
  control: "주도권",
  security: "안정성",
  energy: "체력",
  morale: "사기",
};

export const INITIAL_STATE = {
  seed: 1,
  minute: 0,
  stoppage: { firstHalf: 3, secondHalf: 4 },
  score: { us: 0, them: 0 },
  formations: { home: "4-3-3", away: "4-2-3-1" },
  momentSchedule: null,
  scenarioDeck: [],
  parameters: { threat: 52, control: 54, security: 55, energy: 72, morale: 58 },
  handledMoments: [],
  activeMomentId: null,
  finished: false,
  log: [
    { minute: 0, type: "brief", text: "결승전 킥오프. 벤치는 90분 동안 경기 흐름에 맞춰 지시를 내려야 합니다." },
  ],
};

const hasTradeoff = (effects) => Object.values(effects).some((value) => value > 0) && Object.values(effects).some((value) => value < 0);

const choice = (id, title, instruction, expected, concerns, effects, success, failure, formation = null) => ({
  id,
  title,
  instruction,
  expected,
  concerns,
  effects,
  success,
  failure,
  formation,
  tradeoff: hasTradeoff(effects),
});

export const MATCH_MOMENTS = [
  {
    id: "early-pressure",
    minute: 12,
    tone: "warning",
    title: "상대 전방 압박이 빌드업을 막고 있다",
    trigger: (state) => state.parameters.control < 62,
    brief: "프랑스 투톱이 센터백의 안쪽 패스를 지우고 있습니다. 골키퍼까지 짧게 연결하면 압박에 갇힐 가능성이 큽니다.",
    choices: [
      choice("short-risk", "짧게 풀어 압박을 유인한다", "골키퍼-센터백-수비형 미드필더 삼각형을 유지한다.", ["압박을 벗기면 넓은 중원 공간 확보", "주도권을 뺏기지 않음"], ["자기 진영 실수는 바로 실점 위기", "초반 체력 소모가 큼"], { control: 10, threat: 4, security: -10, energy: -6 }, "탈압박이 성공하며 엔소가 전진 방향으로 돌아섰습니다.", "중앙 패스가 끊겨 박스 앞에서 급한 수비를 해야 했습니다."),
      choice("go-wide", "풀백 쪽으로 우회한다", "중앙을 고집하지 않고 터치라인 쪽 안전한 패스를 먼저 찾는다.", ["중앙 압박을 피함", "측면 전진 루트 확보"], ["공격 속도가 느려짐", "측면에 갇히면 후퇴 패스 반복"], { control: 5, security: 6, threat: -4, energy: -2 }, "측면 우회로 압박을 빠져나와 경기 리듬을 되찾았습니다.", "측면에서 갇히며 전진하지 못하고 롱볼로 처리했습니다."),
      choice("direct-ball", "전방으로 바로 넘긴다", "알바레스의 뒷공간 움직임과 세컨드볼을 노린다.", ["압박 구간을 생략", "상대 라인을 뒤로 물릴 수 있음"], ["공 소유를 쉽게 내줄 수 있음", "공격수가 고립될 수 있음"], { threat: 7, security: 2, control: -13, morale: -3 }, "직접 패스가 상대 수비를 물러나게 하며 세컨드볼을 따냈습니다.", "긴 패스가 반복적으로 끊겨 초반 흐름을 내줬습니다."),
      choice("keeper-long", "골키퍼 킥을 길게 가져간다", "골키퍼가 측면 전방을 향해 길게 차고 라인을 함께 올린다.", ["가장 위험한 첫 압박을 회피", "라인 전체가 전진할 시간 확보"], ["정확도가 낮으면 곧바로 상대 소유", "세컨드볼 경합에 밀리면 다시 압박"], { security: 7, energy: 3, control: -9, threat: -2 }, "긴 킥 이후 라인이 올라가며 자기 진영 압박에서 벗어났습니다.", "세컨드볼을 내줘 다시 수비 라인이 뒤로 밀렸습니다."),
      choice("calm-message", "선수들에게 침착하라고 지시한다", "전술 변화보다 첫 터치와 몸 방향을 강조한다.", ["사기와 안정감 회복", "무리한 패스 감소"], ["즉각적인 전진 해법은 부족", "상대 압박 강도는 그대로"], { morale: 9, security: 4, threat: -5, control: -2 }, "선수들이 성급한 전진 패스를 줄이며 실수를 통제했습니다.", "안정은 찾았지만 압박을 실제로 깨지는 못했습니다."),
    ],
  },
  {
    id: "flank-overload",
    minute: 20,
    tone: "warning",
    title: "우리 오른쪽이 반복해서 수적 열세다",
    trigger: (state) => state.parameters.security < 66,
    brief: "프랑스가 음바페와 풀백을 같은 측면에 배치해 2대1을 만들고 있습니다. 몰리나가 안쪽과 바깥쪽을 동시에 막아야 합니다.",
    animation: "상대 두 선수가 한쪽 측면에서 우리 풀백을 고립시키고 있습니다.",
    choices: [
      choice("wing-help", "윙어를 내려 2대2로 맞춘다", "오른쪽 윙어가 풀백 옆까지 복귀한다.", ["측면 수적 열세 해소", "돌파와 크로스 동시 차단"], ["역습 출발 위치가 낮아짐", "윙어 체력 소모"], { security: 12, control: 3, threat: -9, energy: -7 }, "두 명이 간격을 맞춰 측면 돌파를 막고 공을 되찾았습니다.", "윙어가 너무 깊게 묶여 공을 되찾은 뒤 전진할 선수가 없었습니다."),
      choice("shift-block", "팀 전체를 오른쪽으로 이동시킨다", "미드필더까지 공 쪽으로 좁혀 패스 길을 닫는다.", ["볼 주변 수적 우위", "세컨드볼 회수 증가"], ["반대 측면 전환에 취약", "대형 이동량 증가"], { control: 8, security: 7, energy: -8, threat: -3 }, "팀 전체가 함께 이동해 상대의 짧은 연결을 끊었습니다.", "프랑스가 한 번에 반대편으로 전환해 넓은 공간을 공략했습니다."),
      choice("attack-space", "비워진 상대 풀백 뒤를 먼저 찌른다", "탈취하면 수비보다 빠르게 측면 뒷공간으로 보낸다.", ["상대 풀백 전진 억제", "직접적인 역습 기회"], ["수비 문제 자체는 남음", "첫 패스 실패 시 큰 위기"], { threat: 13, morale: 4, security: -9, control: -4 }, "빠른 뒷공간 패스가 상대 풀백을 자기 진영으로 물러나게 했습니다.", "첫 전진 패스가 끊겨 불균형한 상태로 다시 수비했습니다."),
      choice("back-three", "수비 시 백3로 변형한다", "수비형 미드필더가 센터백 사이로 내려가 측면 커버를 맡는다.", ["측면 커버 선수 확보", "뒷공간 안정"], ["중앙 미드필드 숫자 감소", "전진 패스 연결 약화"], { security: 14, energy: 3, control: -8, threat: -6 }, "추가 커버 선수가 측면 뒤 공간을 먼저 차지했습니다.", "미드필더가 내려가자 중앙 전진 연결이 끊겼습니다.", { home: "3-4-3" }),
      choice("trust-fullback", "풀백에게 적극적인 일대일을 주문한다", "지원보다 먼저 전진해 상대 첫 터치를 압박한다.", ["상대 공격 방향을 빠르게 차단", "팀 대형을 유지"], ["한 번 벗겨지면 넓은 공간", "경고와 체력 위험"], { control: 5, morale: 6, security: -8, energy: -5 }, "풀백의 빠른 전진 수비가 상대의 첫 터치를 끊었습니다.", "첫 압박이 벗겨지며 센터백이 넓은 측면을 커버해야 했습니다."),
    ],
  },
  {
    id: "dominant-spell",
    minute: 28,
    tone: "positive",
    title: "우리 흐름이다. 한 번 더 밀어붙일 수 있다",
    trigger: (state) => state.parameters.control + state.parameters.threat + state.parameters.morale >= 170,
    brief: "최근 10분 동안 상대 진영에서 공을 오래 잡았습니다. 선수들이 자신감을 얻었지만, 무리하면 역습을 맞을 수 있습니다.",
    choices: [
      choice("encourage", "계속 좋다고 격려한다", "구조는 유지하고 자신감만 끌어올린다.", ["사기 상승", "무리한 구조 변화 없음"], ["상대가 적응할 시간을 줌", "직접적인 찬스 증가는 제한적"], { morale: 12, security: 3, threat: -2, energy: -2 }, "벤치의 격려에 선수들이 여유 있게 공을 돌리며 압박을 이어갔습니다.", "분위기는 좋았지만 마무리 패스가 나오지 않아 흐름이 식었습니다."),
      choice("push-fullbacks", "풀백을 더 높게 올린다", "양쪽 폭을 끝까지 벌려 컷백 경로를 만든다.", ["박스 근처 숫자 증가", "상대 블록을 좌우로 흔듦"], ["측면 뒷공간 노출", "풀백 체력 소모"], { threat: 12, control: 4, security: -12, energy: -8 }, "높게 올라간 풀백이 낮은 크로스로 결정적인 슈팅을 만들었습니다.", "전진한 풀백 뒤로 상대가 빠르게 전환해 위험한 역습을 만들었습니다."),
      choice("shoot-more", "박스 앞에서 슈팅을 늘린다", "완벽한 패스보다 리바운드와 굴절을 노린다.", ["흐름을 실제 슈팅으로 전환", "세컨드볼 혼전 유도"], ["낮은 품질의 슈팅 증가", "공 소유가 빨리 끝남"], { threat: 9, morale: 3, control: -7, security: -3 }, "박스 앞 슈팅이 굴절되며 코너킥과 추가 압박을 만들었습니다.", "성급한 중거리 슈팅이 반복되어 점유 흐름을 스스로 끊었습니다."),
      choice("save-rhythm", "템포를 낮춰 지배를 유지한다", "상대가 나오도록 기다리고 무리한 침투를 줄인다.", ["주도권 유지", "역습 위험 감소"], ["좋은 흐름에서 득점 압박이 약해짐", "상대 수비가 회복"], { control: 10, security: 8, threat: -8, morale: -2 }, "템포를 낮추자 상대가 성급하게 나오며 다시 공간이 열렸습니다.", "지나치게 안정적으로 운영해 상대 수비가 완전히 정렬했습니다."),
      choice("target-star", "핵심 선수에게 더 몰아준다", "메시가 마지막 패스를 더 많이 선택하게 한다.", ["가장 질 좋은 판단에 공격 집중", "한 번의 패스로 경기 균열 가능"], ["상대 마킹도 함께 집중", "공격 방향이 예측 가능"], { threat: 10, morale: 5, control: -5, energy: -4 }, "메시가 좁은 틈으로 침투 패스를 넣으며 큰 기회를 만들었습니다.", "공이 한 선수에게 몰리자 상대가 협력 수비로 흐름을 끊었습니다."),
    ],
  },
  {
    id: "finishing-doubt",
    minute: 36,
    tone: "warning",
    title: "기회는 만들지만 마무리가 조급하다",
    trigger: (state) => state.score.us === 0 && state.parameters.threat >= 48,
    brief: "박스 근처까지는 네 차례 도달했지만 마지막 선택이 급했습니다. 공격수들이 득점하지 못한 시간에 신경 쓰기 시작합니다.",
    animation: "우리 공격수들이 박스 앞까지 전진하지만 슈팅 각도가 빠르게 닫힙니다.",
    choices: [
      choice("encourage-forwards", "공격수들에게 계속 시도하라고 격려한다", "실수보다 좋은 위치에 도달한 과정을 칭찬한다.", ["공격진 사기 상승", "기존 공격 구조 유지"], ["마무리 방식은 그대로", "실패가 반복되면 역효과"], { morale: 13, threat: 4, control: -2, energy: -2 }, "공격수들이 자신감을 되찾아 한 번 더 침착하게 슈팅했습니다.", "격려 뒤에도 조급한 슈팅이 이어져 답답함이 커졌습니다."),
      choice("one-more-pass", "박스 안에서 한 번 더 패스한다", "첫 슈팅보다 더 좋은 동료의 각도를 찾는다.", ["슈팅 품질 상승", "골키퍼 위치를 흔듦"], ["패스 한 번이 많아 차단될 수 있음", "직접 슈팅 수 감소"], { threat: 9, control: 5, energy: -3, morale: -3 }, "추가 패스가 골키퍼를 움직여 빈 골문 슈팅을 만들었습니다.", "한 번 더 연결하려는 순간 수비가 돌아와 기회를 잃었습니다."),
      choice("early-cross", "수비가 갖추기 전에 빠르게 올린다", "측면에서 첫 터치 후 바로 박스 안으로 보낸다.", ["수비 정렬 전 경합", "공격 횟수 증가"], ["크로스 정확도 저하", "점유가 빨리 끝남"], { threat: 8, energy: 2, control: -8, security: -2 }, "이른 크로스가 수비 뒤 공격수에게 정확히 도착했습니다.", "준비되지 않은 크로스가 골키퍼에게 쉽게 잡혔습니다."),
      choice("midfield-shot", "2선 중거리 슈팅을 허용한다", "박스가 닫히면 리바운드와 세컨드볼을 노린다.", ["밀집 수비를 밖으로 끌어냄", "예상 밖 슈팅 경로"], ["낮은 확률의 슈팅", "역습의 시작이 될 수 있음"], { threat: 6, morale: 3, control: -6, security: -5 }, "중거리 슈팅이 수비에 맞고 굴절돼 큰 기회가 됐습니다.", "먼 거리 슈팅이 벗어나며 상대에게 숨 돌릴 시간을 줬습니다."),
      choice("hold-composure", "변화 없이 침착함을 강조한다", "득점보다 올바른 위치 선정을 반복하도록 한다.", ["조급함과 사기 하락 방지", "수비 균형 유지"], ["즉각적인 해결책 부족", "무득점 시간이 길어짐"], { morale: 8, security: 5, threat: -4, control: -2 }, "선수들이 결과보다 움직임에 집중하며 다시 좋은 기회를 만들었습니다.", "안정감은 생겼지만 전반 종료 전 득점 위협은 줄었습니다."),
    ],
  },
  {
    id: "under-siege",
    minute: 46,
    tone: "danger",
    title: "반복적으로 밀리고 있다",
    trigger: (state) => state.parameters.security + state.parameters.energy < 112 || state.score.us > state.score.them,
    brief: "상대가 후반 시작부터 템포를 올렸습니다. 우리 미드필드와 수비 라인 사이 간격이 벌어지고 있습니다.",
    choices: [
      choice("low-block", "라인을 내리고 5-4-1처럼 막는다", "윙어까지 내려 박스 폭을 닫는다.", ["뒷공간 제거", "박스 안 수적 우위"], ["계속 세컨드볼을 허용", "전방 탈출구 부족"], { security: 16, energy: 5, threat: -14, control: -12 }, "좁은 블록이 상대의 침투 패스를 연속으로 차단했습니다.", "너무 깊게 내려서 박스 앞 슈팅을 계속 허용했습니다.", { home: "5-4-1" }),
      choice("fresh-mid", "중원을 먼저 교체한다", "왕복 능력이 좋은 미드필더로 세컨드볼을 회수한다.", ["체력과 압박 거리 회복", "수비 전환 안정"], ["공격 창의성 감소", "교체 카드 사용"], { energy: 14, security: 10, control: 5, threat: -6 }, "신선한 미드필더가 박스 앞 패스를 끊으며 흐름을 멈췄습니다.", "수비는 안정됐지만 전방 연결이 약해져 다시 밀렸습니다."),
      choice("counter-outlet", "빠른 공격수 한 명을 전방에 남긴다", "수비 가담을 줄이고 상대 센터백을 묶는다.", ["상대 풀백 전진 억제", "탈취 후 한 번에 찬스 가능"], ["중원 수비 숫자 부족", "패스 실패 시 다시 수비"], { threat: 11, security: -6, control: -4, energy: 3 }, "전방에 남은 공격수가 상대 라인을 내리게 만들었습니다.", "중원 한 명이 부족해 상대가 라인 사이에서 계속 공을 받았습니다."),
      choice("press-trigger", "첫 패스만 강하게 압박한다", "상대 센터백의 약한 발 패스를 압박 트리거로 삼는다.", ["상대 흐름의 출발점 차단", "높은 위치 탈취 가능"], ["압박 실패 시 넓은 공간 노출", "체력 급감"], { control: 10, threat: 7, security: -10, energy: -14 }, "정해진 트리거 압박이 상대 백패스 실수를 만들었습니다.", "압박이 한 번 풀리자 수비 라인이 넓은 공간을 막아야 했습니다."),
      choice("timeout-talk", "선수들에게 버티는 시간을 만든다", "스로인과 프리킥에서 시간을 쓰며 호흡을 회복시킨다.", ["체력과 사기 회복", "상대 공세 리듬 차단"], ["소극적인 신호로 보일 수 있음", "공격 전환은 느려짐"], { energy: 9, morale: 6, security: 4, threat: -7 }, "경기 속도를 죽이며 상대의 연속 공격 리듬을 끊었습니다.", "소극적인 분위기가 강해져 공을 잡아도 전진하지 못했습니다."),
    ],
  },
  {
    id: "fatigue-gap",
    minute: 58,
    tone: "danger",
    title: "중원 압박 간격이 체력 때문에 벌어진다",
    trigger: (state) => state.parameters.energy < 70,
    brief: "전반에는 함께 움직였던 미드필더들이 이제 한 박자씩 늦습니다. 공 주변에 도착해도 두 번째 움직임을 따라가지 못합니다.",
    animation: "우리 미드필더의 복귀가 늦어지며 두 라인 사이 공간이 커집니다.",
    choices: [
      choice("double-mid-sub", "미드필더 두 명을 동시에 교체한다", "활동량과 압박 속도를 한 번에 회복한다.", ["중원 체력 즉시 회복", "세컨드볼 대응 개선"], ["교체 카드 대량 사용", "기존 패스 호흡 변화"], { energy: 20, security: 8, control: 5, threat: -5 }, "신선한 중원이 압박 거리를 회복하며 경기 흐름을 바꿨습니다.", "새 조합의 패스 타이밍이 맞지 않아 전진 과정이 끊겼습니다."),
      choice("compact-lines", "두 라인의 간격을 좁힌다", "전진 압박을 줄이고 이동 거리를 짧게 만든다.", ["중앙 공간 제거", "체력 소모 감소"], ["상대가 편하게 전진", "공격 위치가 낮아짐"], { security: 12, energy: 7, threat: -10, control: -6 }, "좁아진 간격이 상대의 라인 사이 패스를 차단했습니다.", "압박이 약해져 상대가 하프라인까지 편하게 전진했습니다."),
      choice("slow-possession", "점유로 회복 시간을 번다", "안전한 패스를 늘려 공 없는 움직임을 줄인다.", ["체력 회복과 상대 공격 차단", "경기 템포 통제"], ["전진 속도 감소", "후방 실수 위험"], { energy: 10, control: 11, threat: -8, security: -3 }, "긴 점유로 선수들이 호흡을 되찾았습니다.", "느린 후방 패스가 압박에 걸려 위험 지역에서 공을 잃었습니다."),
      choice("selective-press", "압박 구간을 상대 진영으로 제한한다", "후방에서는 블록을 지키고 백패스에만 전진한다.", ["체력을 쓰는 순간이 명확", "높은 위치 탈취 가능"], ["트리거가 늦으면 압박 불발", "중간 구간을 내줌"], { control: 7, energy: 5, security: -5, threat: -3 }, "약속된 백패스에만 압박해 적은 움직임으로 공을 되찾았습니다.", "압박 시작 신호가 엇갈려 몇 명만 전진했습니다."),
      choice("keep-intensity", "현재 강도를 유지하라고 독려한다", "교체 없이 정신력으로 10분을 더 버틴다.", ["공세와 압박 강도 유지", "교체 카드 보존"], ["막판 체력 급락", "부상과 수비 지연 위험"], { morale: 10, threat: 5, energy: -14, security: -7 }, "선수들이 한 번 더 힘을 내 상대 전진을 밀어냈습니다.", "짧은 반등 뒤 체력이 급격히 떨어져 복귀가 더 늦어졌습니다."),
    ],
  },
  {
    id: "protect-lead-morale",
    minute: 66,
    tone: "positive",
    title: "리드와 자신감을 함께 관리할 시간이다",
    trigger: (state) => state.score.us > state.score.them,
    brief: "선수들은 승리를 의식하기 시작했습니다. 자신감을 유지하면서도 지나치게 일찍 내려서지 않게 해야 합니다.",
    animation: "우리 팀이 앞서 있지만 조금씩 자기 진영으로 물러나고 있습니다.",
    choices: [
      choice("praise-control", "침착한 운영을 칭찬한다", "공을 가졌을 때의 판단과 간격 유지를 격려한다.", ["사기와 집중력 상승", "기존 구조 유지"], ["상대 전술 변화에는 수동적", "추가골 위협은 작음"], { morale: 14, control: 5, threat: -3, energy: -2 }, "선수들이 리드에 위축되지 않고 차분하게 공을 소유했습니다.", "칭찬 뒤 플레이가 안전 위주로 변해 상대가 전진했습니다."),
      choice("seek-second", "추가골로 경기를 끝내자고 독려한다", "전방 숫자를 유지하고 상대 뒷공간을 계속 노린다.", ["상대 공세 억제", "경기를 끝낼 득점 가능"], ["리드 상황에서 역습 노출", "체력 소모"], { threat: 13, morale: 6, security: -10, energy: -7 }, "빠른 역습이 추가골에 가까운 기회를 만들었습니다.", "추가골을 노리다 공을 잃어 동점 위기를 허용했습니다."),
      choice("fresh-defender", "수비수를 교체해 집중력을 보강한다", "지친 풀백을 빼고 대인 수비가 좋은 선수를 넣는다.", ["측면 안정과 체력 회복", "경고 위험 감소"], ["공격 가담 품질 감소", "교체 후 호흡 위험"], { security: 14, energy: 9, threat: -7, control: -2 }, "새 수비수가 첫 경합을 이기며 상대의 공격 방향을 막았습니다.", "교체 직후 센터백과 간격이 맞지 않아 침투를 허용했습니다."),
      choice("keep-ball-lead", "점유하며 상대를 뛰게 한다", "위험한 전진보다 짧은 패스로 시간을 통제한다.", ["상대 공격 시간 감소", "우리 체력 소비 절감"], ["후방 실수 시 치명적", "공격수가 고립"], { control: 13, energy: 6, security: 3, threat: -10 }, "공을 오래 소유하며 상대 공세와 시간을 함께 줄였습니다.", "자기 진영 패스가 끊겨 리드가 위협받았습니다."),
      choice("drop-block", "수비 블록을 한 줄 내린다", "뒷공간을 먼저 지키고 상대 크로스를 허용한다.", ["직선적인 침투 차단", "역할이 단순하고 명확"], ["계속된 크로스와 세컨드볼", "주도권 완전 상실"], { security: 12, energy: 4, control: -13, threat: -11 }, "수비 블록이 뒷공간을 지우며 상대 침투를 무력화했습니다.", "너무 깊게 내려가 박스 앞에서 연속 공격을 허용했습니다.", { home: "5-4-1" }),
    ],
  },
  {
    id: "trailing-morale",
    minute: 66,
    tone: "urgent",
    title: "실점 뒤 선수들의 고개가 내려갔다",
    trigger: (state) => state.score.us < state.score.them,
    brief: "득점이 필요하지만 패스 속도와 움직임이 오히려 줄었습니다. 전술 변화 전에 선수들이 다시 경기를 믿게 해야 할 수 있습니다.",
    animation: "실점 이후 우리 선수들의 전진 간격과 지원 움직임이 줄었습니다.",
    choices: [
      choice("rally-team", "모아 놓고 아직 충분하다고 격려한다", "주장을 중심으로 다음 10분의 목표를 분명히 한다.", ["사기와 집중력 회복", "전술 구조 유지"], ["즉각적인 화력 변화 없음", "반응하지 않는 선수도 있음"], { morale: 18, control: 4, threat: -2, energy: -3 }, "선수들이 다시 목소리를 내며 전진 속도를 높였습니다.", "메시지는 전달됐지만 플레이 속도는 쉽게 살아나지 않았습니다."),
      choice("attacking-sub", "공격적인 교체로 신호를 보낸다", "창의적인 공격수를 투입해 팀에 승부 의지를 보여준다.", ["위협도와 선수단 기대 상승", "새로운 패스 선택지"], ["중원 균형 감소", "교체 선수가 적응할 시간 필요"], { threat: 14, morale: 10, security: -8, control: -4 }, "공격적인 교체가 팀 전체의 움직임을 빠르게 만들었습니다.", "공격수만 늘고 연결이 부족해 전방이 더 고립됐습니다."),
      choice("simplify-plan", "공격 경로를 하나로 단순화한다", "왼쪽 전환과 컷백만 반복해 판단 부담을 줄인다.", ["선수 판단 속도 상승", "공격 패턴 완성도 개선"], ["상대가 읽기 쉬움", "반대 측면 활용 감소"], { threat: 9, control: 6, morale: 4, security: -4 }, "명확한 패턴이 빠른 컷백 기회로 이어졌습니다.", "상대가 공격 방향을 읽고 측면을 미리 봉쇄했습니다."),
      choice("raise-tempo", "패스와 재개 속도를 모두 올린다", "스로인과 프리킥까지 빠르게 시작한다.", ["남은 시간 공격 횟수 증가", "상대 정렬 전 전진"], ["실수와 체력 소모 증가", "경기가 난타전이 됨"], { threat: 10, control: 5, energy: -12, security: -10 }, "빠른 재개가 상대가 정렬되기 전 슈팅을 만들었습니다.", "속도만 빨라지고 정확도가 떨어져 공수 전환이 반복됐습니다."),
      choice("stay-patient", "계획을 믿고 조급함을 막는다", "포지션을 지키며 한 골씩 따라가도록 한다.", ["불필요한 실수 감소", "수비 균형 유지"], ["시간이 부족해질 수 있음", "감정적 반전이 약함"], { morale: 8, security: 7, control: 4, threat: -8 }, "차분한 전개로 다시 박스 앞까지 도달했습니다.", "안전한 패스가 길어지며 추격 시간이 줄었습니다."),
    ],
  },
  {
    id: "level-stalemate",
    minute: 66,
    tone: "warning",
    title: "균형이 길어지며 경기가 굳어간다",
    trigger: (state) => state.score.us === state.score.them,
    brief: "양 팀 모두 위험을 줄이면서 중앙에서 공만 오갑니다. 먼저 변화를 주면 우위를 잡을 수 있지만 균형을 깨는 위험도 있습니다.",
    animation: "양 팀 라인이 중앙에서 맞물려 전진 패스 공간이 거의 없습니다.",
    choices: [
      choice("free-eight", "중앙 미드필더 한 명에게 자유를 준다", "수비 위치를 벗어나 박스 사이를 자유롭게 움직이게 한다.", ["예측하기 어려운 침투", "중앙 연결점 증가"], ["공을 잃으면 원래 자리 비움", "동료의 커버 부담"], { threat: 11, control: 5, security: -9, energy: -4 }, "자유롭게 움직인 미드필더가 라인 사이에서 전진 패스를 받았습니다.", "미드필더가 비운 자리로 상대가 빠르게 전환했습니다."),
      choice("swap-wings", "양쪽 윙어 위치를 바꾼다", "다른 발 방향과 드리블 각도로 풀백을 시험한다.", ["새로운 일대일 구도", "수비의 익숙한 대응을 흔듦"], ["선수별 선호 위치 이탈", "수비 가담 호흡 변화"], { threat: 9, morale: 4, control: -4, security: -3 }, "바뀐 드리블 방향이 상대 풀백의 균형을 무너뜨렸습니다.", "윙어들이 익숙하지 않은 위치에서 공을 오래 끌었습니다."),
      choice("box-midfield", "중앙을 네 명으로 만든다", "윙어 한 명을 안쪽에 세워 패스 숫자를 늘린다.", ["중앙 수적 우위", "압박을 짧은 패스로 탈출"], ["한쪽 공격 폭 감소", "상대 풀백 전진 허용"], { control: 13, threat: 4, security: 2, energy: -7 }, "중앙 네 명의 짧은 패스가 상대 미드필드를 끌어냈습니다.", "폭이 줄어 상대가 중앙에 더 좁게 모였습니다.", { home: "4-2-2-2" }),
      choice("direct-switch", "반대 측면 전환을 빨리 한다", "중앙을 거치지 않고 풀백에서 반대 윙어로 보낸다.", ["밀집 구간 생략", "넓은 측면 일대일"], ["긴 패스 실패 위험", "세컨드볼 대형이 넓어짐"], { threat: 8, control: -7, security: -5, energy: 2 }, "빠른 전환이 반대쪽 윙어에게 넓은 공간을 열었습니다.", "전환 패스가 짧아 중앙에서 역습을 허용했습니다."),
      choice("wait-error", "균형을 유지하며 상대 실수를 기다린다", "무리한 변화 없이 세컨드볼 위치를 먼저 잡는다.", ["실점 위험 억제", "후반 막판 체력 보존"], ["경기 주도권을 잡을 기회 감소", "상대도 안정적으로 운영"], { security: 9, energy: 6, threat: -9, morale: -2 }, "안정된 위치가 상대의 성급한 전진 패스를 끊었습니다.", "양 팀 모두 위험을 피하며 득점 가능성이 더 낮아졌습니다."),
    ],
  },
  {
    id: "late-chase",
    minute: 72,
    tone: "urgent",
    title: "득점이 필요하다",
    trigger: (state) => state.score.us <= state.score.them,
    brief: "시간이 줄어들고 있습니다. 무리하지 않으면 찬스가 부족하지만, 무리하면 한 번의 역습으로 경기가 끝날 수 있습니다.",
    choices: [
      choice("cb-forward", "센터백을 최전방에 올린다", "제공권 좋은 센터백을 박스 안 타깃으로 쓴다.", ["공중볼과 세컨드볼 우위", "박스 안 숫자 증가"], ["역습 시 센터백 부족", "공격 경로가 단순해짐"], { threat: 18, morale: 4, security: -22, control: -6 }, "센터백이 크로스를 떨궈 결정적인 동점 기회를 만들었습니다.", "크로스가 차단된 뒤 비어 있는 후방으로 상대가 질주했습니다.", { home: "3-3-4" }),
      choice("two-strikers", "투톱으로 바꾼다", "측면 한 명을 줄이고 박스 안 움직임을 늘린다.", ["센터백 사이 선택 부담 증가", "두 번째 볼 반응 속도 상승"], ["측면 수비 지원 감소", "중앙이 좁아질 수 있음"], { threat: 13, morale: 3, security: -10, control: -4 }, "두 공격수의 엇갈린 움직임이 수비 라인을 흔들었습니다.", "측면 지원이 줄어 상대 풀백이 편하게 전진했습니다.", { home: "4-4-2" }),
      choice("patient-final", "마지막 패스의 질을 높인다", "무리한 크로스 대신 박스 앞에서 한 번 더 만든다.", ["높은 품질의 찬스 추구", "역습 위험 상대적으로 낮음"], ["시간이 부족", "박스 안 숫자 부족"], { control: 11, security: 5, threat: 4, energy: -4 }, "한 번 더 만든 패스가 수비 사이로 들어가 결정적인 슈팅을 만들었습니다.", "좋은 위치까지 갔지만 슈팅 전 시간이 너무 오래 걸렸습니다."),
      choice("all-press", "전원 압박으로 공을 바로 되찾는다", "상대가 공을 잡으면 곧바로 둘러싸 시간을 빼앗는다.", ["공격 횟수 증가", "상대 실수 유도"], ["압박 실패 시 대형 붕괴", "막판 체력 소진"], { control: 8, threat: 12, security: -16, energy: -18 }, "강한 압박이 상대 클리어링 실수를 만들며 다시 공격권을 가져왔습니다.", "상대가 압박을 벗기자 복귀할 힘이 부족해 큰 위기를 맞았습니다."),
      choice("calm-belief", "선수들에게 침착함과 믿음을 준다", "무작정 올리지 말고 약속된 움직임을 반복하게 한다.", ["사기 유지", "성급한 실수 감소"], ["즉각적인 화력 증가는 적음", "관중과 시간 압박은 계속됨"], { morale: 14, security: 3, threat: -3, energy: -2 }, "선수들이 조급함을 줄이고 약속된 패턴으로 박스 근처까지 전진했습니다.", "침착한 운영이 오히려 느리게 느껴지며 시간이 빠르게 흘렀습니다."),
    ],
  },
  {
    id: "late-set-piece",
    minute: 78,
    tone: "warning",
    title: "중요한 코너킥, 몇 명을 올릴 것인가",
    trigger: () => true,
    brief: "후반 막판 코너킥을 얻었습니다. 박스 안 숫자를 늘리면 득점 확률이 오르지만 상대의 빠른 공격수들이 하프라인에서 기다립니다.",
    animation: "우리 선수들이 박스에 모이는 동안 상대 공격수 두 명은 역습 위치를 잡습니다.",
    choices: [
      choice("six-in-box", "여섯 명을 박스에 넣는다", "센터백까지 모두 올라가 첫 공과 세컨드볼을 노린다.", ["제공권과 혼전 숫자 극대화", "한 번의 세트피스로 득점 가능"], ["역습 수비 숫자 부족", "클리어링 후 중앙이 비어 있음"], { threat: 17, morale: 4, security: -18, energy: -5 }, "많은 숫자가 세컨드볼을 따내 결정적인 슈팅을 만들었습니다.", "첫 공이 걷히자 상대 공격수들이 비어 있는 하프라인을 질주했습니다."),
      choice("four-balanced", "네 명만 올리고 균형을 지킨다", "센터백 한 명과 미드필더를 후방에 남긴다.", ["득점과 역습 대비의 균형", "두 번째 공격 지속 가능"], ["박스 안 제공권 숫자는 부족", "명확한 우위가 없음"], { threat: 7, security: 7, control: 4, energy: -3 }, "균형 잡힌 배치가 걷힌 공을 회수해 다시 공격하게 했습니다.", "박스 숫자가 부족해 좋은 크로스를 상대가 먼저 걷어냈습니다."),
      choice("short-corner", "짧은 코너로 수비를 끌어낸다", "두 명이 짧게 연결해 크로스 각도를 바꾼다.", ["밀집 수비를 바깥으로 유도", "공 소유와 재공격 유지"], ["박스 안 숫자 한 명 감소", "압박에 갇히면 기회 소멸"], { control: 10, threat: 6, security: 3, energy: -6 }, "짧은 연결이 수비 한 명을 끌어내며 좋은 크로스 각도를 만들었습니다.", "두 선수가 측면 압박에 갇혀 크로스도 하지 못했습니다."),
      choice("edge-shot", "박스 바깥 세컨드볼을 설계한다", "첫 크로스는 뒤로 떨어뜨리고 중거리 슈팅을 준비한다.", ["수비가 예상하기 어려움", "걷힌 공을 즉시 슈팅"], ["정교한 실행 필요", "슈팅이 막히면 바로 역습"], { threat: 10, control: 4, security: -8, morale: 2 }, "약속된 세컨드볼이 박스 정면의 노마크 슈팅으로 이어졌습니다.", "패턴이 어긋나 공이 상대 역습의 출발점이 됐습니다."),
      choice("play-safe", "코너에서도 공을 지킨다", "리드 또는 균형을 위해 가까운 패스로 시간을 쓴다.", ["상대 역습 차단", "경기 시간과 점유 관리"], ["좋은 득점 기회를 포기", "선수들의 공격 의지가 떨어질 수 있음"], { security: 12, control: 8, threat: -14, morale: -4 }, "코너 부근에서 공을 지키며 상대의 공격 시간을 줄였습니다.", "소극적인 선택에 공격진의 리듬과 자신감이 떨어졌습니다."),
    ],
  },
  {
    id: "closing-minutes",
    minute: 84,
    tone: "final",
    title: "마지막 운영을 결정해야 한다",
    trigger: () => true,
    brief: "남은 시간은 많지 않습니다. 현재 스코어와 선수들의 체력에 맞춰 마지막 방향을 정해야 합니다.",
    choices: [
      choice("protect-box", "박스 보호를 최우선으로 한다", "공보다 중앙 공간과 슈팅 각도를 먼저 지운다.", ["실점 위험 최소화", "수비 역할이 명확"], ["동점 또는 역전이 필요하면 소극적", "상대에게 계속 공을 줌"], { security: 18, energy: 2, threat: -16, control: -10 }, "박스 앞 공간을 닫아 상대의 마지막 슈팅을 어렵게 만들었습니다.", "계속 내려선 탓에 상대가 여러 차례 재공격을 이어갔습니다."),
      choice("corner-flag", "시간을 쓴다", "측면과 코너 부근에서 파울과 스로인을 유도한다.", ["시계가 흐름", "상대 공격 횟수 감소"], ["공을 잃으면 전환 속도가 느림", "득점 기회는 거의 없음"], { control: 8, security: 7, threat: -13, morale: -2 }, "코너 부근에서 시간을 쓰며 상대가 조급해지게 만들었습니다.", "시간을 쓰려다 공을 빼앗겨 수비 전환이 늦었습니다."),
      choice("last-attack", "마지막 한 번을 크게 건다", "가장 빠른 공격 루트로 박스 안 숫자를 늘린다.", ["극적인 득점 가능성", "선수들에게 명확한 목표"], ["실패하면 바로 역습", "체력 잔량을 모두 사용"], { threat: 20, morale: 8, security: -20, energy: -12 }, "마지막 총공세가 박스 안 혼전을 만들며 결정적인 슈팅으로 이어졌습니다.", "무리한 총공세가 끊기며 상대가 빈 공간으로 역습했습니다."),
      choice("penalty-mind", "승부차기까지 염두에 둔다", "위험한 전진을 줄이고 키커들의 심리 안정에 집중한다.", ["사기와 체력 보존", "불필요한 실점 위험 감소"], ["정규시간 승부를 포기하는 신호", "상대도 회복"], { morale: 10, energy: 8, security: 5, threat: -12 }, "선수들이 마지막 압박을 버티며 승부차기까지 갈 준비를 했습니다.", "너무 일찍 승부차기를 생각하며 마지막 공격 기회를 놓쳤습니다."),
      choice("captain-order", "주장에게 현장 조율을 맡긴다", "벤치는 큰 원칙만 주고 선수들이 위치를 직접 조정한다.", ["현장 판단 속도 상승", "선수 책임감과 집중력 증가"], ["지시가 모호하게 전달될 수 있음", "전술 구조가 느슨해질 수 있음"], { morale: 8, control: 5, security: -4, threat: -2 }, "주장이 간격을 계속 조정하며 마지막 혼란을 줄였습니다.", "현장 조율이 늦어지며 선수들 사이 역할이 겹쳤습니다."),
    ],
  },
];

const legacyPhases = {
  "early-pressure": [6, 25],
  "flank-overload": [12, 38],
  "dominant-spell": [18, 60],
  "finishing-doubt": [25, 55],
  "under-siege": [40, 68],
  "fatigue-gap": [52, 75],
  "protect-lead-morale": [60, 78],
  "trailing-morale": [60, 78],
  "level-stalemate": [60, 78],
  "late-chase": [68, 83],
  "late-set-piece": [72, 87],
  "closing-minutes": [82, 87],
};
for (const moment of MATCH_MOMENTS) moment.phase = legacyPhases[moment.id];

const scenarioChoices = (id) => MATCH_MOMENTS.find((moment) => moment.id === id).choices.map((item) => ({ ...item }));
const isBackThree = (formation) => formation.startsWith("3-");
const isBackFour = (formation) => formation.startsWith("4-");
const isFourThree = (formation) => ["4-3-3", "4-1-4-1"].includes(formation);
const isFourTen = (formation) => ["4-2-3-1", "4-4-1-1"].includes(formation);
const isTwoStriker = (formation) => ["4-4-2", "4-1-2-1-2", "3-5-2", "3-4-1-2"].includes(formation);

function evidenceText(formations, focus) {
  const key = `${formations.home}__vs__${formations.away}`;
  const profile = matchupData.profiles[key];
  if (!profile) return `2022 월드컵에서 이 정확한 조합의 표본이 적어 유사 포메이션 계열 경향을 적용합니다.`;
  const metric = {
    control: `패스 성공률 ${profile.completion}%와 경기당 패스 ${profile.passes}회`,
    attack: `경기당 슈팅 ${profile.shots}회와 xG ${profile.xg}`,
    width: `경기당 크로스 ${profile.crosses}회와 전환 패스 ${profile.switches}회`,
    pressure: `경기당 압박 ${profile.pressures}회와 카운터프레스 비중 ${profile.counterpressShare}%`,
  }[focus];
  return `StatsBomb 2022 월드컵 동일 조합 ${profile.matches}경기에서 ${metric}가 관찰됐습니다.`;
}

const pressChoiceSet = [
  choice("press-man", "투톱이 센터백을 끝까지 따라간다", "각 공격수가 담당 센터백을 정하고 골키퍼 백패스까지 압박한다.", ["첫 전진 패스 직접 차단", "높은 위치에서 탈취 가능"], ["한 명이 벗겨지면 중원이 노출", "공격수 체력 소모"], { control: 9, threat: 8, energy: -12, security: -8 }, "투톱의 동시 압박이 센터백의 부정확한 패스를 끌어냈습니다.", "한 센터백이 압박을 벗기며 우리 중원 앞에 넓은 공간이 열렸습니다."),
  choice("press-curve", "바깥에서 안쪽으로 휘어 압박한다", "센터백의 측면 패스는 열고 중앙 수비형 미드필더 방향을 차단한다.", ["상대 전개 방향을 예측 가능하게 만듦", "중앙 침투 패스 차단"], ["상대 풀백에게 전진 공간 허용", "두 공격수의 압박 타이밍 필요"], { control: 10, security: 5, threat: -3, energy: -7 }, "곡선 압박이 상대를 터치라인 쪽으로 몰아 공을 되찾았습니다.", "압박 각도가 어긋나 상대 풀백이 넓은 공간으로 전진했습니다."),
  choice("one-screen", "한 명만 압박하고 한 명은 피벗을 막는다", "첫 공격수는 센터백, 두 번째 공격수는 수비형 미드필더를 담당한다.", ["압박 뒤 중앙 연결점 제거", "중원 숫자 보호"], ["센터백 한 명에게 시간 허용", "높은 위치 탈취 빈도 감소"], { security: 10, control: 5, threat: -6, morale: 2 }, "피벗 패스가 막히자 상대 센터백이 의미 없는 긴 패스를 선택했습니다.", "압박받지 않은 센터백이 직접 공을 운반해 첫 선을 넘었습니다."),
  choice("high-line-press", "수비 라인까지 함께 올린다", "투톱 압박과 동시에 수비 라인을 전진시켜 간격을 압축한다.", ["압박 대형 전체가 촘촘해짐", "세컨드볼 회수 증가"], ["수비 뒷공간 크게 노출", "빠른 공격수에게 취약"], { control: 12, threat: 7, security: -13, energy: -9 }, "라인 전체가 함께 올라가 상대의 긴 패스 세컨드볼을 회수했습니다.", "압박 뒤 긴 패스 한 번에 높은 수비 라인 뒷공간을 허용했습니다."),
  choice("mid-block", "투톱 압박을 멈추고 중간 블록을 만든다", "하프라인 부근에서 패스 방향을 좁히고 체력을 아낀다.", ["라인 사이 공간과 체력 보호", "상대의 위험한 중앙 전진 억제"], ["상대 센터백에게 편한 점유 허용", "공격 시작 위치가 낮아짐"], { security: 13, energy: 8, control: -9, threat: -8 }, "중간 블록이 중앙 공간을 지키며 상대를 위험하지 않은 점유로 유도했습니다.", "압박이 사라지자 상대가 우리 진영까지 편하게 라인을 올렸습니다."),
];

const restDefenseChoiceSet = [
  choice("hold-fullback", "한쪽 풀백을 후방에 남긴다", "공 반대편 풀백은 센터백 옆에서 역습의 첫 주자를 관리한다.", ["최소 세 명의 후방 수비 확보", "측면 역습 경로 차단"], ["반대편 공격 폭 감소", "박스 주변 숫자 한 명 감소"], { security: 14, control: 4, threat: -9, energy: 3 }, "남아 있던 풀백이 상대의 첫 역습 패스를 미리 끊었습니다.", "공격 폭이 줄어 상대 수비가 한쪽으로 쉽게 압축했습니다."),
  choice("anchor-six", "수비형 미드필더를 공격 뒤에 고정한다", "박스 침투를 금지하고 중앙 세컨드볼과 첫 역습 패스를 관리한다.", ["중앙 역습 차단", "걷힌 공 재회수 가능"], ["박스 앞 공격 연결점 감소", "상대가 측면으로 우회 가능"], { security: 12, control: 8, threat: -7, morale: -2 }, "고정된 수비형 미드필더가 중앙으로 나온 클리어링을 회수했습니다.", "중앙 지원이 줄어 공격수들이 박스 앞에서 고립됐습니다."),
  choice("five-second-press", "공을 잃으면 5초간 전원 재압박한다", "가장 가까운 선수들이 패스보다 볼 소유자를 먼저 둘러싼다.", ["상대 역습의 첫 패스 지연", "높은 위치에서 공격 재개"], ["재압박이 풀리면 대형 붕괴", "체력 소모 큼"], { control: 11, threat: 8, energy: -14, security: -9 }, "즉시 재압박이 상대의 첫 패스를 막고 공격권을 되찾았습니다.", "상대가 원터치로 재압박을 벗겨내며 수비 앞 넓은 공간을 얻었습니다."),
  choice("drop-on-loss", "공을 잃는 즉시 전원이 복귀한다", "재탈취보다 중앙과 측면 통로를 먼저 막는다.", ["역습 속도와 뒷공간 위험 감소", "역할이 단순하고 명확"], ["공격을 이어갈 세컨드볼 포기", "상대에게 재정비 시간 허용"], { security: 16, energy: 5, control: -10, threat: -8 }, "빠른 복귀가 상대 공격수를 고립시켜 역습을 멈췄습니다.", "너무 빨리 물러서며 상대가 공을 소유하고 다시 공격을 준비했습니다."),
  choice("keep-overload", "위험을 감수하고 공격 숫자를 유지한다", "후방 숫자를 늘리지 않고 상대 박스 주변의 압박을 계속한다.", ["득점 위협과 박스 숫자 유지", "상대를 계속 자기 진영에 고정"], ["공 한 번에 수적 열세 역습", "체력과 안정성 동시 저하"], { threat: 15, morale: 6, security: -18, energy: -8 }, "많은 공격 숫자가 연속 슈팅과 결정적인 기회를 만들었습니다.", "공격이 끊긴 순간 적은 수비 숫자로 빠른 역습을 허용했습니다."),
];

const dataScenarios = [
  {
    id: "wc433-central-control", tone: "positive", phase: [12, 58], appearanceChance: 0.72, scene: "level-stalemate",
    title: "중원 세 명이 상대 더블 피벗 옆을 풀어내고 있다",
    brief: "4-3-3의 두 인사이드 미드필더가 상대 수비형 미드필더 바깥에서 전진 패스를 받고 있습니다. 우위를 더 밀어붙일지 안정적으로 유지할지 결정해야 합니다.",
    animation: "우리 중원 세 명이 상대 더블 피벗 양옆에서 자유 선수를 만듭니다.",
    eligible: ({ home, away }) => isFourThree(home) && isFourTen(away),
    trigger: (state) => state.parameters.control >= 45,
    evidence: (formations) => evidenceText(formations, "control"),
    choices: scenarioChoices("level-stalemate"),
  },
  {
    id: "wc433-number10-pocket", tone: "danger", phase: [18, 72], appearanceChance: 0.68, scene: "under-siege",
    title: "상대 10번이 우리 원볼란치 뒤에서 돌아선다",
    brief: "양쪽 인사이드 미드필더가 전진한 순간, 4-2-3-1의 공격형 미드필더가 수비형 미드필더 뒤 공간에서 반복적으로 공을 받습니다.",
    animation: "상대 10번이 우리 미드필드와 센터백 사이 포켓으로 이동합니다.",
    eligible: ({ home, away }) => isFourThree(home) && isFourTen(away),
    trigger: (state) => state.parameters.security < 76,
    evidence: (formations) => evidenceText(formations, "attack"),
    choices: scenarioChoices("under-siege"),
  },
  {
    id: "wc433-wide-pin", tone: "positive", phase: [10, 68], appearanceChance: 0.64, scene: "dominant-spell",
    title: "양쪽 윙어가 상대 풀백을 낮게 묶고 있다",
    brief: "4-3-3의 폭 때문에 상대 측면 수비가 전진하지 못합니다. 크로스 숫자를 늘릴지 안쪽 하프스페이스를 사용할지 선택할 수 있습니다.",
    animation: "우리 윙어 두 명이 터치라인에 넓게 서서 상대 백4를 벌립니다.",
    eligible: ({ home, away }) => isFourThree(home) && isBackFour(away),
    trigger: (state) => state.parameters.threat >= 45,
    evidence: (formations) => evidenceText(formations, "width"),
    choices: scenarioChoices("dominant-spell"),
  },
  {
    id: "wc4231-double-pivot-build", tone: "positive", phase: [8, 55], appearanceChance: 0.7, scene: "early-pressure",
    title: "더블 피벗이 상대 첫 압박 뒤에 패스 각도를 만든다",
    brief: "두 수비형 미드필더가 높이를 다르게 잡아 4-3-3의 전방 압박 뒤에서 자유 선수를 만들고 있습니다.",
    animation: "두 명의 수비형 미드필더가 상대 압박선 뒤에서 대각선 패스 각도를 만듭니다.",
    eligible: ({ home, away }) => isFourTen(home) && isFourThree(away),
    trigger: (state) => state.parameters.control >= 42,
    evidence: (formations) => evidenceText(formations, "control"),
    choices: scenarioChoices("early-pressure"),
  },
  {
    id: "wc4231-ten-isolated", tone: "warning", phase: [20, 74], appearanceChance: 0.72, scene: "finishing-doubt",
    title: "우리 10번이 상대 미드필더 세 명 사이에 고립됐다",
    brief: "공격형 미드필더에게 공이 도달하기 전에 상대 4-3-3 중원이 앞뒤 패스 경로를 함께 닫습니다.",
    animation: "우리 10번이 상대 미드필더 삼각형 중앙에서 패스 지원을 받지 못합니다.",
    eligible: ({ home, away }) => isFourTen(home) && isFourThree(away),
    trigger: (state) => state.parameters.threat < 70,
    evidence: (formations) => evidenceText(formations, "attack"),
    choices: scenarioChoices("finishing-doubt"),
  },
  {
    id: "wc442-front-two-press", tone: "positive", phase: [8, 52], appearanceChance: 0.66, scene: "early-pressure",
    title: "투톱이 상대 센터백 두 명의 전진을 막고 있다",
    brief: "두 공격수가 안쪽 패스 방향을 나눠 맡아 상대 백4의 빌드업을 측면으로 몰아냅니다. 압박 강도와 뒤 라인 높이를 정해야 합니다.",
    animation: "우리 투톱이 각 센터백을 향해 동시에 압박하며 중앙 패스를 지웁니다.",
    eligible: ({ home, away }) => isTwoStriker(home) && isBackFour(away),
    trigger: (state) => state.parameters.energy > 35,
    evidence: (formations) => evidenceText(formations, "pressure"),
    choices: pressChoiceSet,
  },
  {
    id: "wc442-central-outnumbered", tone: "danger", phase: [16, 70], appearanceChance: 0.76, scene: "fatigue-gap",
    title: "중앙 두 명이 상대 세 명을 따라가지 못한다",
    brief: "4-4-2의 중앙 미드필더 두 명이 상대의 세 번째 미드필더를 놓치면서 수비 라인 앞에서 자유 선수가 생깁니다.",
    animation: "상대 중원 세 명이 우리 중앙 두 명의 양옆과 뒤를 점유합니다.",
    eligible: ({ home, away }) => isTwoStriker(home) && (isFourThree(away) || isFourTen(away)),
    trigger: (state) => state.parameters.security < 78,
    evidence: (formations) => evidenceText(formations, "control"),
    choices: scenarioChoices("under-siege"),
  },
  {
    id: "wc-back3-wingback-overload", tone: "positive", phase: [10, 70], appearanceChance: 0.7, scene: "dominant-spell",
    title: "윙백이 상대 풀백 바깥에서 자유롭게 전진한다",
    brief: "백3의 빌드업이 상대 윙어를 안쪽에 묶으면서 윙백이 터치라인에서 전진할 공간을 얻었습니다.",
    animation: "우리 윙백이 상대 풀백 바깥으로 올라가 측면 2대1을 만듭니다.",
    eligible: ({ home, away }) => isBackThree(home) && isBackFour(away),
    trigger: (state) => state.parameters.energy > 30,
    evidence: (formations) => evidenceText(formations, "width"),
    choices: scenarioChoices("dominant-spell"),
  },
  {
    id: "wc-back4-vs-wingbacks", tone: "danger", phase: [12, 72], appearanceChance: 0.74, scene: "flank-overload",
    title: "상대 윙백이 우리 윙어 뒤에서 계속 남는다",
    brief: "상대 백3의 윙백이 높게 전진해 우리 풀백과 윙어 사이에서 자유롭게 공을 받습니다. 측면 지원 구조를 바꿔야 합니다.",
    animation: "상대 윙백이 높게 올라와 우리 풀백을 두 명 사이에 가둡니다.",
    eligible: ({ home, away }) => isBackFour(home) && isBackThree(away),
    trigger: (state) => state.parameters.security < 80,
    evidence: (formations) => evidenceText(formations, "width"),
    choices: scenarioChoices("flank-overload"),
  },
  {
    id: "wc-rest-defense-transition", tone: "warning", phase: [28, 82], appearanceChance: 0.68, scene: "late-set-piece",
    title: "공격 숫자를 늘릴수록 첫 역습을 막을 선수가 부족하다",
    brief: "상대 진영 점유는 늘었지만 공을 잃을 때 공 뒤에 남은 숫자가 적습니다. 계속 압박할지 후방 균형을 회복할지 선택해야 합니다.",
    animation: "우리 선수들이 전진한 뒤 상대 공격수 두 명이 넓은 역습 공간에 남습니다.",
    eligible: ({ home, away }) => home !== away || isFourThree(home),
    trigger: (state) => state.parameters.threat > 55 || state.parameters.security < 55,
    evidence: (formations) => evidenceText(formations, "attack"),
    choices: restDefenseChoiceSet,
  },
];

MATCH_MOMENTS.push(...dataScenarios);

export function applyEffects(parameters, effects) {
  return Object.fromEntries(Object.entries(parameters).map(([key, value]) => [key, clamp(value + (effects[key] ?? 0), 10, 90)]));
}

export function getMomentum(parameters) {
  return Math.round(parameters.threat * 0.28 + parameters.control * 0.25 + parameters.security * 0.18 + parameters.energy * 0.12 + parameters.morale * 0.17);
}

export function getRegulationMinute(state, elapsedMinute = state.minute) {
  if (elapsedMinute <= 45) return elapsedMinute;
  if (elapsedMinute <= 45 + state.stoppage.firstHalf) return 45;
  return Math.min(90, elapsedMinute - state.stoppage.firstHalf);
}

export function isStoppageTime(state, elapsedMinute = state.minute) {
  return (elapsedMinute > 45 && elapsedMinute <= 45 + state.stoppage.firstHalf)
    || elapsedMinute > 90 + state.stoppage.firstHalf;
}

export function formatMatchMinute(state, elapsedMinute = state.minute) {
  if (elapsedMinute > 45 && elapsedMinute <= 45 + state.stoppage.firstHalf) {
    return `45+${elapsedMinute - 45}`;
  }
  if (elapsedMinute > 90 + state.stoppage.firstHalf) {
    return `90+${elapsedMinute - 90 - state.stoppage.firstHalf}`;
  }
  return String(getRegulationMinute(state, elapsedMinute));
}

export function getMatchStatus(state) {
  const momentum = getMomentum(state.parameters);
  const minute = getRegulationMinute(state);
  if (state.score.us > state.score.them && minute >= 65) return "리드를 지키는 운영 구간";
  if (state.score.us < state.score.them && minute >= 65) return "추격을 위해 위험을 감수해야 하는 구간";
  if (momentum >= 65) return "우리 흐름이 이어지는 구간";
  if (momentum <= 46) return "상대 압박에 밀리는 구간";
  return "균형 속에서 다음 지시가 중요한 구간";
}

function goalRates(state) {
  const { threat, control, security, energy, morale } = state.parameters;
  const minute = getRegulationMinute(state);
  const fatigue = minute > 60 ? (minute - 60) * 0.00008 : 0;
  const ourRate = clamp(0.003 + threat * 0.00012 + control * 0.00003 + morale * 0.00004 - fatigue, 0.002, 0.035);
  const theirRate = clamp(0.004 + (100 - security) * 0.00013 + (58 - control) * 0.00004 + (55 - energy) * 0.00003 - morale * 0.000008, 0.002, 0.035);
  return { ourRate, theirRate };
}

export function findNextMoment(state) {
  if (state.activeMomentId || state.finished) return null;
  return MATCH_MOMENTS
    .filter((moment) => state.scenarioDeck.includes(moment.id))
    .filter((moment) => {
      const scheduledMinute = state.momentSchedule?.[moment.id] ?? moment.minute;
      const currentMinute = getRegulationMinute(state);
      const stoppageMultiplier = isStoppageTime(state) ? 1.3 : 1;
      return currentMinute >= scheduledMinute
        && currentMinute <= scheduledMinute + (moment.window ?? 8)
        && !state.handledMoments.includes(moment.id)
        && moment.trigger(state)
        && (!moment.eligible || moment.eligible(state.formations))
        && (
          moment.id === "closing-minutes"
          || eventHash(`${state.seed}-${moment.id}-appearance`) < Math.min(1, (moment.appearanceChance ?? 0.72) * stoppageMultiplier)
        );
    })
    .sort((first, second) => state.momentSchedule[first.id] - state.momentSchedule[second.id])[0] ?? null;
}

export function advanceMatch(state) {
  if (state.finished || state.activeMomentId) return state;
  const finalElapsedMinute = 90 + state.stoppage.firstHalf + state.stoppage.secondHalf;
  const minute = Math.min(finalElapsedMinute, state.minute + 1);
  const previousRegulationMinute = getRegulationMinute(state);
  const regulationMinute = getRegulationMinute(state, minute);
  const parameters = {
    ...state.parameters,
    energy: clamp(state.parameters.energy - (regulationMinute > 55 ? 1 : regulationMinute % 7 === 0 ? 1 : 0), 10, 90),
    morale: clamp(state.parameters.morale + (state.score.us > state.score.them ? 0.12 : state.score.us < state.score.them ? -0.1 : 0), 10, 90),
  };
  const next = { ...state, minute, parameters, log: [...state.log] };
  if (previousRegulationMinute < 46 && regulationMinute >= 46 && next.formations.away !== "4-2-4") {
    next.formations = { ...next.formations, away: "4-2-4" };
    next.log.push({ minute, type: "shape", text: "프랑스가 4-2-4로 바꾸며 전방 숫자를 늘렸습니다." });
  }
  if (previousRegulationMinute < 72 && regulationMinute >= 72 && next.score.them > next.score.us) {
    next.formations = { ...next.formations, away: "5-4-1" };
    next.log.push({ minute, type: "shape", text: "프랑스가 리드를 지키기 위해 5-4-1로 내려섰습니다." });
  }
  const { ourRate, theirRate } = goalRates(next);
  const ourRoll = eventHash(`${state.seed}-ARG-${minute}-${next.score.us}-${next.score.them}-${Math.round(parameters.threat)}`);
  const theirRoll = eventHash(`${state.seed}-FRA-${minute}-${next.score.us}-${next.score.them}-${Math.round(parameters.security)}`);

  if (ourRoll < ourRate) {
    next.score = { ...next.score, us: next.score.us + 1 };
    next.parameters = applyEffects(next.parameters, { morale: 10, control: 3, security: -2 });
    next.log.push({ minute, type: "goal", text: "득점! 앞선 선택으로 만든 흐름이 박스 안 결정적 장면으로 연결됐습니다." });
  } else if (theirRoll < theirRate) {
    next.score = { ...next.score, them: next.score.them + 1 };
    next.parameters = applyEffects(next.parameters, { morale: -9, threat: 4, security: -3 });
    next.log.push({ minute, type: "concede", text: "실점. 수비 간격이 벌어진 순간 상대가 기회를 놓치지 않았습니다." });
  } else if (minute % 6 === 0) {
    const status = getMatchStatus(next);
    next.log.push({ minute, type: "flow", text: status });
  }

  const moment = findNextMoment(next);
  if (moment) {
    next.activeMomentId = moment.id;
    next.log.push({ minute, type: moment.tone, text: `감독 판단 필요: ${moment.title}` });
  }
  if (minute >= finalElapsedMinute && !next.activeMomentId) {
    next.finished = true;
    next.log.push({ minute, type: "final", text: `경기 종료. 최종 스코어 ARG ${next.score.us} - ${next.score.them} FRA` });
  }
  return next;
}

export function chooseResponse(state, choiceId) {
  const moment = MATCH_MOMENTS.find((item) => item.id === state.activeMomentId);
  const selected = moment?.choices.find((item) => item.id === choiceId);
  if (!moment || !selected) return state;
  const parameters = applyEffects(state.parameters, selected.effects);
  const execution = clamp((parameters.energy + parameters.morale + parameters.control) / 300, 0.2, 0.82);
  const success = eventHash(`${state.seed}-${moment.id}-${selected.id}-${state.minute}-${state.score.us}:${state.score.them}`) < execution;
  return {
    ...state,
    parameters,
    formations: selected.formation ? { ...state.formations, ...selected.formation } : state.formations,
    activeMomentId: null,
    handledMoments: [...state.handledMoments, moment.id],
    log: [
      ...state.log,
      { minute: state.minute, type: success ? "decision-good" : "decision-bad", text: success ? selected.success : selected.failure },
    ],
  };
}

export function resetMatch() {
  const seed = Math.floor(Math.random() * 0xffffffff);
  return {
    ...structuredClone(INITIAL_STATE),
    seed,
    stoppage: createStoppage(seed),
    momentSchedule: createMomentSchedule(seed),
    scenarioDeck: createScenarioDeck(seed),
  };
}

export function createStoppage(seed) {
  return {
    firstHalf: 1 + Math.floor(eventHash(`${seed}-first-half-stoppage`) * 5),
    secondHalf: 3 + Math.floor(eventHash(`${seed}-second-half-stoppage`) * 4),
  };
}

export function createMomentSchedule(seed) {
  const sharedMinutes = new Map();
  return Object.fromEntries(MATCH_MOMENTS.map((moment) => {
    const defaultPhase = moment.minute <= 30
      ? [7, 38]
      : moment.minute <= 60
        ? [25, 68]
        : [55, 87];
    const [start, end] = moment.phase ?? defaultPhase;
    const group = moment.scheduleGroup ?? (moment.minute === 66 ? "score-branch" : moment.id);
    if (!sharedMinutes.has(group)) {
      sharedMinutes.set(group, start + Math.floor(eventHash(`${seed}-${group}-schedule`) * (end - start + 1)));
    }
    return [moment.id, sharedMinutes.get(group)];
  }));
}

export function createScenarioDeck(seed) {
  const dataIds = new Set(dataScenarios.map((scenario) => scenario.id));
  const generic = MATCH_MOMENTS
    .filter((moment) => !dataIds.has(moment.id) && moment.id !== "closing-minutes")
    .sort((first, second) => eventHash(`${seed}-${first.id}-deck`) - eventHash(`${seed}-${second.id}-deck`))
    .slice(0, 6)
    .map((moment) => moment.id);
  return [...dataIds, ...generic, "closing-minutes"];
}
