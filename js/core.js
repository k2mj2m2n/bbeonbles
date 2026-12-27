"use strict";
// 공통: 파이어베이스 연결, 상태, 팀·점수 도우미, 진행 단계, 타이머
const { initializeApp, getDatabase, ref, onValue, set, update, remove, runTransaction, serverTimestamp, onDisconnect, push, firebaseConfig, HOST_PIN } = window.FB;

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const $app = document.getElementById("app");

// ---------- shared state ----------
const S = { game: {}, players: {}, responses: {}, offset: 0, log: {} };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const now = () => Date.now() + S.offset;
const stage = () => S.game.stage || { type: "idle", id: "none" };
const resp = () => (S.responses[stage().id] || {});
const allPlayersArr = () => Object.entries(S.players).map(([code, p]) => ({ code, ...p })).sort((a, b) => (a.name || "").localeCompare(b.name || "", "ko"));
// 게임에 참여하는 플레이어만 (진행자가 미참여로 둔 사람은 제외)
const playersArr = () => allPlayersArr().filter(p => !p.away);
const ranked = () => allPlayersArr().sort((a, b) => (b.score || 0) - (a.score || 0));

// ---------- 팀 (game/teams/{id} = { name, color, members: { code: true } }) ----------
// 팀은 언제든 묶었다 풀 수 있고, 무대마다 teamMode를 켜면 제출 단위가 팀이 됨
const TEAMC = ["#3d7bd9", "#e0283f", "#2fa36b", "#e3a13a", "#9b59d0", "#1fb5b5", "#e0679a"];
const teamsArr = () => Object.entries(S.game.teams || {}).map(([id, t]) => ({ id, ...t, codes: Object.keys(t.members || {}).filter(c => S.players[c]) })).filter(t => t.codes.length);
const teamOf = code => teamsArr().find(t => t.codes.includes(code)) || null;
const tColor = t => TEAMC[(t?.color || 0) % TEAMC.length];
const teamScore = t => t.codes.reduce((s, c) => s + (S.players[c]?.score || 0), 0);
// 제출 단위 키: 팀전 무대에서 팀이 있으면 "t_팀id", 아니면 플레이어 코드
const unitKey = (st, code) => { const tm = st.teamMode && teamOf(code); return tm ? "t_" + tm.id : code; };
const unitName = key => key.startsWith("t_") ? ((S.game.teams || {})[key.slice(2)]?.name || "팀") : (S.players[key]?.name || key);
const unitColor = key => { const tm = key.startsWith("t_") ? (S.game.teams || {})[key.slice(2)] : teamOf(key); return tm ? tColor(tm) : ""; };
function units(st) {
  const P = playersArr();
  if (!st.teamMode) return P.map(p => ({ key: p.code, name: p.name }));
  const T = teamsArr(), inT = new Set(T.flatMap(x => x.codes));
  return [...T.map(x => ({ key: "t_" + x.id, name: x.name })), ...P.filter(p => !inT.has(p.code)).map(p => ({ key: p.code, name: p.name }))];
}
const tBadge = t => t ? `<span class="tbadge" style="background:${tColor(t)}">${esc(t.name)}</span>` : "";
const SHAPES = { circle: "동그라미", triangle: "세모", square: "네모", rect: "긴 직사각형", wave: "물결선", star: "별", heart: "하트", none: "없음" };
const TYPES = { idle: "대기", buzzer: "버저", choice: "선택지", input: "입력", draw: "그림", timing: "시간 맞추기", wordle: "단어 워들", flags: "만국기", yacht: "비밀 요트다이스", duel: "그림 대결", order: "순서 맞추기" , hunt: "수식 보물찾기" };
const fmt = ms => (ms / 1000).toFixed(2);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let csel = { sid: null, v: null }, idraft = { sid: null, v: "" }, autoDone = "", autoLockDone = "";
let timingRun = null; // { sid, t0, stopped } - measured locally on the phone, so network delay never affects the record

let listeners = [];
function listen(path, fn) { listeners.push(onValue(ref(db, path), s => fn(s.val()))); }
onValue(ref(db, ".info/serverTimeOffset"), s => { S.offset = s.val() || 0; });

