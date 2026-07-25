import { useEffect, useMemo, useRef, useState } from "react";
import {
  advanceMatch,
  chooseResponse,
  formatMatchMinute,
  getMatchStatus,
  getMomentum,
  getRegulationMinute,
  isStoppageTime,
  MATCH_MOMENTS,
  PARAMETER_LABELS,
  resetMatch,
} from "./simulation/matchFlow.js";

const effectText = (value) => `${value > 0 ? "+" : ""}${value}`;
const HOME_BENCH = ["Dybala", "L. Martínez", "Paredes", "Acuña", "Montiel"];
const AWAY_BENCH = ["Coman", "Thuram", "Camavinga", "Fofana", "Konaté"];
const TACTICAL_SCENES = {
  "early-pressure": {
    home: [[38, 45, "CB"], [62, 45, "CB"], [50, 55, "GK"], [50, 31, "DM"]],
    away: [[40, 25, "ST"], [60, 25, "ST"], [28, 18, "LW"], [72, 18, "RW"]],
    arrows: [[40, 28, 38, 41, "away"], [60, 28, 62, 41, "away"]],
  },
  "flank-overload": {
    home: [[73, 42, "RB"], [55, 45, "CB"], [68, 30, "RW"], [48, 29, "DM"]],
    away: [[82, 24, "LW"], [70, 18, "LB"], [52, 20, "CM"], [36, 17, "ST"]],
    arrows: [[82, 27, 75, 38, "away"], [70, 21, 74, 38, "away"]],
  },
  "dominant-spell": {
    home: [[25, 24, "LW"], [50, 17, "ST"], [75, 24, "RW"], [40, 32, "CM"], [60, 32, "CM"]],
    away: [[30, 13, "DF"], [45, 11, "DF"], [60, 11, "DF"], [75, 13, "DF"]],
    arrows: [[40, 30, 48, 19, "home"], [75, 27, 68, 16, "home"]],
  },
  "finishing-doubt": {
    home: [[38, 20, "LW"], [51, 15, "ST"], [64, 21, "RW"], [50, 31, "AM"]],
    away: [[38, 11, "DF"], [50, 10, "DF"], [62, 11, "DF"], [50, 5, "GK"]],
    arrows: [[50, 29, 51, 17, "home"]],
  },
  "under-siege": {
    home: [[30, 43, "DF"], [45, 45, "DF"], [60, 45, "DF"], [73, 42, "DF"], [45, 29, "MF"]],
    away: [[30, 22, "LW"], [48, 25, "AM"], [65, 21, "RW"], [52, 14, "ST"]],
    arrows: [[30, 24, 34, 39, "away"], [48, 27, 47, 40, "away"], [65, 23, 62, 39, "away"]],
  },
  "fatigue-gap": {
    home: [[30, 47, "DF"], [50, 48, "DF"], [70, 47, "DF"], [38, 27, "MF"], [62, 26, "MF"]],
    away: [[50, 36, "AM"], [35, 17, "LW"], [65, 17, "RW"]],
    arrows: [[50, 33, 50, 43, "away"]],
  },
  "protect-lead-morale": {
    home: [[28, 40, "DF"], [43, 42, "DF"], [58, 42, "DF"], [73, 40, "DF"], [50, 29, "MF"]],
    away: [[30, 22, "LW"], [50, 18, "ST"], [70, 22, "RW"]],
    arrows: [[50, 27, 50, 38, "away"]],
  },
  "trailing-morale": {
    home: [[35, 40, "MF"], [50, 34, "AM"], [65, 40, "MF"], [50, 19, "ST"]],
    away: [[30, 14, "DF"], [45, 12, "DF"], [60, 12, "DF"], [75, 14, "DF"]],
    arrows: [[35, 38, 43, 25, "home"], [65, 38, 58, 25, "home"]],
  },
  "level-stalemate": {
    home: [[30, 39, "MF"], [50, 37, "MF"], [70, 39, "MF"]],
    away: [[30, 24, "MF"], [50, 26, "MF"], [70, 24, "MF"]],
    arrows: [[50, 34, 50, 29, "home"]],
  },
  "late-chase": {
    home: [[25, 24, "LW"], [43, 15, "ST"], [58, 15, "CB"], [75, 24, "RW"], [50, 35, "MF"]],
    away: [[25, 10, "DF"], [42, 10, "DF"], [59, 10, "DF"], [76, 10, "DF"]],
    arrows: [[58, 32, 58, 18, "home"], [25, 28, 42, 16, "home"]],
  },
  "late-set-piece": {
    home: [[28, 15, "CB"], [42, 13, "ST"], [56, 13, "CB"], [70, 16, "RW"], [83, 25, "K"]],
    away: [[30, 9, "DF"], [45, 8, "DF"], [60, 8, "DF"], [75, 9, "DF"], [24, 43, "ST"], [76, 43, "ST"]],
    arrows: [[83, 23, 55, 12, "home"], [24, 40, 18, 52, "away"], [76, 40, 82, 52, "away"]],
  },
  "closing-minutes": {
    home: [[30, 39, "DF"], [45, 42, "DF"], [60, 42, "DF"], [73, 39, "DF"], [50, 25, "MF"]],
    away: [[30, 20, "LW"], [50, 16, "ST"], [70, 20, "RW"]],
    arrows: [[30, 23, 34, 36, "away"], [50, 19, 50, 38, "away"]],
  },
};

