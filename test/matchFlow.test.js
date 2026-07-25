import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceMatch,
  applyEffects,
  chooseResponse,
  createMomentSchedule,
  createScenarioDeck,
  createStoppage,
  findNextMoment,
  formatMatchMinute,
  getMomentum,
  getRegulationMinute,
  INITIAL_STATE,
  MATCH_MOMENTS,
  isStoppageTime,
  resetMatch,
} from "../src/simulation/matchFlow.js";

const exactSchedule = Object.fromEntries(MATCH_MOMENTS.map((moment) => [moment.id, moment.minute]));

test("모든 감독 판단 장면은 다섯 개 트레이드오프 선택지를 가진다", () => {
  assert.ok(MATCH_MOMENTS.filter((moment) => moment.id.startsWith("wc")).length >= 10);
  for (const moment of MATCH_MOMENTS) {
    assert.equal(moment.choices.length, 5);
    assert.equal(new Set(moment.choices.map((choice) => choice.id)).size, 5);
    for (const choice of moment.choices) {
      assert.ok(choice.expected.length >= 1);
      assert.ok(choice.concerns.length >= 1);
      assert.ok(Object.values(choice.effects).some((value) => value > 0));
      assert.ok(Object.values(choice.effects).some((value) => value < 0));
    }
  }
});

test("경기는 시간이 흐르다가 조건에 맞는 감독 판단 팝업에서 멈춘다", () => {
  let state = {
    ...resetMatch(),
    scenarioDeck: ["closing-minutes"],
    momentSchedule: { "closing-minutes": 12 },
  };
  for (let index = 0; index < 20 && !state.activeMomentId; index += 1) {
    state = advanceMatch(state);
  }
  assert.equal(state.minute, 12);
  assert.equal(state.activeMomentId, "closing-minutes");
  assert.equal(advanceMatch(state), state);
});

test("감독 선택은 파라미터와 로그에 반영되고 다음 시간 진행을 허용한다", () => {
  let state = { ...resetMatch(), minute: 12, activeMomentId: "early-pressure" };
  state = chooseResponse(state, "go-wide");
  assert.equal(state.activeMomentId, null);
  assert.ok(state.handledMoments.includes("early-pressure"));
  assert.ok(state.parameters.security > INITIAL_STATE.parameters.security);
  assert.ok(state.log.at(-1).text.length > 0);
  const next = advanceMatch(state);
  assert.equal(next.minute, 13);
});

test("파라미터는 허용 범위 안에서만 변하고 경기 흐름 점수에 반영된다", () => {
  const low = applyEffects(INITIAL_STATE.parameters, { threat: -200, control: -200, security: -200, energy: -200, morale: -200 });
  const high = applyEffects(INITIAL_STATE.parameters, { threat: 200, control: 200, security: 200, energy: 200, morale: 200 });
  assert.deepEqual(Object.values(low), [10, 10, 10, 10, 10]);
  assert.deepEqual(Object.values(high), [90, 90, 90, 90, 90]);
  assert.ok(getMomentum(high) > getMomentum(low));
});

test("조건형 팝업은 이미 처리한 장면을 다시 띄우지 않는다", () => {
  const state = {
    ...resetMatch(),
    minute: 86,
    stoppage: { firstHalf: 2, secondHalf: 4 },
    momentSchedule: { "closing-minutes": 84 },
    scenarioDeck: ["closing-minutes"],
    parameters: { threat: 70, control: 70, security: 55, energy: 65, morale: 70 },
    handledMoments: [],
  };
  assert.equal(findNextMoment(state).id, "closing-minutes");
  assert.equal(findNextMoment({ ...state, handledMoments: ["closing-minutes"] }), null);
});

test("대형 변경 지시는 홈 포메이션 이미지 상태를 즉시 바꾼다", () => {
  const state = {
    ...resetMatch(),
    minute: 72,
    activeMomentId: "late-chase",
  };
  const changed = chooseResponse(state, "two-strikers");
  assert.equal(changed.formations.home, "4-4-2");
  assert.equal(changed.formations.away, "4-2-3-1");
  assert.equal(changed.minute, 72);
});

test("원정팀의 후반 공세는 46분에 포메이션 상태를 변경한다", () => {
  let state = {
    ...resetMatch(),
    minute: 45,
    stoppage: { firstHalf: 2, secondHalf: 4 },
    handledMoments: ["early-pressure", "dominant-spell"],
    scenarioDeck: [],
  };
  state = advanceMatch(state);
  assert.equal(state.formations.away, "4-2-3-1");
  state = advanceMatch(state);
  state = advanceMatch(state);
  assert.equal(getRegulationMinute(state), 46);
  assert.equal(state.formations.away, "4-2-4");
  assert.ok(state.log.some((event) => event.type === "shape"));
});