// ---------- router ----------
const route = () => (location.hash.replace(/^#\/?/, "").split("?")[0] || "join");
window.addEventListener("hashchange", () => location.reload());

function start() {
  const r = route();
  listen("game", v => { S.game = v || {}; rerender(); });
  listen("players", v => { S.players = v || {}; rerender(); });
  listen("responses", v => { S.responses = v || {}; rerender(); });
  if (r === "host") { listen("log", v => { S.log = v || {}; rerender(); }); }
  setInterval(tick, 100);
  rerender();
}

// 적용(배포) → 시작(카운트다운 뒤 동시에 열림)
const SPLIT = ["buzzer", "choice", "input", "draw", "timing", "wordle", "flags", "order"];
const LEAD = 3000; // 시작 버튼 뒤 카운트다운(ms)
function phase(st) {
  if (!SPLIT.includes(st.type)) return "go";
  if (!st.started) return "ready";
  return now() < (st.startAt || 0) ? "count" : "go";
}
let goTimer = null;
function scheduleGo() {
  clearTimeout(goTimer);
  const st = stage();
  if (st.started && now() < (st.startAt || 0)) goTimer = setTimeout(rerender, st.startAt - now() + 5);
}

let lastRenderKey = "";
function rerender() {
  const r = route();
  if (r !== "host") scheduleGo();
  if (r === "host") return renderHost();
  if (r === "screen") return renderScreen();
  if (r === "play") return renderPlayer();
  return renderJoin();
}

// ---------- timer ----------
const timeUp = st => !!st.timerEnd && now() >= st.timerEnd;
// 모니터 타이머 모드: 지금 진행 중인 게임의 제한 시간을 크게 보여 줌
function clockLeft() { const st = stage(); if (!st.timerEnd || !st.started) return null; return Math.max(0, st.timerEnd - now()); }
function clockFmt(ms) { const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); }
let clockRang = null;
function timerLeft() { const st = stage(); if (!st.timerEnd) return null; return Math.max(0, Math.ceil((st.timerEnd - now()) / 1000)); }
function tick() {
  if (route() === "screen" && S.game.screen === "timer") { const L = clockLeft(), te = stage().timerEnd;
    document.querySelectorAll("[data-clock]").forEach(el => { el.textContent = L == null ? "-:--" : clockFmt(L); el.classList.toggle("low", L != null && L > 0 && L <= 10000); el.classList.toggle("over", L === 0); el.classList.toggle("none", L == null); });
    document.querySelectorAll("[data-clockmsg]").forEach(el => { el.textContent = L == null ? "제한 시간이 없는 게임이에요" : "시간 종료"; el.hidden = !(L === 0 || L == null); el.classList.toggle("end", L === 0); });
    if (L === 0 && clockRang !== te && now() - te < 3000) { clockRang = te; if (typeof playBuzz === "function") playBuzz(); }
  }
  document.querySelectorAll("[data-timer]").forEach(el => {
    const t = timerLeft();
    el.textContent = t == null ? "" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    el.classList.toggle("low", t != null && t <= 5);
  });
  document.querySelectorAll("[data-count]").forEach(el => { el.textContent = Math.max(1, Math.ceil(((stage().startAt || 0) - now()) / 1000)); });
  const st = stage(), r = route();
  if (st.type === "flags" && (r === "play" || r === "screen")) { const s = st.id + ":" + flagStep(st); if (s !== lastFlagStep) { lastFlagStep = s; rerender(); } }
  if (st.type === "duel") duelTick(r);
  if (st.type === "order" && r === "play" && osel.sid === st.id && osel.pen) {
    const left = ordPenLeft(); document.querySelectorAll("[data-open]").forEach(el => { el.textContent = Math.ceil(left / 1000); });
    if (!left) { osel.pen = 0; ordSave(); lastRenderKey = ""; renderPlayer(); }
  }
  // 시간 종료: 플레이어는 지금 상태 그대로 자동 제출, 진행자 화면은 잠시 뒤 자동 마감
  if (r === "play" && st.timerEnd) { if (timeUp(st)) autoSubmit(); renderPlayer(); }
  if (r === "host" && st.timerEnd && !st.locked && st.type !== "yacht" && st.type !== "duel" && st.type !== "hunt" && st.type !== "idle" && now() >= st.timerEnd + 2000) {
    const k = st.id + ":" + st.timerEnd;
    if (autoLockDone !== k) { autoLockDone = k; runTransaction(ref(db, "game/stage/locked"), cur => cur ? undefined : true).then(x => { if (x.committed) logAct("시간 종료 · 자동 마감"); }).catch(() => {}); }
  }
}
// 시간이 끝났을 때 아직 제출하지 않았다면 고르거나 입력해 둔 상태 그대로 제출
function autoSubmit() {
  const st = stage(), code = localStorage.getItem("bb_code");
  if (!S.players[code] || !st.timerEnd || st.locked || phase(st) !== "go" || !timeUp(st)) return;
  const k = st.id + ":" + st.timerEnd; if (autoDone === k) return; autoDone = k;
  const key = unitKey(st, code), mine = resp()[key], path = ref(db, `responses/${st.id}/${key}`);
  const put = v => runTransaction(path, cur => cur ? undefined : { ...v, by: code, auto: true, at: serverTimestamp() });
  if (st.type === "choice" && !mine && csel.sid === st.id && csel.v != null) put({ v: csel.v });
  if (st.type === "order" && !mine && osel.sid === st.id) { const seq = osel.s.length ? osel.s.slice() : osel.last; if (seq && seq.length) put({ seq, v: ordHit(st, seq), tries: osel.tries }); }
  if (st.type === "input" && !mine) { const el = document.getElementById("inp"), v = ((el && el.value) || (idraft.sid === st.id ? idraft.v : "")).trim(); if (v) put({ v }); }
  if (st.type === "flags" && !mine && fsel.sid === st.id && fsel.s.size) { const picks = [...fsel.s]; put({ v: picks.filter(c => (st.shown || []).includes(c)).length, picks }); }
  if (st.type === "draw" && !mine) { const cv = document.getElementById("cv"); if (cv && cv.dataset.sid === st.id) put({ v: 1, label: (document.getElementById("lbl")?.value || "").trim(), img: canvasSnap(cv) }); }
  if (st.type === "timing" && !mine && timingRun && timingRun.sid === st.id && !timingRun.stopped) { timingRun.stopped = true; put({ v: Math.round(performance.now() - timingRun.t0) }); }
  if (st.type === "wordle" && !(mine && mine.done)) runTransaction(path, cur => cur && cur.done ? undefined : { by: code, v: 0, rows: [], solved: false, ...(cur || {}), done: true, timeout: true, at: serverTimestamp() });
  lastRenderKey = "";
}