function CircularClock({ state, paused }) {
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const progress = getRegulationMinute(state) / 90;
  const minuteLabel = formatMatchMinute(state);
  return (
    <div className={`match-clock-ring ${paused ? "paused" : "running"}`} aria-label={`경기 시간 ${minuteLabel}분`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="clock-track" cx="50" cy="50" r={radius} />
        <circle className="clock-progress" cx="50" cy="50" r={radius} style={{ strokeDasharray: circumference, strokeDashoffset: circumference * (1 - progress) }} />
      </svg>
      <span><strong>{minuteLabel}&apos;</strong><small>{isStoppageTime(state) ? "ADDED" : paused ? "PAUSED" : "LIVE"}</small></span>
    </div>
  );
}

function GoalCelebration({ goal, score }) {
  if (!goal) return null;
  return (
    <div className={`goal-celebration ${goal.side}`} role="status" aria-live="assertive">
      <div className="goal-rays" />
      <div className="goal-copy">
        <small>{goal.minute}&apos; · {goal.side === "home" ? "ARGENTINA" : "FRANCE"}</small>
        <strong>{goal.side === "home" ? "GOAL!" : "GOAL"}</strong>
        <p>{score.us} <i>:</i> {score.them}</p>
      </div>
    </div>
  );
}

function MatchEndCelebration({ state, onSkip }) {
  const outcome = state.score.us > state.score.them ? "victory" : state.score.us < state.score.them ? "defeat" : "draw";
  const title = outcome === "victory" ? "CHAMPIONS" : outcome === "defeat" ? "FULL TIME" : "DRAW";
  return (
    <div className={`match-end-celebration ${outcome}`} role="dialog" aria-modal="true" aria-label="경기 종료 세레모니">
      <div className="confetti-field">{Array.from({ length: 28 }, (_, index) => <i key={index} style={{ left: `${(index * 37) % 100}%`, animationDelay: `${(index % 9) * -.23}s`, background: index % 3 === 0 ? "#c9ff3d" : index % 3 === 1 ? "#ffffff" : "#79c8ed" }} />)}</div>
      <div className="end-ceremony-copy">
        <small>FULL TIME · ARGENTINA VS FRANCE</small>
        {outcome === "victory" && <div className="trophy-mark">▲</div>}
        <strong>{title}</strong>
        <p><b>{state.score.us}</b><span>:</span><b>{state.score.them}</b></p>
        <em>{outcome === "victory" ? "당신의 선택이 팀을 승리로 이끌었습니다." : outcome === "defeat" ? "모든 선택의 결과가 최종 스코어에 남았습니다." : "90분과 추가시간 끝에도 승부는 균형을 이뤘습니다."}</em>
      </div>
      <button className="skip-ceremony" onClick={onSkip}>세레모니 스킵</button>
    </div>
  );
}

function PostMatchPanel({ state, mode, onResults, onRetry }) {
  if (!mode) return null;
  const won = state.score.us > state.score.them;
  return (
    <div className="post-match-backdrop">
      <section className={`post-match-panel ${mode}`}>
        {mode === "menu" ? (
          <>
            <p className="eyebrow">MATCH COMPLETE</p>
            <h2>{won ? "승리했습니다" : state.score.us === state.score.them ? "무승부입니다" : "패배했습니다"}</h2>
            <div className="final-score"><span>ARG</span><strong>{state.score.us} : {state.score.them}</strong><span>FRA</span></div>
            <div className="post-actions"><button onClick={onResults}>결과보기</button><button onClick={onRetry}>다시하기</button></div>
          </>
        ) : (
          <>
            <div className="result-heading"><div><p className="eyebrow">FULL MATCH REPORT</p><h2>경기 로그</h2></div><div className="final-score"><span>ARG</span><strong>{state.score.us} : {state.score.them}</strong><span>FRA</span></div></div>
            <div className="full-match-log">
              {state.log.map((event, index) => (
                <div className={`result-log-row ${event.type}`} key={`${event.minute}-${index}-${event.text}`}>
                  <time>{formatMatchMinute(state, event.minute)}&apos;</time><span>{event.text}</span>
                </div>
              ))}
            </div>
            <div className="post-actions"><button onClick={onRetry}>다시하기</button></div>
          </>
        )}
      </section>
    </div>
  );
}

function FormationBoard({ team, formation, side, bench }) {
  const lines = formation.split("-").map(Number);
  return (
    <aside className={`formation-panel ${side}`}>
      <div className="formation-heading"><div><small>{side === "home" ? "HOME" : "AWAY"}</small><strong>{team}</strong></div><b>{formation}</b></div>
      <div className="mini-pitch">
        <span className="mini-half" />
        <div className="formation-lines">
          <div className="formation-row keeper"><i>1</i></div>
          {lines.map((count, lineIndex) => (
            <div className="formation-row" key={`${formation}-${lineIndex}`}>
              {Array.from({ length: count }, (_, playerIndex) => <i key={playerIndex}>{playerIndex + 2 + lines.slice(0, lineIndex).reduce((sum, item) => sum + item, 0)}</i>)}
            </div>
          ))}
        </div>
      </div>
      <div className="bench-strip"><small>후보</small>{bench.map((player) => <span key={player}>{player}</span>)}</div>
    </aside>
  );
}

function TacticalAnimation({ moment }) {
  const sceneId = moment.scene ?? moment.id;
  const scene = TACTICAL_SCENES[sceneId] ?? TACTICAL_SCENES["early-pressure"];
  return (
    <div className={`tactical-animation scene-${sceneId}`} aria-label="현재 전술 상황 애니메이션">
      <svg className="animation-pitch" viewBox="0 0 100 60" role="img">
        <defs>
          <marker id={`arrow-home-${moment.id}`} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" className="home-arrow-head" /></marker>
          <marker id={`arrow-away-${moment.id}`} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" className="away-arrow-head" /></marker>
        </defs>
        <rect x="2" y="2" width="96" height="56" className="animation-field" />
        <line x1="2" y1="30" x2="98" y2="30" className="field-line" />
        <circle cx="50" cy="30" r="8" className="field-line" />
        {scene.arrows.map(([x1, y1, x2, y2, side], index) => <line className={`tactical-arrow ${side}`} key={`arrow-${index}`} x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#arrow-${side}-${moment.id})`} />)}
        {scene.home.map(([x, y, label], index) => <g className="scene-player home" key={`home-${index}`}><circle cx={x} cy={y} r="3" /><text x={x} y={y + 1}>{label}</text></g>)}
        {scene.away.map(([x, y, label], index) => <g className="scene-player away" key={`away-${index}`}><circle cx={x} cy={y} r="3" /><text x={x} y={y + 1}>{label}</text></g>)}
        <circle cx="50" cy="48" r="1.6" className="scene-ball" />
      </svg>
      <p>{moment.animation ?? (moment.id === "dominant-spell" ? "상대 진영에서 수적 우위를 유지하고 있습니다." : moment.id === "under-siege" ? "상대 전진과 함께 우리 라인 간격이 벌어집니다." : moment.id === "late-chase" ? "박스 안 숫자를 늘리면 후방 공간이 열립니다." : moment.id === "closing-minutes" ? "남은 공간과 시간을 어떻게 쓸지 결정해야 합니다." : "상대 압박선이 중앙 패스 경로를 좁히고 있습니다.")}</p>
    </div>
  );
}

function ParameterMeter({ name, value, delta }) {
  return (
    <div className="parameter-meter">
      <span><b>{PARAMETER_LABELS[name]}</b><strong>{Math.round(value)}</strong></span>
      <i><em style={{ width: `${value}%` }} /></i>
      {delta ? <small className={delta > 0 ? "up" : "down"}>{effectText(delta)}</small> : null}
    </div>
  );
}

function DecisionPopup({ state, onChoose }) {
  const moment = MATCH_MOMENTS.find((item) => item.id === state.activeMomentId);
  const [selectedId, setSelectedId] = useState(moment?.choices[0]?.id ?? null);
  const selected = moment?.choices.find((choice) => choice.id === selectedId);
  const evidence = typeof moment?.evidence === "function" ? moment.evidence(state.formations) : moment?.evidence;

  useEffect(() => {
    setSelectedId(moment?.choices[0]?.id ?? null);
  }, [moment?.id]);

  if (!moment) return null;

  return (
    <div className="decision-inline-wrap">
      <section className={`decision-modal ${moment.tone}`} role="dialog" aria-modal="true" aria-labelledby="decision-title">
        <div className="modal-brief">
          <p className="eyebrow">TOUCHLINE INTERRUPT · {formatMatchMinute(state)}&apos;</p>
          <h2 id="decision-title">{moment.title}</h2>
          <p>{moment.brief}</p>
          {evidence && <p className="data-evidence"><b>WC22 DATA</b>{evidence}</p>}
          <div className="score-chip"><span>ARG</span><strong>{state.score.us} : {state.score.them}</strong><span>FRA</span></div>
          <TacticalAnimation moment={moment} />
          <div className="preview-meters">
            {Object.entries(state.parameters).map(([key, value]) => (
              <ParameterMeter key={key} name={key} value={value} delta={selected?.effects[key]} />
            ))}
          </div>
        </div>

        <div className="choice-list">
          {moment.choices.map((choice, index) => (
            <button className={choice.id === selectedId ? "choice-card selected" : "choice-card"} key={choice.id} onClick={() => setSelectedId(choice.id)}>
              <span className="choice-index">0{index + 1}</span>
              <span className="choice-copy"><strong>{choice.title}</strong><small>{choice.instruction}</small></span>
              <span className="trade good"><b>기대</b>{choice.expected.map((text) => <small key={text}>+ {text}</small>)}</span>
              <span className="trade bad"><b>우려</b>{choice.concerns.map((text) => <small key={text}>- {text}</small>)}</span>
            </button>
          ))}
          <button className="confirm-choice" onClick={() => onChoose(selectedId)}>지시 내리기</button>
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState(() => resetMatch());
  const [running, setRunning] = useState(true);
  const [goalFlash, setGoalFlash] = useState(null);
  const [endStage, setEndStage] = useState(null);
  const previousScore = useRef(state.score);
  const activeMoment = MATCH_MOMENTS.find((moment) => moment.id === state.activeMomentId);
  const momentum = useMemo(() => getMomentum(state.parameters), [state.parameters]);
  const status = useMemo(() => getMatchStatus(state), [state]);

  useEffect(() => {
    if (!running || state.activeMomentId || state.finished) return undefined;
    const timer = window.setInterval(() => {
      setState((current) => advanceMatch(current));
    }, 900);
    return () => window.clearInterval(timer);
  }, [running, state.activeMomentId, state.finished]);

  useEffect(() => {
    const previous = previousScore.current;
    let timer;
    if (state.score.us > previous.us) {
      setGoalFlash({ side: "home", minute: formatMatchMinute(state) });
      timer = window.setTimeout(() => setGoalFlash(null), 2400);
    } else if (state.score.them > previous.them) {
      setGoalFlash({ side: "away", minute: formatMatchMinute(state) });
      timer = window.setTimeout(() => setGoalFlash(null), 2400);
    }
    previousScore.current = state.score;
    return () => window.clearTimeout(timer);
  }, [state.score]);

  useEffect(() => {
    if (!state.finished) return undefined;
    setEndStage("ceremony");
    const timer = window.setTimeout(() => setEndStage("menu"), 6500);
    return () => window.clearTimeout(timer);
  }, [state.finished]);

  function handleChoose(choiceId) {
    setState((current) => chooseResponse(current, choiceId));
    setRunning(true);
  }

  function handleReset() {
    setState(resetMatch());
    setGoalFlash(null);
    setEndStage(null);
    setRunning(true);
  }

  return (
    <main className="match-room">
      <header className="topbar">
        <div className="brand"><span>TC</span><b>TOUCHLINE COMMAND</b></div>
        <div className="top-actions">
          <button onClick={() => setRunning((value) => !value)} disabled={Boolean(activeMoment) || state.finished}>{running ? "일시정지" : "진행"}</button>
          <button onClick={handleReset}>새 경기</button>
        </div>
      </header>

      <section className="hero-panel">
        <div>
          <p className="eyebrow">FIFA WORLD CUP 2022 · ARGENTINA BENCH</p>
          <h1>시간은 흐르고,<br /><em>당신의 지시가 경기를 바꿉니다.</em></h1>
        </div>
      </section>

      <section className="formation-duel">
        <FormationBoard team="ARGENTINA" formation={state.formations.home} side="home" bench={HOME_BENCH} />
        <div className="duel-center">
          <p>FORMATION LIVE</p>
          <div className="scoreboard">
          <div><span>ARG</span><strong>{state.score.us}</strong></div>
          <CircularClock state={state} paused={Boolean(activeMoment) || !running || state.finished} />
          <div><strong>{state.score.them}</strong><span>FRA</span></div>
          </div>
          <strong>{status}</strong>
        </div>
        <FormationBoard team="FRANCE" formation={state.formations.away} side="away" bench={AWAY_BENCH} />
      </section>

      {activeMoment && <DecisionPopup state={state} onChoose={handleChoose} />}

      <section className="live-grid">
        <aside className="control-room">
          <div className="momentum-card">
            <small>경기 흐름</small>
            <strong>{momentum}</strong>
            <i><em style={{ width: `${momentum}%` }} /></i>
          </div>
          <div className="parameter-stack">
            {Object.entries(state.parameters).map(([key, value]) => <ParameterMeter key={key} name={key} value={value} />)}
          </div>
          <div className="live-status">
            <small>LIVE READ</small>
            <strong>{status}</strong>
            <p>{state.finished ? "경기가 종료됐습니다. 새 경기를 시작해 다른 선택을 실험할 수 있습니다." : activeMoment ? "경기 흐름이 멈췄습니다. 벤치에서 다음 지시를 내려야 합니다." : "경기가 진행 중입니다. 우세하거나 밀리는 흐름이 감지되면 판단 패널이 추가됩니다."}</p>
          </div>
        </aside>

        <aside className="timeline-panel">
          <h2>벤치 로그</h2>
          <div className="timeline-list">
            {state.log.slice(-11).reverse().map((event, index) => (
              <div className={`timeline-item ${event.type}`} key={`${event.minute}-${index}-${event.text}`}>
                <time>{formatMatchMinute(state, event.minute)}&apos;</time><p>{event.text}</p>
              </div>
            ))}
          </div>
        </aside>
      </section>

      <GoalCelebration goal={goalFlash} score={state.score} />
      {endStage === "ceremony" && <MatchEndCelebration state={state} onSkip={() => setEndStage("menu")} />}
      <PostMatchPanel state={state} mode={endStage === "menu" || endStage === "results" ? endStage : null} onResults={() => setEndStage("results")} onRetry={handleReset} />

    </main>
  );
}