test("66분 팝업은 스코어에 따라 리드, 열세, 동점 상황으로 분기된다", () => {
  const lead = MATCH_MOMENTS.find((moment) => moment.id === "protect-lead-morale");
  const trail = MATCH_MOMENTS.find((moment) => moment.id === "trailing-morale");
  const level = MATCH_MOMENTS.find((moment) => moment.id === "level-stalemate");
  const base = resetMatch();
  assert.equal(lead.trigger({ ...base, score: { us: 2, them: 1 } }), true);
  assert.equal(trail.trigger({ ...base, score: { us: 0, them: 1 } }), true);
  assert.equal(level.trigger({ ...base, score: { us: 1, them: 1 } }), true);
});

test("시간이 지난 상황은 뒤늦게 팝업으로 나타나지 않는다", () => {
  const state = {
    ...resetMatch(),
    minute: 50,
    momentSchedule: exactSchedule,
    scenarioDeck: ["dominant-spell", "finishing-doubt"],
    parameters: { threat: 70, control: 70, security: 70, energy: 70, morale: 70 },
    handledMoments: ["early-pressure", "flank-overload", "under-siege"],
  };
  const moment = findNextMoment(state);
  assert.notEqual(moment?.id, "dominant-spell");
  assert.notEqual(moment?.id, "finishing-doubt");
});

test("경기마다 상황 시간은 장면별 허용 구간 안에서 다르게 배정된다", () => {
  const first = createMomentSchedule(101);
  const second = createMomentSchedule(202);
  for (const moment of MATCH_MOMENTS) {
    const phase = moment.phase ?? (moment.minute <= 30 ? [7, 38] : moment.minute <= 60 ? [25, 68] : [55, 87]);
    assert.ok(first[moment.id] >= phase[0]);
    assert.ok(first[moment.id] <= phase[1]);
  }
  assert.notDeepEqual(first, second);
  assert.equal(first["protect-lead-morale"], first["trailing-morale"]);
  assert.equal(first["trailing-morale"], first["level-stalemate"]);
});

test("포메이션 조합이 데이터 시나리오의 적합성을 결정한다", () => {
  const centralEdge = MATCH_MOMENTS.find((moment) => moment.id === "wc433-central-control");
  assert.equal(centralEdge.eligible({ home: "4-3-3", away: "4-2-3-1" }), true);
  assert.equal(centralEdge.eligible({ home: "4-2-3-1", away: "4-3-3" }), false);
  assert.match(centralEdge.evidence({ home: "4-3-3", away: "4-2-3-1" }), /동일 조합 12경기/);
});

test("시나리오 덱은 데이터 장면과 무작위 일반 장면을 함께 가진다", () => {
  const first = createScenarioDeck(100);
  const second = createScenarioDeck(200);
  assert.ok(first.filter((id) => id.startsWith("wc")).length >= 10);
  assert.ok(first.includes("closing-minutes"));
  assert.notDeepEqual(first, second);
});

test("전후반 추가시간은 지정 범위 안에서 랜덤 배정된다", () => {
  const samples = Array.from({ length: 50 }, (_, seed) => createStoppage(seed + 1));
  assert.ok(samples.every((item) => item.firstHalf >= 1 && item.firstHalf <= 5));
  assert.ok(samples.every((item) => item.secondHalf >= 3 && item.secondHalf <= 6));
  assert.ok(new Set(samples.map((item) => item.firstHalf)).size > 1);
  assert.ok(new Set(samples.map((item) => item.secondHalf)).size > 1);
});

test("추가시간 시계는 45+N과 90+N으로 표시된다", () => {
  const state = { ...resetMatch(), stoppage: { firstHalf: 2, secondHalf: 4 } };
  assert.equal(formatMatchMinute(state, 46), "45+1");
  assert.equal(formatMatchMinute(state, 47), "45+2");
  assert.equal(formatMatchMinute(state, 48), "46");
  assert.equal(formatMatchMinute(state, 93), "90+1");
  assert.equal(getRegulationMinute(state, 93), 90);
  assert.equal(isStoppageTime(state, 93), true);
});

test("추가시간에는 일반 상황 등장 판정이 1.3배 높아진다", () => {
  let boostedOnly = false;
  for (let seed = 1; seed < 5000 && !boostedOnly; seed += 1) {
    const base = {
      ...resetMatch(), seed, minute: 45, stoppage: { firstHalf: 3, secondHalf: 4 },
      score: { us: 0, them: 0 }, scenarioDeck: ["finishing-doubt"],
      momentSchedule: { "finishing-doubt": 45 }, handledMoments: [], activeMomentId: null,
    };
    const regular = findNextMoment(base);
    const stoppage = findNextMoment({ ...base, minute: 46 });
    boostedOnly = !regular && stoppage?.id === "finishing-doubt";
  }
  assert.equal(boostedOnly, true);
});

test("경기는 후반 추가시간이 모두 지난 뒤 종료된다", () => {
  const state = {
    ...resetMatch(), minute: 95, stoppage: { firstHalf: 2, secondHalf: 4 },
    scenarioDeck: [], activeMomentId: null,
  };
  const finished = advanceMatch(state);
  assert.equal(finished.minute, 96);
  assert.equal(finished.finished, true);
  assert.match(finished.log.at(-1).text, /경기 종료/);
});
