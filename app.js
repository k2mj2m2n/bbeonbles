import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, onValue, set, update, remove, runTransaction, serverTimestamp, onDisconnect, push } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, HOST_PIN } from "./config.js";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const $app = document.getElementById("app");

// ---------- shared state ----------
const S = { game: {}, players: {}, responses: {}, offset: 0, log: {} };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const now = () => Date.now() + S.offset;
const stage = () => S.game.stage || { type: "idle", id: "none" };
const resp = () => (S.responses[stage().id] || {});
const playersArr = () => Object.entries(S.players).map(([code, p]) => ({ code, ...p })).sort((a, b) => (a.name || "").localeCompare(b.name || "", "ko"));
const ranked = () => playersArr().sort((a, b) => (b.score || 0) - (a.score || 0));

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
const TYPES = { idle: "대기", buzzer: "버저", choice: "선택지", input: "입력", draw: "그림", timing: "시간 맞추기", wordle: "단어 워들", flags: "만국기", yacht: "비밀 요트다이스", duel: "그림 대결", order: "순서 맞추기" };
const fmt = ms => (ms / 1000).toFixed(2);
// ---------- 단어 워들 ----------
const WKEYS = [["ㅂ", "ㅈ", "ㄷ", "ㄱ", "ㅅ", "ㅛ", "ㅕ", "ㅑ", "BK"], ["ㅁ", "ㄴ", "ㅇ", "ㄹ", "ㅎ", "ㅗ", "ㅓ", "ㅏ", "ㅣ"], ["ㅋ", "ㅌ", "ㅊ", "ㅍ", "ㅠ", "ㅜ", "ㅡ", "OK"]];
const WSET = new Set(WKEYS.flat().filter(k => k.length === 1));
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = ["ㅏ", "ㅏㅣ", "ㅑ", "ㅑㅣ", "ㅓ", "ㅓㅣ", "ㅕ", "ㅕㅣ", "ㅗ", "ㅗㅏ", "ㅗㅏㅣ", "ㅗㅣ", "ㅛ", "ㅜ", "ㅜㅓ", "ㅜㅓㅣ", "ㅜㅣ", "ㅠ", "ㅡ", "ㅡㅣ", "ㅣ"];
const JONG = ["", "ㄱ", "ㄱㄱ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅅㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const SPLITJ = { "ㄲ": "ㄱㄱ", "ㄸ": "ㄷㄷ", "ㅃ": "ㅂㅂ", "ㅆ": "ㅅㅅ", "ㅉ": "ㅈㅈ", "ㅐ": "ㅏㅣ", "ㅒ": "ㅑㅣ", "ㅔ": "ㅓㅣ", "ㅖ": "ㅕㅣ", "ㅘ": "ㅗㅏ", "ㅙ": "ㅗㅏㅣ", "ㅚ": "ㅗㅣ", "ㅝ": "ㅜㅓ", "ㅞ": "ㅜㅓㅣ", "ㅟ": "ㅜㅣ", "ㅢ": "ㅡㅣ", "ㄳ": "ㄱㅅ", "ㄵ": "ㄴㅈ", "ㄶ": "ㄴㅎ", "ㄺ": "ㄹㄱ", "ㄻ": "ㄹㅁ", "ㄼ": "ㄹㅂ", "ㄽ": "ㄹㅅ", "ㄾ": "ㄹㅌ", "ㄿ": "ㄹㅍ", "ㅀ": "ㄹㅎ", "ㅄ": "ㅂㅅ" };
function toKeys(s) {
  let out = "";
  for (const ch of String(s).replace(/\s/g, "")) {
    const c = ch.codePointAt(0) - 0xAC00;
    if (c >= 0 && c < 11172) { const ci = CHO[Math.floor(c / 588)]; out += (SPLITJ[ci] || ci) + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28]; }
    else out += SPLITJ[ch] || ch;
  }
  return [...out];
}
// 정답은 화면에 바로 보이지 않게만 살짝 감춰서 저장 (보안용 아님)
const encAns = k => btoa(unescape(encodeURIComponent(k.join("")))).split("").reverse().join("");
const decAns = s => { try { return [...decodeURIComponent(escape(atob(String(s || "").split("").reverse().join(""))))]; } catch { return []; } };
function judge(g, a) {
  const c = Array(5).fill(0), left = {};
  a.forEach((x, i) => { if (g[i] === x) c[i] = 2; else left[x] = (left[x] || 0) + 1; });
  g.forEach((x, i) => { if (c[i] !== 2 && left[x]) { c[i] = 1; left[x]--; } });
  return c;
}
let wbuf = { sid: null, k: [] };
// 연습게임 (휴대폰 안에서만, 서버에 저장 안 함)
const WPRAC = ["사과", "참치", "겨울", "고삐", "꿩"];
let wprac = { on: false, i: 0, g: WPRAC.map(() => []), buf: [] };
const wKeyColors = rows => { const kc = {}; rows.forEach(r => r.k.forEach((k, i) => { kc[k] = Math.max(kc[k] ?? -1, r.c[i]); })); return kc; };
const wKeysHTML = (kc, dis, id) => `<div class="wkeys" id="${id}">${WKEYS.map(r => `<div class="wkr">${r.map(k => `<button class="wk ${kc[k] != null ? "xyg"[kc[k]] : ""}" data-wk="${k}" ${dis ? "disabled" : ""}>${k === "BK" ? "←" : k === "OK" ? "입력" : k}</button>`).join("")}</div>`).join("")}</div>`;
function wPracticeHTML() {
  const i = wprac.i, ans = toKeys(WPRAC[i]), rows = wprac.g[i], max = 6;
  const solved = rows.length && rows[rows.length - 1].c.every(x => x === 2), done = solved || rows.length >= max;
  const grid = Array.from({ length: max }, (_, r) => `<div class="wrow">${Array.from({ length: 5 }, (_, j) => rows[r] ? `<div class="wc ${"xyg"[rows[r].c[j]]}">${rows[r].k[j]}</div>` : r === rows.length && !done ? `<div class="wc in" data-pi="${j}"></div>` : `<div class="wc"></div>`).join("")}</div>`).join("");
  return `<div class="whead"><span class="wpnav"><button class="wpn" data-wpnav="-1" ${i === 0 ? "disabled" : ""}>◀</button><span class="q">연습문제 ${i + 1}/${WPRAC.length}</span><button class="wpn" data-wpnav="1" ${i === WPRAC.length - 1 ? "disabled" : ""}>▶</button></span><button class="wpbtn" id="wpOff">닫기</button></div>
    <div class="wgrid" style="--rows:${max}">${grid}</div>
    ${done ? `<div class="done-msg">${solved ? `${rows.length}번 만에 정답!` : "기회를 다 썼어요"}</div><div class="wans">정답 ${ans.map(k => `<span class="wc g">${k}</span>`).join("")}</div><div class="row" style="justify-content:center"><button class="ghost" id="wpRe">다시 하기</button>${i < WPRAC.length - 1 ? `<button class="primary" data-wpnav="1">다음 문제</button>` : ""}</div>`
      : `<div class="wmsg" id="wmsg"></div>${wKeysHTML(wKeyColors(rows), false, "wpkeys")}`}`;
}

// ---------- 만국기 (국기 이미지: flagcdn.com, Flagpedia 무료 CDN) ----------
const FLAGS = { kr: "대한민국", kp: "북한", jp: "일본", cn: "중국", mn: "몽골", vn: "베트남", th: "태국", la: "라오스", kh: "캄보디아", mm: "미얀마", my: "말레이시아", sg: "싱가포르", id: "인도네시아", ph: "필리핀", in: "인도", pk: "파키스탄", bd: "방글라데시", np: "네팔", lk: "스리랑카", bt: "부탄", pw: "팔라우", kz: "카자흐스탄", uz: "우즈베키스탄", tj: "타지키스탄", af: "아프가니스탄", ir: "이란", iq: "이라크", sy: "시리아", jo: "요르단", ps: "팔레스타인", il: "이스라엘", lb: "레바논", sa: "사우디아라비아", ae: "아랍에미리트", qa: "카타르", bh: "바레인", kw: "쿠웨이트", ye: "예멘", om: "오만", tr: "튀르키예",
  eg: "이집트", sd: "수단", ly: "리비아", tn: "튀니지", dz: "알제리", ma: "모로코", ng: "나이지리아", gh: "가나", ci: "코트디부아르", sn: "세네갈", ml: "말리", gn: "기니", cm: "카메룬", ne: "니제르", td: "차드", et: "에티오피아", ke: "케냐", tz: "탄자니아", ug: "우간다", za: "남아프리카공화국", lr: "라이베리아", mr: "모리타니",
  gb: "영국", ie: "아일랜드", fr: "프랑스", de: "독일", it: "이탈리아", es: "스페인", pt: "포르투갈", nl: "네덜란드", be: "벨기에", lu: "룩셈부르크", mc: "모나코", ch: "스위스", at: "오스트리아", pl: "폴란드", cz: "체코", sk: "슬로바키아", si: "슬로베니아", hr: "크로아티아", rs: "세르비아", hu: "헝가리", ro: "루마니아", md: "몰도바", ad: "안도라", bg: "불가리아", gr: "그리스", ua: "우크라이나", ru: "러시아", ee: "에스토니아", lv: "라트비아", lt: "리투아니아", fi: "핀란드", se: "스웨덴", no: "노르웨이", dk: "덴마크", is: "아이슬란드",
  us: "미국", ca: "캐나다", mx: "멕시코", cu: "쿠바", jm: "자메이카", gt: "과테말라", hn: "온두라스", sv: "엘살바도르", ni: "니카라과", pa: "파나마", co: "콜롬비아", ve: "베네수엘라", ec: "에콰도르", pe: "페루", bo: "볼리비아", py: "파라과이", uy: "우루과이", ar: "아르헨티나", cl: "칠레", br: "브라질", au: "호주", nz: "뉴질랜드", fj: "피지", tv: "투발루" };
const FLAG_EASY = ["kr", "kp", "jp", "cn", "mn", "vn", "th", "my", "sg", "id", "ph", "in", "sa", "tr", "il", "eg", "za", "ng", "ke", "ma", "gb", "ie", "fr", "de", "it", "es", "pt", "nl", "be", "ch", "at", "pl", "gr", "ua", "ru", "fi", "se", "no", "dk", "us", "ca", "mx", "cu", "jm", "br", "ar", "cl", "co", "au", "nz"];
// 헷갈리는 국기끼리 묶음: 보기에 함께 섞어서 난이도를 올림
const FLAG_SIMILAR = [["id", "mc", "pl", "sg"], ["ie", "ci", "it"], ["td", "ro", "ad", "md"], ["nl", "lu", "py", "hr"], ["ru", "si", "sk", "rs"], ["au", "nz", "fj", "tv"], ["no", "is", "dk", "fi", "se"], ["ve", "co", "ec"], ["ne", "in"], ["sn", "ml", "gn", "cm"], ["at", "lv", "lb"], ["hn", "ni", "sv", "gt", "ar", "uy"], ["be", "de"], ["eg", "sy", "iq", "ye", "sd"], ["jo", "ps", "kw", "ae"], ["bh", "qa"], ["gh", "bo", "lt", "et"], ["hu", "bg", "ir", "tj"], ["cz", "ph"], ["tr", "tn"], ["jp", "bd", "pw", "kr"], ["us", "lr", "my", "cl"], ["mx", "it", "ie"], ["ee", "ar", "bw"]];
const flagUrl = (c, w = 320) => `https://flagcdn.com/w${w}/${c}.png`;
const flagName = c => FLAGS[c] || c.toUpperCase();
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function makeFlagSet(n, nChoices, hard, similar = true) {
  const pool = hard ? Object.keys(FLAGS) : FLAG_EASY;
  const shown = shuffle(pool).slice(0, n), set = new Set(shown);
  const sims = !similar ? [] : shuffle(shown.flatMap(c => FLAG_SIMILAR.filter(g => g.includes(c)).flat()).filter(x => FLAGS[x] && !set.has(x)));
  for (const c of [...sims, ...shuffle(pool), ...shuffle(Object.keys(FLAGS))]) { if (set.size >= nChoices) break; set.add(c); }
  return { shown, choices: shuffle([...set]) };
}
// 진행 단계: -1 시작 전, 0..n-1 n번째 국기 보여주는 중, n 이상 보기에서 고르기
const flagTotal = st => (st.shown || []).length * (st.reps || 1); // 반복 횟수만큼 같은 순서로 다시 보여줌
const flagLabel = (st, step) => { const n = (st.shown || []).length; return `${(st.reps || 1) > 1 ? `${Math.floor(step / n) + 1}회차 · ` : ""}${step % n + 1} / ${n}`; };
const flagStep = st => phase(st) !== "go" ? -1 : Math.min(flagTotal(st), Math.floor((now() - (st.startAt || 0)) / ((st.per || 3) * 1000)));
const preloaded = new Set();
function preloadFlags(st) {
  if (st.type !== "flags" || preloaded.has(st.id)) return; preloaded.add(st.id);
  [...(st.shown || []).flatMap(c => [flagUrl(c, 320), flagUrl(c, 640)]), ...(st.choices || []).map(c => flagUrl(c, 160))].forEach(u => { const i = new Image(); i.src = u; });
}
let fsel = { sid: null, s: new Set() }, lastFlagStep = null;

// 순서 맞추기: 보기를 누른 순서가 답. 다시 누르면 빠지고 뒤 번호가 당겨짐
// 제출했는데 다 맞지 않으면 오답 → 10초 대기 뒤 처음부터 다시 (새로고침해도 대기 유지)
let osel = { sid: null, s: [], pen: 0, tries: 0, last: null };
const ORD_PEN = 10000;
function ordInit(st) {
  if (osel.sid === st.id) return;
  osel = { sid: st.id, s: [], pen: 0, tries: 0, last: null };
  try { const v = JSON.parse(localStorage.getItem("bb_ord") || "null"); if (v && v.sid === st.id) Object.assign(osel, { pen: v.pen || 0, tries: v.tries || 0, last: v.last || null }); } catch {}
}
const ordSave = () => { try { localStorage.setItem("bb_ord", JSON.stringify({ sid: osel.sid, pen: osel.pen, tries: osel.tries, last: osel.last })); } catch {} };
const ordPenLeft = () => Math.max(0, osel.pen - Date.now());
const ordHit = (st, seq) => (seq || []).filter((x, p) => (st.ans || [])[p] === x).length;
const ordRank = (st, i) => (st.ans || []).indexOf(i) + 1;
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
function timerLeft() { const st = stage(); if (!st.timerEnd) return null; return Math.max(0, Math.ceil((st.timerEnd - now()) / 1000)); }
function tick() {
  document.querySelectorAll("[data-timer]").forEach(el => {
    const t = timerLeft();
    el.textContent = t == null ? "" : t;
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
  if (r === "host" && st.timerEnd && !st.locked && st.type !== "yacht" && st.type !== "duel" && st.type !== "idle" && now() >= st.timerEnd + 2000) {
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

// =================================================================
// JOIN
// =================================================================
function renderJoin() {
  if (document.getElementById("joinForm")) return;
  $app.innerHTML = `<div class="center"><form class="join" id="joinForm">
    <h1 class="brand"><b>뻔</b>블스 플랜</h1>
    <div class="muted">진행자에게 받은 플레이어 코드를 입력하세요</div>
    <input id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000">
    <button class="primary" type="submit">입장</button>
    <div class="muted small" id="err"></div>
    <div class="row" style="justify-content:center"><a class="muted small" href="#/host">진행자</a><span class="muted small">·</span><a class="muted small" href="#/screen">모니터</a></div>
  </form></div>`;
  const saved = localStorage.getItem("bb_code");
  if (saved) document.getElementById("code").value = saved;
  document.getElementById("joinForm").onsubmit = e => {
    e.preventDefault();
    const c = document.getElementById("code").value.trim();
    if (!S.players[c]) { document.getElementById("err").textContent = "없는 코드예요. 진행자에게 확인해주세요."; return; }
    localStorage.setItem("bb_code", c);
    location.hash = "#/play";
  };
}

// =================================================================
// PLAYER
// =================================================================
let presenceSet = false;
function renderPlayer() {
  const code = localStorage.getItem("bb_code");
  const me = S.players[code];
  if (!code || (Object.keys(S.players).length && !me)) { location.hash = "#/join"; return; }
  if (!me) return;
  if (!presenceSet) {
    presenceSet = true;
    const r = ref(db, `players/${code}/online`);
    set(r, true); onDisconnect(r).set(false);
  }
  const st = stage();
  const myKey = unitKey(st, code), myTeam = teamOf(code);
  const mine = resp()[myKey];
  const hideScore = S.game.hideScores;
  const key = JSON.stringify([st.id, st.type, st.locked, st.revealed, !!mine, mine && mine.v, me.name, hideScore ? 0 : me.score, st.timerEnd, timeUp(st), phase(st), mine && mine.rows ? mine.rows.length : 0, myTeam && myTeam.name, myTeam && myTeam.color, st.teamMode, st.type === "flags" ? flagStep(st) : 0, st.type === "yacht" ? JSON.stringify([S.game.yacht, resp()["sheet_" + code], resp()["pred_" + code]]) : 0, st.type === "duel" ? duelKeyFor(code) : 0, st.type === "wordle" ? [wprac.on, wprac.i] : 0, st.type === "order" && osel.sid === st.id ? [osel.s.join(), ordPenLeft() > 0] : 0]);
  if (key === lastRenderKey) return;
  // 예측 점수 입력 중에는 화면을 새로 그리지 않음
  if (st.type === "yacht" && document.activeElement && document.activeElement.closest && document.activeElement.closest("#ypred") && !resp()["pred_" + code]) return;
  // 그림 대결: 그리는 동안에는 캔버스를 유지
  if (st.type === "duel" && duelDrawing(code)) return;
  // keep the stopwatch screen alive while it runs
  if (st.type === "timing" && !mine && !st.locked && timingRun && timingRun.sid === st.id) return;
  // keep canvas while drawing
  if (st.type === "draw" && !mine && !st.locked && document.getElementById("cv") && document.getElementById("cv").dataset.sid === st.id) {
    const sc = document.getElementById("myScore"); if (sc) sc.textContent = hideScore ? "" : (me.score || 0) + "점";
    return;
  }
  lastRenderKey = key;

  let body = "";
  const ph = phase(st), off = ph !== "go", closed = st.locked || timeUp(st);
  const endMsg = `<div class="done-msg" style="color:var(--red)">${st.locked ? "마감" : "시간 종료"}</div>`;
  const timer = st.timerEnd && !off ? `<div class="timer" data-timer></div>` : "";
  const q = st.title ? `<div class="q">${esc(st.title)}</div>` : "";
  const banner = mine || closed ? "" : ph === "ready" ? `<div class="wait-msg">진행자가 시작하면 열려요</div>` : ph === "count" ? `<div class="countdown" data-count></div>` : "";
  if (st.type === "idle" || !st.type) {
    body = `<div class="q">${esc(S.game.message || "잠시 기다려주세요")}</div><div class="muted" style="text-align:center">진행자가 다음 게임을 시작하면 화면이 바뀌어요</div>`;
  } else if (st.type === "buzzer") {
    body = `${q}${timer}${banner}<button class="buzz ${mine ? "done" : ""}" id="buzz" ${mine || closed || off ? "disabled" : ""}>${mine ? "눌렀어요" : off ? "대기" : "누르기"}</button>`;
  } else if (st.type === "choice") {
    const opts = st.options || [];
    if (csel.sid !== st.id) csel = { sid: st.id, v: null };
    const selV = mine ? mine.v : csel.v, dis = mine || closed || off;
    body = `${q}${timer}${banner}<div class="opts">${opts.map((o, i) => `<button class="opt ${selV === i ? "sel" : ""}" data-opt="${i}" ${dis ? "disabled" : ""}><span class="k k${i % 4}">${String.fromCharCode(65 + i)}</span>${esc(o)}</button>`).join("")}</div>${mine ? `<div class="done-msg">제출 완료</div>` : closed ? endMsg : `<button class="primary" id="chBtn" ${csel.v == null || off ? "disabled" : ""}>${csel.v == null ? "선택지를 고르세요" : "제출"}</button>`}`;
  } else if (st.type === "input") {
    if (idraft.sid !== st.id) idraft = { sid: st.id, v: "" };
    body = `${q}${timer}${banner}${mine ? `<div class="done-msg">제출 완료: ${esc(mine.v)}</div>` : closed ? endMsg : `<input id="inp" value="${esc(idraft.v)}" placeholder="${esc(st.placeholder || "답 입력")}" ${off ? "disabled" : ""}><button class="primary" id="inpBtn" ${off ? "disabled" : ""}>제출</button>`}`;
  } else if (st.type === "draw") {
    const sub = `${SHAPES[st.shape] || ""}${st.category ? " + " + st.category : ""}`;
    body = off && !mine && !closed ? `${q || `<div class="q">그림 주제는 시작과 함께 공개돼요</div>`}${banner}` : `${q || `<div class="q">${esc(sub)}</div>`}${q ? `<div class="muted" style="text-align:center;font-weight:700">${esc(sub)}</div>` : ""}${timer}${mine ? `<div class="done-msg">제출 완료: ${esc(mine.label || "")}</div><div class="canvas-wrap"><img src="${mine.img}" style="width:100%"></div>` :
      closed ? endMsg :
      `<div class="canvas-wrap"><canvas id="cv" data-sid="${st.id}" width="600" height="600"></canvas></div>
       <div class="row"><button class="ghost sm" id="clr">지우기</button><input class="grow" id="lbl" placeholder="그림 이름 (예: 도넛)"></div>
       <button class="primary" id="drawBtn">제출</button>`}`;
  }
  else if (st.type === "timing") {
    const tgt = st.target || 10;
    const info = `${st.showFor ? esc(st.showFor) + "초 뒤 숫자가 가려져요" : "처음부터 숫자가 가려져요"} · ${esc(tgt)}초라고 생각될 때 멈추세요`;
    body = `${q || `<div class="q">${esc(tgt)}초 맞추기</div>`}${mine
      ? (st.revealed ? `<div class="done-msg">기록 ${fmt(mine.v)}초 · 오차 ${fmt(Math.abs(mine.v - tgt * 1000))}초</div>` : `<div class="done-msg">제출 완료</div><div class="muted" style="text-align:center">결과는 공개할 때 확인할 수 있어요</div>`)
      : closed ? endMsg
      : ph === "ready" ? `<div class="muted" style="text-align:center">${info}</div>${banner}`
      : `<div class="timer" id="tmDisp"></div><div class="muted" style="text-align:center">${info}</div><button class="buzz" id="tmBtn" disabled>멈춤</button>`}`;
  }
  else if (st.type === "wordle") {
    const max = st.maxTries || 6, rows = (mine && mine.rows) || [], done = mine && mine.done;
    if (wbuf.sid !== st.id) wbuf = { sid: st.id, k: [] };
    const kc = wKeyColors(rows);
    const playing = ph !== "ready" && !done && !closed;
    if (wprac.on && playing) wprac.on = false; // 실전이 시작되면 연습은 자동으로 닫힘
    const grid = Array.from({ length: max }, (_, r) => `<div class="wrow">${Array.from({ length: 5 }, (_, i) => rows[r] ? `<div class="wc ${"xyg"[rows[r].c[i]]}">${rows[r].k[i]}</div>` : r === rows.length && !done ? `<div class="wc in" data-wi="${i}"></div>` : `<div class="wc"></div>`).join("")}</div>`).join("");
    const ans = st.revealed ? `<div class="wans">정답 ${decAns(st.ans).map(k => `<span class="wc g">${k}</span>`).join("")}</div>` : "";
    if (wprac.on) body = wPracticeHTML();
    else body = `<div class="whead">${q || `<div class="q">단어 워들</div>`}${playing ? "" : `<button class="wpbtn" id="wpOn">연습게임</button>`}</div>${timer}${banner}<div class="wgrid" style="--rows:${max}">${grid}</div>${ans}
      ${done ? `<div class="done-msg">${mine.solved ? `${rows.length}번 만에 정답!` : mine.timeout ? "시간 종료" : "기회를 다 썼어요"}</div>` : closed ? endMsg
      : `<div class="wmsg" id="wmsg"></div>${wKeysHTML(kc, off || closed, "wkeys")}`}`;
  }
  else if (st.type === "flags") {
    preloadFlags(st);
    const n = (st.shown || []).length, step = flagStep(st), pick = st.pick || 5;
    if (fsel.sid !== st.id) fsel = { sid: st.id, s: new Set() };
    if (st.revealed && mine) body = `${q || `<div class="q">만국기</div>`}<div class="done-msg">${mine.v} / ${pick} 정답</div><div class="fgrid">${(mine.picks || []).map(c => `<div class="fl ${st.shown.includes(c) ? "ok" : "ng"}"><img src="${flagUrl(c, 160)}" alt=""></div>`).join("")}</div>`;
    else if (mine) body = `${q || `<div class="q">만국기</div>`}<div class="done-msg">제출 완료</div><div class="muted" style="text-align:center">결과는 공개할 때 확인할 수 있어요</div>`;
    else if (closed) body = `${q}${endMsg}`;
    else if (step < 0) body = `${q || `<div class="q">만국기</div>`}<div class="muted" style="text-align:center">국기 ${n}개가 ${esc(st.per || 3)}초씩 차례로 나와요${(st.reps || 1) > 1 ? ` (같은 순서로 ${st.reps}번 반복)` : ""}.<br>잘 외운 뒤 보기 ${(st.choices || []).length}개 중 나왔던 국기 ${pick}개를 고르세요.</div>${banner}`;
    else if (step < flagTotal(st)) body = `<div class="fcount">${flagLabel(st, step)}</div>${st.phoneShow === false ? `<div class="q">모니터를 보세요!</div>` : `<div class="fbig"><img src="${flagUrl(st.shown[step % n], 320)}" alt=""></div>`}`;
    else body = `<div class="q" style="font-size:18px">나왔던 국기 ${pick}개를 고르세요</div>${timer}<div class="fgrid" id="fgrid">${(st.choices || []).map(c => `<button class="fl ${fsel.s.has(c) ? "sel" : ""}" data-fl="${c}"><img src="${flagUrl(c, 160)}" alt=""></button>`).join("")}</div><button class="primary" id="flBtn" disabled>0 / ${pick} 선택</button>`;
  }
  else if (st.type === "order") {
    const it = st.items || [], n = it.length;
    ordInit(st);
    const seq = mine ? (mine.seq || []) : osel.s, dis = mine || closed || off, rv = st.revealed && mine;
    const list = `<div class="opts ord" style="--n:${n}">${it.map((o, i) => { const p = seq.indexOf(i), mark = rv ? (p >= 0 && st.ans[p] === i ? " ok" : " ng") : ""; return `<button class="opt ${p >= 0 ? "sel" : ""}${mark}" data-ord="${i}" ${dis ? "disabled" : ""}><span class="k">${p >= 0 ? p + 1 : ""}</span><span class="ot">${esc(o)}</span>${rv ? `<span class="oa">${ordRank(st, i)}</span>` : ""}</button>`; }).join("")}</div>`;
    if (!mine && !closed && !off && ordPenLeft() > 0) body = `${timer}<div class="ordwrong"><div class="ow1">오답!</div><div class="ow2">10초 뒤 다시 시도하세요!</div><div class="ow3" data-open>${Math.ceil(ordPenLeft() / 1000)}</div></div>`;
    else body = `${q || `<div class="q">순서대로 눌러주세요</div>`}${timer}${banner}${off && !mine ? `<div class="muted" style="text-align:center">보기 ${n}개가 시작과 함께 나와요.<br>맞는 순서대로 차례로 누르세요. 다시 누르면 빠져요.<br>틀리면 10초 뒤에 다시 도전해요.</div>` : list}
      ${mine ? (rv ? `<div class="done-msg">${mine.v || 0} / ${n} 자리 정답 <span class="muted small">· 오른쪽 숫자가 정답 순서</span></div>` : mine.v === n ? `<div class="done-msg">정답!${mine.tries > 1 ? ` (${mine.tries}번째 시도)` : ""}</div>` : `<div class="done-msg">제출 완료</div>`) : closed ? endMsg : off ? "" : `<div class="row ordbar"><button class="ghost sm" id="ordUndo" ${seq.length ? "" : "disabled"}>하나 취소</button><button class="ghost sm" id="ordClr" ${seq.length ? "" : "disabled"}>처음부터</button></div><button class="primary" id="ordBtn" ${seq.length < n ? "disabled" : ""}>${seq.length < n ? `${seq.length} / ${n} 선택` : "제출"}</button>`}`;
  }
  else if (st.type === "yacht") body = yachtPlayerHTML(code);
  else if (st.type === "duel") body = duelPlayerHTML(code);
  if (myKey !== code && st.type !== "idle" && st.type !== "yacht" && st.type !== "duel") body = `<div class="teamnote">팀전 · ${esc(myTeam.name)} 대표로 한 명만 제출돼요${mine && mine.by && mine.by !== code ? ` · ${esc(S.players[mine.by]?.name || "")}님이 제출` : ""}</div>` + body;
  if (st.revealed && mine && st.type !== "draw" && st.type !== "timing" && st.type !== "wordle") body += `<div class="muted" style="text-align:center">결과가 모니터에 공개됐어요</div>`;

  $app.innerHTML = `<div class="player${st.type === "yacht" ? " yscroll" : ""}">
    <div class="p-head"><div><div class="name">${esc(me.name)} ${tBadge(myTeam)}</div><div class="muted small">코드 ${esc(code)}</div></div><div class="score" id="myScore">${hideScore ? "" : (me.score || 0) + "점"}</div></div>
    <div class="stage">${body}</div>
  </div>`;
  tick();

  const submit = v => {
    const r = ref(db, `responses/${st.id}/${unitKey(st, code)}`);
    runTransaction(r, cur => cur ? undefined : { ...v, by: code, at: serverTimestamp() });
  };
  const bz = document.getElementById("buzz");
  if (bz) bz.onclick = () => { if (navigator.vibrate) navigator.vibrate(60); submit({ v: 1 }); };
  document.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => {
    if (b.disabled) return; csel.v = Number(b.dataset.opt);
    document.querySelectorAll("[data-opt]").forEach(x => x.classList.toggle("sel", x === b));
    const cb = document.getElementById("chBtn"); if (cb) { cb.disabled = false; cb.textContent = "제출"; }
  });
  const ordRe = () => { lastRenderKey = ""; renderPlayer(); };
  document.querySelectorAll("[data-ord]").forEach(b => b.onclick = () => {
    if (b.disabled || osel.sid !== st.id) return; const i = Number(b.dataset.ord), p = osel.s.indexOf(i);
    if (p >= 0) osel.s.splice(p, 1); else osel.s.push(i);
    if (navigator.vibrate) navigator.vibrate(15); ordRe();
  });
  const oU = document.getElementById("ordUndo"); if (oU) oU.onclick = () => { osel.s.pop(); ordRe(); };
  const oC = document.getElementById("ordClr"); if (oC) oC.onclick = () => { osel.s = []; ordRe(); };
  const oB = document.getElementById("ordBtn"); if (oB) oB.onclick = () => {
    const n = (st.items || []).length; if (osel.sid !== st.id || osel.s.length !== n || ordPenLeft() > 0) return;
    const seq = osel.s.slice(), v = ordHit(st, seq); osel.tries++;
    if (v === n) { ordSave(); return submit({ seq, v, tries: osel.tries }); }
    osel.last = seq; osel.s = []; osel.pen = Date.now() + ORD_PEN; ordSave();
    if (navigator.vibrate) navigator.vibrate([80, 60, 80]); ordRe();
  };
  const chb = document.getElementById("chBtn");
  if (chb) chb.onclick = () => { if (csel.sid === st.id && csel.v != null) submit({ v: csel.v }); };
  const inp = document.getElementById("inp");
  if (inp) inp.oninput = () => { idraft = { sid: st.id, v: inp.value }; };
  const ib = document.getElementById("inpBtn");
  if (ib) ib.onclick = () => { const v = document.getElementById("inp").value.trim(); if (v) submit({ v }); };
  const rr = () => { lastRenderKey = ""; renderPlayer(); };
  const wpOn = document.getElementById("wpOn"); if (wpOn) wpOn.onclick = () => { wprac.on = true; wprac.buf = []; rr(); };
  const wpOff = document.getElementById("wpOff"); if (wpOff) wpOff.onclick = () => { wprac.on = false; rr(); };
  const wpRe = document.getElementById("wpRe"); if (wpRe) wpRe.onclick = () => { wprac.g[wprac.i] = []; wprac.buf = []; rr(); };
  document.querySelectorAll("[data-wpnav]").forEach(b => b.onclick = () => { const n = wprac.i + Number(b.dataset.wpnav); if (n >= 0 && n < WPRAC.length) { wprac.i = n; wprac.buf = []; rr(); } });
  const wpk = document.getElementById("wpkeys");
  if (wpk) {
    const paint = () => document.querySelectorAll("[data-pi]").forEach(c => { const k = wprac.buf[+c.dataset.pi] || ""; c.textContent = k; c.classList.toggle("f", !!k); });
    const msg = m => { const el = document.getElementById("wmsg"); if (el) { el.textContent = m; clearTimeout(msg.t); msg.t = setTimeout(() => { el.textContent = ""; }, 1500); } };
    paint();
    wpk.onclick = e => {
      const b = e.target.closest("[data-wk]"); if (!b) return;
      const k = b.dataset.wk, buf = wprac.buf;
      if (k === "BK") buf.pop();
      else if (k === "OK") {
        if (buf.length < 5) return msg("5칸을 모두 채워주세요");
        wprac.g[wprac.i].push({ k: [...buf], c: judge(buf, toKeys(WPRAC[wprac.i])) }); wprac.buf = [];
        if (navigator.vibrate) navigator.vibrate(40);
        return rr();
      } else if (buf.length < 5) buf.push(k);
      paint();
    };
  }
  const wk = document.getElementById("wkeys");
  if (wk) {
    const paint = () => document.querySelectorAll("[data-wi]").forEach(c => { const k = wbuf.k[+c.dataset.wi] || ""; c.textContent = k; c.classList.toggle("f", !!k); });
    const msg = m => { const el = document.getElementById("wmsg"); if (el) { el.textContent = m; clearTimeout(msg.t); msg.t = setTimeout(() => { el.textContent = ""; }, 1500); } };
    paint();
    wk.onclick = e => {
      const b = e.target.closest("[data-wk]"); if (!b || b.disabled) return;
      const k = b.dataset.wk, buf = wbuf.k;
      if (k === "BK") buf.pop();
      else if (k === "OK") {
        if (buf.length < 5) return msg("5칸을 모두 채워주세요");
        const ans = decAns(st.ans); if (ans.length !== 5) return msg("정답이 설정되지 않았어요");
        const prev = (resp()[unitKey(st, code)] || {}).rows || [];
        const c = judge(buf, ans), rows = [...prev, { k: [...buf], c }], solved = c.every(x => x === 2);
        wbuf.k = [];
        set(ref(db, `responses/${st.id}/${unitKey(st, code)}`), { by: code, v: solved ? rows.length : 0, rows, solved, done: solved || rows.length >= (st.maxTries || 6), at: serverTimestamp() });
        if (navigator.vibrate) navigator.vibrate(40);
      } else if (buf.length < 5) buf.push(k);
      paint();
    };
  }
  if (st.type === "yacht") yachtPlayerBind(code, st); else $app.onclick = null;
  if (st.type === "duel") duelPlayerBind(code);
  const fg = document.getElementById("fgrid"), fb = document.getElementById("flBtn");
  if (fg && fb) {
    const pick = st.pick || 5;
    const paint = () => { fg.querySelectorAll("[data-fl]").forEach(b => b.classList.toggle("sel", fsel.s.has(b.dataset.fl))); fb.disabled = fsel.s.size !== pick; fb.textContent = fsel.s.size === pick ? "제출" : `${fsel.s.size} / ${pick} 선택`; };
    paint();
    fg.onclick = e => { const b = e.target.closest("[data-fl]"); if (!b) return; const c = b.dataset.fl; if (fsel.s.has(c)) fsel.s.delete(c); else if (fsel.s.size < pick) fsel.s.add(c); paint(); };
    fb.onclick = () => { if (fsel.s.size !== pick) return; const picks = [...fsel.s]; submit({ v: picks.filter(c => st.shown.includes(c)).length, picks }); };
  }
  const cv = document.getElementById("cv");
  if (cv) setupCanvas(cv, st, code, submit);
  const tb = document.getElementById("tmBtn");
  if (tb) {
    // 모두 같은 서버 시각(startAt)에 출발. 기록은 폰 안에서 재서 네트워크 지연과 무관
    timingRun = { sid: st.id, t0: performance.now() + ((st.startAt || 0) - now()), stopped: false };
    const disp = document.getElementById("tmDisp"), show = (st.showFor || 0) * 1000;
    const loop = () => {
      if (!timingRun || timingRun.sid !== st.id || timingRun.stopped || !document.body.contains(disp)) return;
      const el = performance.now() - timingRun.t0;
      if (el < 0) { disp.textContent = Math.ceil(-el / 1000); disp.classList.add("cd"); tb.disabled = true; }
      else { disp.classList.remove("cd"); disp.textContent = el < show ? (el / 1000).toFixed(2) : "?.??"; tb.disabled = false; }
      requestAnimationFrame(loop);
    };
    loop();
    tb.addEventListener("pointerdown", e => {
      e.preventDefault();
      const t = performance.now();
      if (!timingRun || timingRun.sid !== st.id || timingRun.stopped || t < timingRun.t0) return;
      timingRun.stopped = true;
      tb.textContent = "제출 중…"; tb.disabled = true;
      if (navigator.vibrate) navigator.vibrate(60);
      submit({ v: Math.round(t - timingRun.t0) });
    });
  }
}

function drawShape(ctx, shape) {
  const W = ctx.canvas.width;
  ctx.save(); ctx.strokeStyle = "#111"; ctx.lineWidth = 10; ctx.lineJoin = "round"; ctx.beginPath();
  const c = W / 2, r = W * 0.3;
  if (shape === "circle") ctx.arc(c, c, r, 0, Math.PI * 2);
  else if (shape === "triangle") { ctx.moveTo(c, c - r); ctx.lineTo(c + r * 1.05, c + r * 0.75); ctx.lineTo(c - r * 1.05, c + r * 0.75); ctx.closePath(); }
  else if (shape === "square") ctx.rect(c - r, c - r, r * 2, r * 2);
  else if (shape === "rect") ctx.rect(c - r * 1.3, c - r * 0.45, r * 2.6, r * 0.9);
  else if (shape === "wave") { ctx.moveTo(W * 0.12, c); for (let x = 0; x <= 1; x += 0.02) ctx.lineTo(W * 0.12 + x * W * 0.76, c + Math.sin(x * Math.PI * 4) * r * 0.35); }
  else if (shape === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r * 1.05; ctx.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } ctx.closePath(); }
  else if (shape === "heart") { ctx.moveTo(c, c + r); ctx.bezierCurveTo(c - r * 1.6, c - r * 0.2, c - r * 0.6, c - r * 1.3, c, c - r * 0.45); ctx.bezierCurveTo(c + r * 0.6, c - r * 1.3, c + r * 1.6, c - r * 0.2, c, c + r); }
  ctx.stroke(); ctx.restore();
}

function setupCanvas(cv, st, code, submit) {
  const ctx = cv.getContext("2d");
  const reset = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); drawShape(ctx, st.shape); };
  reset();
  let drawing = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.addEventListener("pointerdown", e => { e.preventDefault(); drawing = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); });
  cv.addEventListener("pointermove", e => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.strokeStyle = "#e0283f"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); });
  cv.addEventListener("pointerup", () => drawing = false);
  document.getElementById("clr").onclick = reset;
  document.getElementById("drawBtn").onclick = () => submit({ v: 1, label: document.getElementById("lbl").value.trim(), img: canvasSnap(cv) });
}
function canvasSnap(cv) {
  const small = document.createElement("canvas"); small.width = small.height = 300;
  small.getContext("2d").drawImage(cv, 0, 0, 300, 300);
  return small.toDataURL("image/jpeg", 0.7);
}

// =================================================================
// HOST
// =================================================================
let hostReady = false;
const pickSet = new Set(); // 팀 만들기용 체크 상태 (화면이 갱신돼도 유지)
function hostName() { return localStorage.getItem("bb_host") || "진행자"; }
function logAct(msg) { push(ref(db, "log"), { by: hostName(), msg, at: serverTimestamp() }); }

function renderHost() {
  if (sessionStorage.getItem("bb_pin") !== HOST_PIN) {
    if (document.getElementById("pinForm")) return;
    $app.innerHTML = `<div class="center"><form class="join" id="pinForm"><h1 class="brand">진행자</h1>
      <input id="hn" placeholder="진행자 이름" style="letter-spacing:0;font-size:18px">
      <input id="pin" type="password" inputmode="numeric" placeholder="비밀번호"><button class="primary">입장</button><div class="muted small" id="err"></div></form></div>`;
    document.getElementById("hn").value = localStorage.getItem("bb_host") || "";
    document.getElementById("pinForm").onsubmit = e => {
      e.preventDefault();
      if (document.getElementById("pin").value !== HOST_PIN) { document.getElementById("err").textContent = "비밀번호가 달라요"; return; }
      localStorage.setItem("bb_host", document.getElementById("hn").value.trim() || "진행자");
      sessionStorage.setItem("bb_pin", HOST_PIN); location.reload();
    };
    return;
  }
  if (!hostReady) { hostReady = true; buildHost(); }
  updateHost();
}

function buildHost() {
  $app.innerHTML = `<div class="host">
  <div class="card full row"><span class="brand" style="font-size:22px"><b>뻔</b>블스 플랜 · 진행자</span><span class="pill">${esc(hostName())}</span><span class="grow"></span>
    <a href="#/screen" target="_blank"><button class="ghost sm">모니터 열기</button></a></div>

  <div class="hmain">
  <div class="card">
    <h3>게임 시작</h3>
    <div class="grid2">
      <div class="field"><label>종류</label><select id="sType">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
      <div class="field"><label>타이머(초, 0=없음)</label><input id="sTimer" type="number" value="0" min="0"></div>
    </div>
    <div class="field" style="margin-top:8px"><label>문제 / 안내 문구</label><input id="sTitle" placeholder="예: 마지막 미니게임 전 나의 순위는?"></div>
    <div id="sExtra" style="margin-top:8px"></div>
    <label class="row small" style="margin-top:8px"><input type="checkbox" id="sTeam" style="width:auto"> 팀전 (팀당 한 번 제출 · 팀이 없는 사람은 개인으로 참여)</label>
    <div class="row" style="margin-top:10px"><button class="primary" id="sStart">적용</button><button class="green goBtn">시작</button><span class="muted small">적용: 모든 화면에 문제 배포 · 시작: 3초 카운트다운 뒤 동시에 열림</span><span class="small" id="sErr" style="color:#ff8a98"></span></div>
  </div>

  <div class="card">
    <h3>현재 게임 <span class="pill" id="curType"></span></h3>
    <div id="curInfo" class="muted small"></div>
    <div class="row" id="stageCtl" style="margin-top:10px">
      <button class="sm green goBtn">시작</button>
      <input id="addSec" type="number" value="20" style="width:80px"><button class="sm" id="tStart">남은 시간 설정</button>
      <button class="sm" id="lockBtn">제출 마감</button>
      <button class="sm blue" id="revealBtn">결과 공개</button>
      <button class="sm ghost" id="clearResp">제출 초기화</button>
      <button class="sm ghost" id="idleBtn">대기로</button>
    </div>
    <div id="results" style="margin-top:12px"></div>
  </div>

  <div class="card">
    <h3>모니터 화면 제어</h3>
    <div class="seg"><button data-scr="message">메시지</button><button data-scr="stage">현재 게임</button><button data-scr="score">점수판</button><button data-scr="lobby">접속 현황</button></div>
    <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input class="grow" id="msg" placeholder="모니터/대기 화면에 띄울 문구"><button class="sm" id="msgBtn">문구 적용</button></div>
    <label class="row small muted" style="margin-top:8px"><input type="checkbox" id="hideScores" style="width:auto"> 플레이어 화면에서 점수 숨기기</label>
    <label class="row small muted"><input type="checkbox" id="hideSubmit" style="width:auto"> 모니터에서 제출 현황(인원 수·제출자) 숨기기</label>
    <div class="muted small" id="scrNow" style="margin-top:6px"></div>
  </div>

  <div class="card">
    <h3>로그</h3>
    <div class="tabs" data-tabs="log"><button data-tab="hist">지난 무대</button><button data-tab="log">진행 기록</button></div>
    <div data-pane="log:hist"><div class="muted small" style="margin-bottom:8px">불러오면 결과 공개 상태로 모니터에 다시 떠요</div><div class="list hist" id="hist"></div></div>
    <div data-pane="log:log"><div class="log" id="log"></div></div>
  </div>
  </div>

  <div class="hcol side">
  <div class="card">
    <h3>플레이어</h3>
    <div class="tabs" data-tabs="pl"><button data-tab="mgmt">플레이어 관리</button><button data-tab="score">점수</button></div>
    <div data-pane="pl:mgmt">
      <div class="row" style="flex-wrap:nowrap"><input class="grow" id="teamName" placeholder="팀 이름 (비우면 자동)"><button class="sm blue" id="mkTeam">팀 만들기</button><button class="sm ghost" id="clrTeams">팀 모두 풀기</button></div>
      <div class="muted small" id="teamHint" style="margin-top:4px">아래에서 플레이어를 체크하고 팀 만들기를 누르세요</div>
      <div class="teams" id="teamList"></div>
      <hr style="border:0;border-top:1px solid var(--line);margin:10px 0">
      <div class="row" style="flex-wrap:nowrap"><input class="grow" id="newName" placeholder="이름"><button class="sm green" id="addP">추가</button></div>
      <div class="list" id="pList" style="margin-top:8px"></div>
    </div>
    <div data-pane="pl:score">
      <div class="list" id="teamScore" style="margin-bottom:8px"></div>
      <div class="list" id="scoreList"></div>
    </div>
  </div>
  </div>
  </div>`;

  // 탭: 마지막으로 본 탭을 기억
  const setTab = (g, k) => {
    document.querySelectorAll(`[data-tabs="${g}"] [data-tab]`).forEach(b => b.classList.toggle("on", b.dataset.tab === k));
    document.querySelectorAll(`[data-pane^="${g}:"]`).forEach(p => { p.hidden = p.dataset.pane !== `${g}:${k}`; });
    try { localStorage.setItem("bb_tab_" + g, k); } catch {}
  };
  document.querySelectorAll("[data-tabs]").forEach(box => {
    const g = box.dataset.tabs, first = box.querySelector("[data-tab]").dataset.tab;
    let saved = null; try { saved = localStorage.getItem("bb_tab_" + g); } catch {}
    setTab(g, box.querySelector(`[data-tab="${saved}"]`) ? saved : first);
    box.onclick = e => { const b = e.target.closest("[data-tab]"); if (b) setTab(g, b.dataset.tab); };
  });

  // 요트 실물 주사위: 칸에 숫자를 넣는 즉시 반영하고 다음 칸으로
  const resBox = document.getElementById("results");
  resBox.addEventListener("input", e => {
    const el = e.target; if (!el.dataset || el.dataset.yfree == null) return;
    const v = parseInt(el.value.replace(/[^1-6]/g, "").slice(-1)) || 0; el.value = v || "";
    const t = Y()?.turn; if (!t) return;
    yDraftFor(t).free[+el.dataset.yfree] = v;
    if (yLive()) yApplyDraft(false);
    const all = [...resBox.querySelectorAll("[data-yfree]")], ok = all.every(i => /^[1-6]$/.test(i.value));
    const btn = resBox.querySelector('[data-yhost="phys"]'); if (btn) btn.disabled = !ok;
    const ab = resBox.querySelector('[data-yhost="papply"]'); if (ab) { ab.className = "sm amber"; ab.textContent = "적용 (아직 안 보임)"; }
    if (v) { const nx = all[all.indexOf(el) + 1]; if (nx) { nx.focus(); nx.select(); } else el.blur(); }
  });
  resBox.addEventListener("click", e => {
    const hb = e.target.closest("[data-yheld]"); if (!hb) return;
    const t = Y()?.turn; if (!t) return;
    const d = yDraftFor(t), i = +hb.dataset.yheld; d.held[i] = !d.held[i];
    hb.classList.toggle("on", d.held[i]); hb.textContent = d.held[i] ? "고정됨" : "고정";
    resBox.querySelector(`[data-yfree="${i}"]`)?.classList.toggle("held", d.held[i]);
    if (yLive()) yApplyDraft(false);
    else { const ab = resBox.querySelector('[data-yhost="papply"]'); if (ab) { ab.className = "sm amber"; ab.textContent = "적용 (아직 안 보임)"; } }
  });
  resBox.addEventListener("change", e => { if (e.target.id === "dAnon" && D()) { set(ref(db, "game/duel/anon"), e.target.checked); logAct(`그림 대결: ${e.target.checked ? "익명" : "공개"} 투표`); } });
  resBox.addEventListener("change", e => { if (e.target.id === "yLive") { try { localStorage.setItem("bb_ylive", e.target.checked ? "1" : "0"); } catch {} if (e.target.checked) yApplyDraft(false); updateHost(); } });
  resBox.addEventListener("focusin", e => { if (e.target.dataset && e.target.dataset.yfree != null) e.target.select(); });
  resBox.addEventListener("focusout", e => { if (!e.target.dataset || e.target.dataset.yfree == null) return; setTimeout(() => { const a = document.activeElement; if (!(a && a.dataset && a.dataset.yfree != null)) updateHost(); }, 0); });
  resBox.addEventListener("input", e => { if (e.target.id === "dPrompt") dDraft = { n: D()?.n, v: e.target.value }; });

  const $ = id => document.getElementById(id);
  const extra = () => {
    const t = $("sType").value;
    $("sExtra").innerHTML = t === "choice" ? `<div class="field"><label>선택지 (비워둔 칸은 빠져요, 2~4개)</label>${["상위 50%다", "하위 50%다", "", ""].map((v, i) => `<div class="row" style="margin-top:4px;flex-wrap:nowrap"><span class="k${i}" style="display:inline-grid;place-items:center;width:32px;height:32px;border-radius:8px;color:#fff;font-weight:900;flex:none">${"ABCD"[i]}</span><input class="grow sOpt" value="${v}" placeholder="선택지 ${"ABCD"[i]}"></div>`).join("")}</div>`
      : t === "timing" ? `<div class="grid2"><div class="field"><label>목표 시간(초)</label><input id="sTarget" type="number" value="10" min="1" step="0.5"></div><div class="field"><label>숫자 보여주는 시간(초, 0=처음부터 가림)</label><input id="sShow" type="number" value="3" min="0" step="0.5"></div></div>`
      : t === "draw" ? `<div class="grid2"><div class="field"><label>도형</label><select id="sShape">${Object.entries(SHAPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div><div class="field"><label>카테고리</label><input id="sCat" placeholder="예: 음식"></div></div>`
      : t === "yacht" ? `<div class="field"><label>참가자 순서 (누른 순서대로 1번부터 · 다시 누르면 빠져요)</label><div class="row" id="yOrder"></div></div>
        <div class="grid2" style="margin-top:6px"><div class="field"><label>라운드 수 (족보 12개)</label><input id="yRounds" type="number" value="12" min="1" max="12"></div><div class="field"><label>중간 순위 공개 (이 라운드 끝난 뒤 · 0=안 함)</label><input id="yMid" type="number" value="6" min="0" max="11"></div>
        <div class="field"><label>기본 굴림 횟수</label><input id="yRolls" type="number" value="2" min="1" max="3"></div><div class="field"><label>아이템 장수 (1회 더 굴리기 / 홀짝 주사위)</label><div class="row" style="flex-wrap:nowrap"><input id="yItRe" type="number" value="2" min="0" max="5"><input id="yItOe" type="number" value="2" min="0" max="5"></div></div><div class="field"><label>낸 카드 공개 시점</label><select id="yReveal"><option value="end">차례가 끝난 뒤</option><option value="now">내자마자</option></select></div>
        <div class="field"><label>예측 보너스 (맞힌 1명당)</label><input id="yBonus" type="number" value="15" min="0"></div><div class="field"><label>예측 정답 범위 (±점)</label><input id="yTol" type="number" value="10" min="0"></div>
        </div><div class="ychk"><label class="row small"><input type="checkbox" id="yDigital" style="width:auto"> 앱에서 주사위 굴리기 (끄면 실물 주사위 결과를 입력)</label><label class="row small"><input type="checkbox" id="yJoker" checked style="width:auto"> 조커 카드 2장 사용 (1~6 중 원하는 숫자)</label>
        <label class="row small"><input type="checkbox" id="yShuf" checked style="width:auto"> 라운드마다 차례 순서 섞기 (주사위를 가져오는 상대가 매번 바뀜)</label></div>`
      : t === "duel" ? `<div class="field"><label>지금 순위 (누른 순서대로 1위부터 · 다시 누르면 빠져요)</label><div class="row" id="dOrder"></div><div class="row" style="margin-top:6px"><button class="sm ghost" type="button" id="dFill">현재 점수 순으로 채우기</button><button class="sm ghost" type="button" id="dClear">비우기</button></div></div>
        <div class="grid2" style="margin-top:6px"><div class="field"><label>도전 시작 순위 (비우면 꼴찌부터)</label><input id="dStart" type="number" min="2" placeholder="꼴찌"></div><div class="field"><label>그리기 시간(초)</label><input id="dDraw" type="number" value="30" min="5"></div><div class="field"><label>투표 시간(초)</label><input id="dVote" type="number" value="15" min="5"></div><label class="row small" style="align-self:end"><input type="checkbox" id="dAnonS" checked style="width:auto"> 익명 투표 (그린 사람 숨기고 A/B 순서 섞기)</label></div>
        <div class="field"><label>제시어 목록 (한 줄에 하나 · 대결 순서대로 써요 · 진행 중에 바꿔 써도 돼요)</label><textarea id="dPrompts" rows="4" placeholder="예) 산타&#10;고양이&#10;붕어빵"></textarea></div>`
      : t === "flags" ? `<div class="grid2"><div class="field"><label>보여줄 국기 수</label><input id="fN" type="number" value="10" min="3" max="20"></div><div class="field"><label>국기당 노출 시간(초)</label><input id="fPer" type="number" value="3" min="0.5" step="0.5"></div><div class="field"><label>반복 횟수 (같은 순서로 다시 보여주기)</label><input id="fRep" type="number" value="1" min="1" max="5"></div><div class="field"><label>보기 수</label><input id="fC" type="number" value="25" min="6" max="40"></div><div class="field"><label>고를 개수</label><input id="fPick" type="number" value="5" min="1" max="20"></div><div class="field"><label>국가 범위</label><select id="fLv"><option value="easy">유명한 나라 50개</option><option value="hard">전체 115개 (덜 유명한 나라 포함)</option></select></div><label class="row small" style="align-self:end"><input type="checkbox" id="fSim" checked style="width:auto"> 보기에 닮은 국기 우선 섞기</label><label class="row small" style="align-self:end"><input type="checkbox" id="fPhone" checked style="width:auto"> 외우는 국기를 휴대폰에도 보여주기</label></div>`
      : t === "wordle" ? `<div class="grid2"><div class="field"><label>정답 (단어로 쓰면 낱자로 나눠요 · 5칸)</label><input id="sAns" placeholder="예: 사과 → ㅅㅏㄱㅗㅏ"><div class="small" id="sAnsK"></div></div><div class="field"><label>시도 횟수</label><input id="sMax" type="number" value="6" min="1" max="10"></div></div>`
      : t === "order" ? `<div class="field"><label>보기 (한 줄에 하나 · <b>정답 순서대로</b> 써요 · 2~10개 · 화면에는 섞여서 나가요)</label><textarea id="sOrd" rows="6" placeholder="예) 첫 MT&#10;첫 정모&#10;5주년 MT"></textarea></div>
        <div class="small muted">다 맞아야 제출돼요. 틀리면 오답 표시 후 10초 뒤 다시 도전 → 먼저 맞힌 순서로 등수 (시간 안에 못 맞히면 마지막 시도의 맞은 자리 수로 뒤 순위)</div>`
      : t === "input" ? `<div class="field"><label>입력칸 안내</label><input id="sPh" placeholder="예: 1~15 중 숫자"></div>` : "";
  };
  $("sType").onchange = () => { extra(); drawYOrder(); drawDOrder(); }; extra(); drawYOrder(); drawDOrder();
  $("sExtra").addEventListener("click", e => {
    if (e.target.id === "dFill") { dOrd = ranked().map(p => p.code); return drawDOrder(); }
    if (e.target.id === "dClear") { dOrd = []; return drawDOrder(); }
    const db_ = e.target.closest("[data-dord]"); if (db_) { const c = db_.dataset.dord, i = dOrd.indexOf(c); if (i >= 0) dOrd.splice(i, 1); else dOrd.push(c); return drawDOrder(); }
  });
  $("sExtra").addEventListener("click", e => { const b = e.target.closest("[data-yord]"); if (!b) return; const c = b.dataset.yord, i = yOrder.indexOf(c); if (i >= 0) yOrder.splice(i, 1); else yOrder.push(c); drawYOrder(); });
  $("sExtra").addEventListener("input", e => {
    if (e.target.id !== "sAns") return;
    const k = toKeys(e.target.value), bad = k.filter(x => !WSET.has(x));
    $("sAnsK").innerHTML = k.length ? `${k.map(x => `<span class="wc ${WSET.has(x) ? "g" : "x"}" style="width:1.8em;height:1.8em;display:inline-grid;font-size:14px;margin-right:2px">${esc(x)}</span>`).join("")} <span style="color:${k.length === 5 && !bad.length ? "#7ee2ae" : "#ff8a98"}">${k.length}칸${bad.length ? " · 키패드에 없는 글자" : ""}</span>` : "";
  });

  $("sStart").onclick = () => {
    const t = $("sType").value, sec = Number($("sTimer").value) || 0;
    const st = { id: "s" + Date.now().toString(36), type: t, title: $("sTitle").value.trim(), locked: false, revealed: false, startedAt: serverTimestamp() };
    if (t === "choice") {
      st.options = [...document.querySelectorAll(".sOpt")].map(i => i.value.trim()).filter(Boolean);
      if (st.options.length < 2) { $("sErr").textContent = "선택지를 2개 이상 입력하세요"; return; }
    }
    if (t === "order") {
      const L = $("sOrd").value.split("\n").map(x => x.trim()).filter(Boolean), n = L.length;
      if (n < 2 || n > 10) { $("sErr").textContent = "보기를 2~10개 입력하세요 (한 줄에 하나)"; return; }
      let perm; do { perm = shuffle([...Array(n).keys()]); } while (perm.every((x, i) => x === i));
      st.items = perm.map(i => L[i]); st.ans = L.map((_, r) => perm.indexOf(r));
    }
    if ($("sTeam").checked) st.teamMode = true;
    if (t === "timing") { st.target = Number($("sTarget").value) || 10; st.showFor = Math.max(0, Number($("sShow").value) || 0); }
    $("sErr").textContent = "";
    if (t === "draw") { st.shape = $("sShape").value; st.category = $("sCat").value.trim(); }
    if (t === "input") st.placeholder = $("sPh").value.trim();
    let yInit = null;
    if (t === "yacht") {
      const order = yOrder.filter(c => S.players[c]);
      if (order.length < 2) { $("sErr").textContent = "참가자를 2명 이상 순서대로 눌러주세요"; return; }
      yInit = yachtInit(order, { rounds: Math.max(1, Math.min(12, Math.round(Number($("yRounds").value) || 12))), mid: Math.max(0, Math.round(Number($("yMid").value) || 0)), rolls: Math.max(1, Math.min(3, Math.round(Number($("yRolls").value) || 2))), itRe: Math.max(0, Math.round(Number($("yItRe").value) || 0)), itOe: Math.max(0, Math.round(Number($("yItOe").value) || 0)), reveal: $("yReveal").value, bonusPer: Math.max(0, Number($("yBonus").value) || 0), tol: Math.max(0, Number($("yTol").value) || 0), digital: $("yDigital").checked, joker: $("yJoker").checked, shuffle: $("yShuf").checked });
      st.title = st.title || "비밀 요트다이스"; $("sErr").textContent = "";
    }
    if (t === "flags") {
      const n = Math.max(3, Math.min(20, Number($("fN").value) || 10)), nc = Math.max(n, Math.min(40, Number($("fC").value) || 25)), pick = Math.max(1, Math.min(n, Number($("fPick").value) || 5));
      Object.assign(st, makeFlagSet(n, nc, $("fLv").value === "hard", $("fSim").checked), { per: Math.max(0.5, Number($("fPer").value) || 3), reps: Math.max(1, Math.min(5, Math.round(Number($("fRep").value) || 1))), pick, phoneShow: $("fPhone").checked });
    }
    if (t === "wordle") {
      const k = toKeys($("sAns").value);
      if (k.length !== 5 || k.some(x => !WSET.has(x))) { $("sErr").textContent = "정답은 키패드 낱자 5칸이어야 해요"; return; }
      st.ans = encAns(k); st.maxTries = Math.min(10, Math.max(1, Number($("sMax").value) || 6));
      $("sErr").textContent = "";
    }
    let dInit = null;
    if (t === "duel") {
      const rank = dOrd.filter(c => S.players[c]);
      if (rank.length < 2) { $("sErr").textContent = "참가자를 2명 이상 순위대로 눌러주세요"; return; }
      dInit = duelInit(rank, { start: Number($("dStart").value) || rank.length, drawSec: Math.max(5, Number($("dDraw").value) || 30), voteSec: Math.max(5, Number($("dVote").value) || 15), prompts: $("dPrompts").value.split("\n").map(x => x.trim()).filter(Boolean), anon: $("dAnonS").checked });
      st.title = st.title || "순위 도장깨기 · 그림 대결"; $("sErr").textContent = "";
    }
    if (SPLIT.includes(t)) { st.started = false; if (sec) st.timerSec = sec; }
    else if (sec && t !== "duel") st.timerEnd = now() + sec * 1000;
    update(ref(db, "game"), { stage: st, screen: "stage", [`history/${st.id}`]: st, ...(yInit ? { yacht: yInit } : {}), ...(dInit ? { duel: dInit } : {}) });
    logAct(`${TYPES[t]} 적용${st.title ? ": " + st.title : ""}`);
  };
  document.querySelectorAll(".goBtn").forEach(b => b.onclick = () => {
    const st = stage(); if (!SPLIT.includes(st.type) || st.started) return;
    const at = now() + LEAD, u = { "stage/started": true, "stage/startAt": at, screen: "stage" };
    if (st.timerSec) u["stage/timerEnd"] = at + st.timerSec * 1000 + (st.type === "flags" ? flagTotal(st) * (st.per || 3) * 1000 : 0); // 만국기는 외우는 시간이 끝난 뒤부터 타이머
    update(ref(db, "game"), u);
    logAct(`시작: ${TYPES[st.type]}${st.title ? " " + st.title : ""}`);
  });
  $("tStart").onclick = () => { const sec = Number($("addSec").value) || 0; update(ref(db, "game/stage"), sec ? { timerEnd: now() + sec * 1000, locked: false } : { timerEnd: null }); logAct(`타이머 ${sec}초`); };
  $("lockBtn").onclick = () => { set(ref(db, "game/stage/locked"), !stage().locked); logAct(stage().locked ? "제출 재개" : "제출 마감"); };
  $("revealBtn").onclick = () => { update(ref(db, "game"), { "stage/revealed": !stage().revealed, "stage/locked": true, screen: "stage" }); logAct(stage().revealed ? "공개 취소" : "결과 공개"); };
  $("clearResp").onclick = () => { remove(ref(db, `responses/${stage().id}`)); logAct("제출 초기화"); };
  $("idleBtn").onclick = () => { set(ref(db, "game/stage"), { type: "idle", id: "idle" + Date.now().toString(36) }); logAct("대기 화면"); };
  document.querySelectorAll("[data-scr]").forEach(b => b.onclick = () => { set(ref(db, "game/screen"), b.dataset.scr); logAct(`모니터: ${b.textContent}`); });
  $("msgBtn").onclick = () => { set(ref(db, "game/message"), $("msg").value.trim()); logAct("문구 변경"); };
  $("hideScores").onchange = e => set(ref(db, "game/hideScores"), e.target.checked);
  $("hideSubmit").onchange = e => { set(ref(db, "game/hideSubmit"), e.target.checked); logAct(e.target.checked ? "모니터 제출 현황 숨김" : "모니터 제출 현황 표시"); };
  $("addP").onclick = () => {
    const name = $("newName").value.trim(); if (!name) return;
    let code; do { code = String(Math.floor(1000 + Math.random() * 9000)); } while (S.players[code]);
    set(ref(db, `players/${code}`), { name, score: 0, online: false }); $("newName").value = ""; logAct(`플레이어 추가: ${name}`);
  };
  $("mkTeam").onclick = () => {
    const sel = [...pickSet].filter(c => S.players[c]);
    if (!sel.length) { $("teamHint").textContent = "팀으로 묶을 플레이어를 먼저 체크하세요"; return; }
    const cur = JSON.parse(JSON.stringify(S.game.teams || {}));
    Object.values(cur).forEach(x => sel.forEach(c => { if (x.members) delete x.members[c]; }));
    Object.keys(cur).forEach(id => { if (!Object.keys(cur[id].members || {}).length) delete cur[id]; });
    const used = new Set(Object.values(cur).map(x => x.color));
    let color = 0; while (used.has(color) && color < TEAMC.length) color++;
    const id = "t" + Date.now().toString(36);
    const name = $("teamName").value.trim() || `${Object.keys(cur).length + 1}팀`;
    cur[id] = { name, color: color % TEAMC.length, members: Object.fromEntries(sel.map(c => [c, true])) };
    pickSet.clear(); $("teamName").value = ""; $("teamHint").textContent = "아래에서 플레이어를 체크하고 팀 만들기를 누르세요";
    set(ref(db, "game/teams"), cur);
    logAct(`팀 만들기: ${name} (${sel.map(c => S.players[c].name).join(", ")})`);
    updateHost();
  };
  $("clrTeams").onclick = e => {
    const b = e.currentTarget;
    if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "한 번 더"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "팀 모두 풀기"; }, 2500); return; }
    set(ref(db, "game/teams"), null); logAct("팀 모두 풀기");
  };
  $("pList").addEventListener("change", e => { const c = e.target.closest("[data-pick]"); if (c) { c.checked ? pickSet.add(c.dataset.pick) : pickSet.delete(c.dataset.pick); } });
  $("newName").onkeydown = e => { if (e.key === "Enter") $("addP").click(); };

  // delegated actions
  $app.addEventListener("click", e => {
    const b = e.target.closest("[data-pt]"); if (b) {
      const d = Number(b.dataset.pt), code = b.dataset.code;
      runTransaction(ref(db, `players/${code}/score`), v => (v || 0) + d);
      logAct(`${S.players[code]?.name} ${d > 0 ? "+" : ""}${d}`);
    }
    const tp = e.target.closest("[data-tpt]"); if (tp) {
      const tm = teamsArr().find(x => x.id === tp.dataset.team), d = Number(tp.dataset.tpt);
      if (tm) { tm.codes.forEach(c => runTransaction(ref(db, `players/${c}/score`), v => (v || 0) + d)); logAct(`${tm.name} 팀원 모두 ${d > 0 ? "+" : ""}${d}`); }
    }
    const ut = e.target.closest("[data-unteam]"); if (ut) { const nm = (S.game.teams || {})[ut.dataset.unteam]?.name; remove(ref(db, `game/teams/${ut.dataset.unteam}`)); logAct(`팀 풀기: ${nm}`); }
    const del = e.target.closest("[data-del]"); if (del && del.dataset.confirm === "1") { remove(ref(db, `players/${del.dataset.del}`)); logAct(`플레이어 삭제: ${S.players[del.dataset.del]?.name}`); }
    else if (del) { del.dataset.confirm = "1"; del.textContent = "한 번 더"; setTimeout(() => { del.dataset.confirm = ""; del.textContent = "삭제"; }, 2500); }
    const dh = e.target.closest("[data-dhost]"); if (dh && !dh.disabled) {
      const a = dh.dataset.dhost;
      if (a !== "redo" || confirm("이번 대결을 처음부터 다시 할까요? 그린 그림과 투표는 무효가 돼요")) duelHostAction(a, dh.dataset.arg);
    }
    const yh = e.target.closest("[data-yhost]"); if (yh) {
      const msg = { redo: "지금 차례를 처음(카드 내기)부터 다시 할까요? 낸 카드는 돌려줘요.", predict: "남은 라운드를 건너뛰고 예측 단계로 갈까요?", done: "", phys: "", papply: "" }[yh.dataset.yhost];
      if (!msg || confirm(msg)) yachtHostAction(yh.dataset.yhost);
    }
    const ld = e.target.closest("[data-load]"); if (ld) {
      const h = (S.game.history || {})[ld.dataset.load]; if (!h) return;
      const st = { ...h, revealed: true, locked: true, started: true, startAt: 0 }; delete st.timerEnd;
      update(ref(db, "game"), { stage: st, screen: "stage" });
      logAct(`지난 무대 불러오기: ${TYPES[h.type]}${h.title ? " " + h.title : ""}`);
    }
    const ed = e.target.closest("[data-edit]"); if (ed) {
      const c = ed.dataset.edit, cur = S.players[c]?.score || 0;
      const raw = prompt(`${S.players[c]?.name} 점수를 직접 입력하세요`, cur);
      const v = raw == null || raw.trim() === "" ? NaN : Number(raw);
      if (!Number.isNaN(v) && v !== cur) { set(ref(db, `players/${c}/score`), v); logAct(`${S.players[c]?.name} 점수 ${v}로 수정`); }
    }
  });
}

function resultsHTML(forScreen) {
  const st = stage(), R = resp();
  const entries = Object.entries(R).map(([code, r]) => ({ code, name: unitName(code), ...r }));
  const who = r => r.code.startsWith("t_") && r.by && S.players[r.by] ? `<span class="sub">${esc(S.players[r.by].name)}</span>` : "";
  const card = (r, rk, sc, sub = "") => `<div class="cardp" style="${unitColor(r.code) ? `border-top-color:${unitColor(r.code)}` : ""}">${rk != null ? `<span class="rk">${rk}</span>` : ""}<span class="nm">${esc(r.name)}</span>${sc != null ? `<span class="sc">${sc}</span>` : ""}${sub}${who(r)}</div>`;
  if (st.type === "buzzer") {
    const sorted = entries.sort((a, b) => a.at - b.at); const t0 = sorted[0]?.at;
    return `<div class="cards">${sorted.map((r, i) => card(r, `${i + 1}등`, null, i ? `<span class="sub">+${((r.at - t0) / 1000).toFixed(2)}s</span>` : "")).join("") || `<div class="muted">아직 아무도 누르지 않았어요</div>`}</div>`;
  }
  if (st.type === "choice") return tallyHTML(st, entries);
  if (st.type === "timing") {
    const tg = (st.target || 10) * 1000;
    const sorted = entries.sort((a, b) => Math.abs(a.v - tg) - Math.abs(b.v - tg));
    return `<div class="cards">${sorted.map((r, i) => card(r, `${i + 1}등`, `${fmt(r.v)}초`, `<span class="sub">±${fmt(Math.abs(r.v - tg))}</span>`)).join("") || `<div class="muted">아직 기록이 없어요</div>`}</div>`;
  }
  if (st.type === "order") {
    const n = (st.items || []).length, t0 = st.startAt || 0;
    const sorted = entries.sort((a, b) => (b.v || 0) - (a.v || 0) || a.at - b.at);
    return `${ordAnsHTML(st)}<div class="cards">${sorted.map((r, i) => card(r, `${i + 1}등`, `${r.v || 0}/${n}`, `<span class="ordseq">${(r.seq || []).map((x, p) => `<i class="${st.ans[p] === x ? "ok" : "ng"}">${ordRank(st, x)}</i>`).join("")}</span><span class="sub">${r.tries > 1 || (r.tries && r.v !== n) ? `${r.tries}번째 · ` : ""}${typeof r.at === "number" && t0 ? fmt(r.at - t0) + "초" : ""}${r.auto ? " · 시간 끝" : ""}</span>`)).join("") || `<div class="muted">아직 제출이 없어요</div>`}</div>`;
  }
  if (st.type === "flags") {
    const sorted = entries.sort((a, b) => (b.v || 0) - (a.v || 0) || a.at - b.at);
    return `<div class="fshown">${(st.shown || []).map(c => `<div><img src="${flagUrl(c, 160)}" alt=""><span>${esc(flagName(c))}</span></div>`).join("")}</div>
      <div class="cards">${sorted.map((r, i) => card(r, `${i + 1}등`, `${r.v || 0}/${st.pick || 5}`, `<span class="fpicks">${(r.picks || []).map(c => `<img class="${st.shown.includes(c) ? "ok" : "ng"}" src="${flagUrl(c, 80)}" alt="">`).join("")}</span>`)).join("") || `<div class="muted">아직 제출이 없어요</div>`}</div>`;
  }
  if (st.type === "wordle") {
    const sorted = entries.sort((a, b) => (b.solved ? 1 : 0) - (a.solved ? 1 : 0) || (a.rows || []).length - (b.rows || []).length || a.at - b.at);
    return `<div class="wans">정답 ${decAns(st.ans).map(k => `<span class="wc g">${k}</span>`).join("")}</div>
      <div class="wres">${sorted.map((r, i) => `<div class="wp"><div class="wph"><b>${r.solved ? i + 1 : "-"}</b> ${esc(r.name)} <span class="muted">${r.solved ? r.rows.length + "번" : r.done ? "실패" : "진행 중"}</span></div><div class="wmini">${(r.rows || []).map(row => `<div>${row.c.map((c, j) => `<i class="${"xyg"[c]}">${row.k[j]}</i>`).join("")}</div>`).join("")}</div></div>`).join("") || `<div class="muted">아직 제출이 없어요</div>`}</div>`;
  }
  if (st.type === "input") {
    return `<div class="cards">${entries.sort((a, b) => a.at - b.at).map(r => card(r, null, null, `<span class="val">${esc(r.v)}</span>`)).join("")}</div>`;
  }
  if (st.type === "draw") {
    return `<div class="thumbs">${entries.sort((a, b) => (a.label || "").localeCompare(b.label || "", "ko")).map(r => `<div class="thumb"><img src="${r.img}"><div><b>${esc(r.label || "?")}</b><span>${esc(r.name)}</span></div></div>`).join("")}</div>`;
  }
  return "";
}

// 순서 맞추기 정답 줄
const ordAnsHTML = st => `<div class="ordans">${(st.ans || []).map((i, p) => `<span><b>${p + 1}</b>${esc((st.items || [])[i])}</span>`).join("")}</div>`;
// 선택지 결과: 보기별로 가로 칸, 그 안에 이름 카드 (공개 전에는 이름 없이)
function tallyHTML(st, entries) {
  const opts = st.options || [];
  return `<div class="tally" style="--n:${opts.length}">${opts.map((o, i) => { const w = entries ? entries.filter(r => r.v === i) : null; return `<div class="t"><div class="h"><span class="k k${i % 4}">${String.fromCharCode(65 + i)}</span><span class="ot">${esc(o)}</span>${w ? `<span class="cnt">${w.length}</span>` : ""}</div>${w ? `<div class="chips">${w.map(r => `<span class="chip" style="${unitColor(r.code) ? `border-color:${unitColor(r.code)}` : ""}">${esc(r.name)}</span>`).join("")}</div>` : ""}</div>`; }).join("")}</div>`;
}
function scoreBoardHTML() {
  const T = teamsArr().sort((a, b) => teamScore(b) - teamScore(a));
  const teamPart = T.length ? `<div class="cards teamc">${T.map((x, i) => `<div class="cardp ${i === 0 ? "top1" : ""}" style="border-top-color:${tColor(x)}"><span class="rk">${i + 1}위 팀</span><span class="nm">${esc(x.name)}</span><span class="sc">${teamScore(x)}</span><span class="sub">${x.codes.map(c => esc(S.players[c].name)).join(" · ")}</span></div>`).join("")}</div>` : "";
  return `${teamPart}<div class="cards">${ranked().map((p, i) => { const tm = teamOf(p.code); return `<div class="cardp ${i === 0 ? "top1" : ""}" style="${tm ? `border-top-color:${tColor(tm)}` : ""}"><span class="rk">${i + 1}위</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.score || 0}</span>${tm ? `<span class="sub">${esc(tm.name)}</span>` : ""}</div>`; }).join("")}</div>`;
}

function updateHost() {
  const $ = id => document.getElementById(id); if (!$("curType")) return;
  const st = stage(), R = resp(), P = playersArr();
  $("curType").textContent = TYPES[st.type] || "대기";
  const U = units(st), submitted = U.filter(u => R[u.key]);
  $("curInfo").innerHTML = `${esc(st.title || "")} ${st.teamMode ? '<span class="pill" style="color:#9ec1ff">팀전</span>' : ""} ${SPLIT.includes(st.type) ? (st.started ? '<span class="pill on">진행 중</span>' : '<span class="pill">시작 전</span>') : ""} ${st.locked ? '<span class="pill red">마감</span>' : ""} ${st.revealed ? '<span class="pill on">공개됨</span>' : ""}<br>제출 ${submitted.length}/${U.length} · 미제출: ${U.filter(u => !R[u.key]).map(u => esc(u.name)).join(", ") || "없음"}`;
  if (st.type === "duel") $("curInfo").innerHTML = esc(st.title || "");
  document.querySelectorAll("#stageCtl > :not(#idleBtn)").forEach(el => { el.hidden = st.type === "duel"; });
  $("lockBtn").textContent = st.locked ? "제출 재개" : "제출 마감";
  document.querySelectorAll(".goBtn").forEach(b => { b.disabled = !SPLIT.includes(st.type) || !!st.started; b.textContent = st.started && SPLIT.includes(st.type) ? "진행 중" : "시작"; });
  $("revealBtn").textContent = st.revealed ? "공개 취소" : "결과 공개";
  const ae = document.activeElement;
  if (!(st.type === "yacht" && ae && ae.dataset && ae.dataset.yfree != null) && !(st.type === "duel" && ae && ae.id === "dPrompt")) $("results").innerHTML = st.type === "idle" ? "" : st.type === "yacht" ? yachtHostHTML(st) : st.type === "duel" ? duelHostHTML() : resultsHTML(false);
  $("scrNow").textContent = `지금 모니터: ${{ stage: "현재 게임", score: "점수판", message: "메시지", lobby: "접속 현황" }[S.game.screen] || "접속 현황"}`;
  document.querySelectorAll(".seg [data-scr]").forEach(b => b.classList.toggle("on", b.dataset.scr === (S.game.screen || "lobby")));
  $("hideScores").checked = !!S.game.hideScores;
  $("hideSubmit").checked = !!S.game.hideSubmit;
  if (document.activeElement?.id !== "msg") $("msg").value = S.game.message || "";
  const focusedSet = document.activeElement?.dataset?.setfor;
  if (!focusedSet) $("scoreList").innerHTML = ranked().map((p, i) => `<div class="li"><span class="muted" style="width:1.6em">${i + 1}</span><span class="nm grow">${esc(p.name)} ${tBadge(teamOf(p.code))}</span><button class="editsc" data-edit="${p.code}" title="눌러서 점수 직접 입력">${p.score || 0}</button>
    ${[-5, -1, 1, 3, 5].map(d => `<button class="sm ${d > 0 ? "" : "ghost"}" data-pt="${d}" data-code="${p.code}">${d > 0 ? "+" : ""}${d}</button>`).join("")}
    </div>`).join("") || `<div class="muted small">플레이어를 먼저 추가하세요</div>`;
  const T = teamsArr();
  $("teamList").innerHTML = T.map(x => `<div class="tchip" style="border-color:${tColor(x)}"><b style="color:${tColor(x)}">${esc(x.name)}</b><span class="muted small">${x.codes.map(c => esc(S.players[c].name)).join(", ")}</span><button class="sm ghost" data-unteam="${x.id}">풀기</button></div>`).join("");
  $("teamScore").innerHTML = T.map(x => `<div class="li" style="border-left:4px solid ${tColor(x)}"><span class="nm grow">${esc(x.name)} <span class="muted small" style="font-weight:400">${x.codes.length}명 합계</span></span><b style="color:var(--amber);width:3em;text-align:right">${teamScore(x)}</b>
    ${[-1, 1, 3, 5].map(d => `<button class="sm ${d > 0 ? "" : "ghost"}" data-tpt="${d}" data-team="${x.id}">${d > 0 ? "+" : ""}${d}</button>`).join("")}<span class="muted small">팀원 모두</span></div>`).join("");
  $("pList").innerHTML = P.map(p => `<div class="li"><input type="checkbox" data-pick="${p.code}" ${pickSet.has(p.code) ? "checked" : ""} style="width:auto;margin:0"><span class="dot ${p.online ? "on" : ""}"></span><span class="nm grow">${esc(p.name)} ${tBadge(teamOf(p.code))}</span><span class="code">${p.code}</span><button class="sm ghost" data-del="${p.code}">삭제</button></div>`).join("");
  const H = Object.values(S.game.history || {}).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  $("hist").innerHTML = H.map(h => {
    const n = Object.keys(S.responses[h.id] || {}).length, cur = h.id === st.id;
    const sub = h.type === "choice" ? (h.options || []).join(" / ") : h.type === "draw" ? `${SHAPES[h.shape] || ""}${h.category ? " + " + h.category : ""}` : h.type === "timing" ? `${h.target || 10}초` : h.type === "wordle" ? `정답 ${decAns(h.ans).join("")}` : h.type === "order" ? (h.ans || []).map(i => (h.items || [])[i]).join(" → ") : h.type === "flags" ? `${(h.shown || []).length}개 · ${(h.shown || []).map(flagName).slice(0, 4).join(", ")}…` : "";
    return `<div class="li"><span class="pill">${TYPES[h.type] || h.type}</span><span class="grow"><span class="nm">${esc(h.title || sub || TYPES[h.type])}</span>${h.title && sub ? `<br><span class="muted small">${esc(sub)}</span>` : ""}</span><span class="muted small" style="white-space:nowrap">${h.startedAt ? new Date(h.startedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : ""} · ${n}명</span>${cur ? `<span class="pill on">지금</span>` : `<button class="sm" data-load="${h.id}">불러오기</button>`}</div>`;
  }).join("") || `<div class="muted small">무대를 시작하면 여기에 쌓여요</div>`;
  $("log").innerHTML = Object.values(S.log).sort((a, b) => b.at - a.at).slice(0, 40).map(l => `<div>${new Date(l.at).toLocaleTimeString("ko-KR")} · ${esc(l.by)} · ${esc(l.msg)}</div>`).join("");
}

// =================================================================
// SCREEN (monitor)
// =================================================================
// Browsers only allow sound after one click on the page, so the monitor asks for a single click.
let audioCtx = null, buzzedFor = null;
const screenBootAt = Date.now();
document.addEventListener("pointerdown", () => {
  if (route() !== "screen" || audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume(); renderScreen();
});
function playBuzz() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime, gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.setValueAtTime(0.25, t + 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  gain.connect(audioCtx.destination);
  [523, 784].forEach(f => { const o = audioCtx.createOscillator(); o.type = "square"; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + 0.72); });
}

function renderScreen() {
  const st = stage(), mode = S.game.screen || "lobby", P = playersArr(), R = resp();
  // first buzzer press: big name + buzzer sound, once per stage
  let firstBuzz = null, popNow = false;
  if (st.type === "buzzer") {
    firstBuzz = Object.entries(R).map(([code, r]) => ({ code, ...r })).filter(r => typeof r.at === "number").sort((a, b) => a.at - b.at)[0] || null;
    if (firstBuzz && buzzedFor !== st.id) {
      buzzedFor = st.id;
      if (Date.now() - screenBootAt > 2000) { popNow = true; playBuzz(); }
    }
  }
  let body = "";
  const ph = phase(st);
  if (mode === "stage" && st.type === "buzzer" && !st.revealed) {
    const nm = firstBuzz ? unitName(firstBuzz.code) + (firstBuzz.code.startsWith("t_") && S.players[firstBuzz.by] ? ` (${S.players[firstBuzz.by].name})` : "") : "";
    body = `<div class="big">${esc(st.title || "버저")}</div>
      ${st.timerEnd && !firstBuzz && ph === "go" ? `<div class="timer" data-timer></div>` : ""}
      ${firstBuzz ? `<div class="buzzwin ${popNow ? "pop" : ""}">${esc(nm)}</div><div class="mid">가장 먼저 눌렀어요</div>` : ph === "ready" ? `<div class="mid" style="margin-top:8vh">곧 시작해요</div>` : ph === "count" ? `<div class="countdown" data-count></div>` : `<div class="mid" style="margin-top:8vh">누가 먼저 누를까요?</div>`}`;
  } else if (mode === "score") {
    body = `<div class="big">점수판</div>${scoreBoardHTML()}`;
  } else if (mode === "message") {
    body = `<div class="big" style="margin:auto 0">${esc(S.game.message || "")}</div>`;
  } else if (mode === "stage" && st.type === "yacht") {
    body = yachtScreenHTML(st);
  } else if (mode === "stage" && st.type === "duel") {
    body = duelScreenHTML();
  } else if (mode === "stage" && st.type === "flags" && !st.revealed && flagStep(st) >= 0 && flagStep(st) < flagTotal(st)) {
    const step = flagStep(st);
    body = `<div class="fcount">${flagLabel(st, step)}</div><div class="fbig"><img src="${flagUrl(st.shown[step % st.shown.length], 640)}" alt=""></div>`;
  } else if (mode === "stage" && st.type !== "idle") {
    preloadFlags(st);
    const sub = st.type === "draw" && ph === "go" ? `${SHAPES[st.shape] || ""}${st.category ? " + " + st.category : ""}` : "";
    const U = units(st);
    const cnt = (st.teamMode ? "팀전 · " : "") + (st.type === "wordle" ? `${U.filter(u => R[u.key]?.done).length} / ${U.length} 완료` : `${U.filter(u => R[u.key]).length} / ${U.length} 제출`);
    body = `<div class="big">${esc(st.title || sub || TYPES[st.type])}</div>${st.title && sub ? `<div class="mid">${esc(sub)}</div>` : ""}
      ${st.timerEnd && !st.revealed && ph === "go" ? `<div class="timer" data-timer></div>` : ""}
      ${st.revealed ? resultsHTML(true) : ph === "ready" ? `<div class="mid">곧 시작해요</div>` : ph === "count" ? `<div class="countdown" data-count></div>` : `${S.game.hideSubmit ? `<div class="mid">진행 중</div>` : `<div class="mid">${cnt}</div><div class="cards subm">${U.map(u => `<div class="cardp ${R[u.key] ? "on" : ""}" style="${unitColor(u.key) ? `border-top-color:${unitColor(u.key)}` : ""}"><span class="nm">${esc(u.name)}</span></div>`).join("")}</div>
        ${st.type === "wordle" ? `<div class="wres">${U.map(u => { const r = R[u.key] || {}; return `<div class="wp"><div class="wph">${esc(u.name)} <span class="muted">${r.solved ? "정답!" : r.done ? "실패" : ""}</span></div><div class="wmini">${(r.rows || []).map(row => `<div>${row.c.map(c => `<i class="${"xyg"[c]}"></i>`).join("")}</div>`).join("")}</div></div>`; }).join("")}</div>` : ""}`}
        ${st.type === "choice" ? tallyHTML(st, null) : ""}
        ${st.type === "order" && ph === "go" ? `<div class="ordlist">${(st.items || []).map(o => `<span>${esc(o)}</span>`).join("")}</div>` : ""}
        ${st.type === "flags" && ph === "go" ? `<div class="mid">나왔던 국기 ${st.pick || 5}개를 고르세요</div><div class="fgrid scr">${(st.choices || []).map(c => `<div class="fl"><img src="${flagUrl(c, 160)}" alt=""></div>`).join("")}</div>` : ""}`}`;
  } else {
    body = `<div class="big" style="margin-top:6vh">${esc(S.game.message || "곧 시작합니다")}</div><div class="mid">접속 ${P.filter(p => p.online).length} / ${P.length}명</div>
      <div class="cards">${P.map(p => { const tm = teamOf(p.code); return `<div class="cardp" style="${tm ? `border-top-color:${tColor(tm)}` : ""}"><span class="nm"><span class="dot ${p.online ? "on" : ""}"></span>${esc(p.name)}</span>${tm ? `<span class="sub">${esc(tm.name)}</span>` : ""}</div>`; }).join("")}</div>`;
  }
  const soundHint = audioCtx ? "" : `<span class="pill red">화면을 한 번 클릭하면 버저음이 켜져요</span>`;
  $app.innerHTML = `<div class="screen"><div class="top"><span class="brand"><b>뻔</b>블스 플랜</span>${soundHint}<span class="muted">${esc(location.host + location.pathname)}</span></div>${body}</div>`;
  tick();
}

// =================================================================
// 비밀 요트다이스 (준결승 변형 룰)
// - 5개 중 1개: 직전 차례 플레이어의 최종 주사위 5개 중 내가 고른 것 / 1개: 내가 낸 숫자 카드 → 두 개는 고정
// - 나머지 3개만 굴림(기본 2번). 아이템: 1회 더 굴리기, 홀짝 주사위(굴림 주사위 1개를 홀 1·3·5 / 짝 2·4·6 중에서만 나오게)
// - 정해 둔 라운드가 끝나면 중간 순위만 공개(점수는 비공개). 실물 주사위를 쓰면 결과만 입력
// - 족보 기입은 본인 폰에서 비공개, 같은 족보 중복 기입 불가
// - 마지막에 다른 사람 점수 예측 → 맞힌 인원 × 보너스
// 상태: game/yacht, 점수표: responses/{무대}/sheet_{코드}, 예측: responses/{무대}/pred_{코드}
// =================================================================
const yN = (d, n) => d.filter(x => x === n).length * n;
const ySum = d => d.reduce((a, b) => a + b, 0);
const yCounts = d => { const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(x => c[x]++); return c; };
const yMax = d => Math.max(...yCounts(d));
const YCATS = [
  ["c1", "1", d => yN(d, 1)], ["c2", "2", d => yN(d, 2)], ["c3", "3", d => yN(d, 3)], ["c4", "4", d => yN(d, 4)], ["c5", "5", d => yN(d, 5)], ["c6", "6", d => yN(d, 6)],
  ["k4", "포카드", d => yMax(d) >= 4 ? ySum(d) : 0],
  ["fh", "풀하우스", d => yCounts(d).filter(Boolean).sort((a, b) => a - b).join() === "2,3" ? 25 : 0],
  ["ss", "스몰 스트레이트", d => { const s = new Set(d); return [[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6]].some(r => r.every(x => s.has(x))) ? 30 : 0; }],
  ["ls", "라지 스트레이트", d => { const s = [...new Set(d)].sort().join(""); return s === "12345" || s === "23456" ? 40 : 0; }],
  ["yz", "야찌", d => yMax(d) === 5 ? 50 : 0], ["ch", "찬스", d => ySum(d)]];
const YUPPER = ["c1", "c2", "c3", "c4", "c5", "c6"];
function yTotal(sheet) {
  const up = YUPPER.reduce((s, k) => s + (sheet[k] || 0), 0), bonus = up >= 63 ? 35 : 0;
  const low = YCATS.filter(c => !YUPPER.includes(c[0])).reduce((s, c) => s + (sheet[c[0]] || 0), 0);
  return { up, bonus, low, total: up + bonus + low };
}
const YCARDS = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b", "J", "J2"];
const isJ = c => !!c && c[0] === "J";
const yCardLabel = c => isJ(c) ? "조커" : c[0];
const Y = () => S.game.yacht || null;
const ySheet = code => resp()["sheet_" + code] || {};
const yPred = code => resp()["pred_" + code] || null;
const yName = c => S.players[c]?.name || c;
const rollD = () => 1 + Math.floor(Math.random() * 6);
const yDice = t => [t.a?.v ?? null, t.b?.v ?? null, ...(t.free || [null, null, null])];
const yNewTurn = (code, a, offer) => ({ code, a: a || null, offer: offer || null, b: null, free: [0, 0, 0], held: [false, false, false], rolls: 0, extra: 0, oe: null, step: offer ? "take" : "card" });
const yMaxR = (y, t) => (y.settings.rolls || 3) + (t && t.extra ? 1 : 0);
const yItLeft = (y, code, k) => Math.max(0, (k === "re" ? y.settings.itRe ?? 2 : y.settings.itOe ?? 2) - ((((y.items || {})[code] || {})[k]) || 0));
const rollPar = p => (p === "odd" ? [1, 3, 5] : [2, 4, 6])[Math.floor(Math.random() * 3)];
const yOeLabel = oe => oe ? (oe.p === "odd" ? "홀 주사위" : "짝 주사위") : "";
// 중간·최종 순위 (점수 동점은 같은 순위)
function yRanks(y) {
  const t = Object.fromEntries(y.order.map(c => [c, yTotal(ySheet(c)).total]));
  const o = y.order.slice().sort((a, b) => t[b] - t[a]);
  return o.map(c => ({ code: c, rank: 1 + o.filter(x => t[x] > t[c]).length }));
}
const yMidHTML = (y, me) => `<div class="cards">${yRanks(y).map(r => `<div class="cardp ${r.rank === 1 ? "top1" : ""}" style="${r.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}"><span class="rk">${r.rank}위</span><span class="nm">${esc(yName(r.code))}</span></div>`).join("")}</div>`;
// 라운드별 차례 순서: 라운드마다 섞어서 '누가 누구에게 넘기는지'가 매번 바뀌게. 같은 짝이 겹치지 않는 순서를 우선 고름
function yPlanOrders(order, rounds) {
  const seen = {}, key = (a, b) => a + ">" + b, out = [order.slice()];
  const add = (o, prevLast) => { if (prevLast) seen[key(prevLast, o[0])] = (seen[key(prevLast, o[0])] || 0) + 1; o.forEach((c, i) => { if (i) seen[key(o[i - 1], c)] = (seen[key(o[i - 1], c)] || 0) + 1; }); };
  add(order, null);
  for (let r = 1; r < rounds; r++) {
    const prevLast = out[r - 1][order.length - 1]; let best = null, bs = Infinity;
    for (let k = 0; k < 400; k++) {
      const c = shuffle(order); if (order.length > 1 && c[0] === prevLast) continue;
      let sc = (seen[key(prevLast, c[0])] || 0) ** 2; c.forEach((x, i) => { if (i) sc += (seen[key(c[i - 1], x)] || 0) ** 2; });
      if (sc < bs) { bs = sc; best = c; if (!sc) break; }
    }
    best = best || order.slice(); out.push(best); add(best, prevLast);
  }
  return out;
}
const yTurnOrder = (y, round = y.round) => (y.rorders && y.rorders[round - 1]) || y.order;
const yNextCode = y => { const o = yTurnOrder(y); return y.ti + 1 < o.length ? o[y.ti + 1] : yTurnOrder(y, y.round + 1)[0]; };
const yHand = (y, code) => YCARDS.filter(c => !(y.used?.[code] || {})[c] && (!isJ(c) || y.settings.joker));
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieHTML = (v, cls = "", attrs = "") => `<div class="die ${!(v >= 1 && v <= 6) && v !== "?" ? "empty" : ""} ${cls}" ${attrs}>${v >= 1 && v <= 6 ? Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? "p" : ""}"></i>`).join("") : `<b>${v === "?" ? "?" : ""}</b>`}</div>`;
let yLocal = { turnKey: null, card: null, joker: null, free: [0, 0, 0], cat: null, take: null, oe: null, pred: {} };

function yachtInit(order, settings) {
  const rorders = settings.shuffle ? yPlanOrders(order, settings.rounds) : null;
  return { order, rorders, settings, phase: "play", round: 1, ti: 0, used: {}, last: null, turn: yNewTurn(order[0], { v: rollD(), from: null }) };
}
// 한 턴이 끝나면 차례를 넘김. 다음 사람은 내 최종 주사위 5개 중 1개를 직접 골라 가져감
// 중간 순위 라운드가 끝나면 'mid'(진행자가 이어서 진행), 마지막 턴이면 예측 단계로
function yachtAdvance(y) {
  const t = y.turn, dice = yDice(t); let ti = y.ti + 1, round = y.round;
  if (ti >= y.order.length) { ti = 0; round++; }
  const done = round > y.settings.rounds, to = done ? null : yTurnOrder(y, round)[ti];
  const u = { ti, round, last: { code: t.code, dice, passed: null, to } };
  if (done) { u.phase = "predict"; u.turn = null; }
  else { u.turn = yNewTurn(to, null, { vals: dice, from: t.code }); if (round > y.round && y.settings.mid && y.round === y.settings.mid) u.phase = "mid"; }
  update(ref(db, "game/yacht"), u);
}
// 공개 주사위 줄 (모니터·플레이어 공통). 카드 주사위는 '턴 종료 후 공개' 설정이면 ?로 가림
function yDiceRow(y, viewer) {
  const t = y.turn; if (!t) return "";
  const hideB = y.settings.reveal === "end" && viewer !== t.code;
  const free = t.rolls > 0 || !y.settings.digital || (t.step !== "card" && t.step !== "roll" && t.step !== "take") ? t.free : [0, 0, 0];
  const cells = [[t.a?.v, t.a?.from ? `${esc(yName(t.a.from))}에게서 가져옴` : t.offer ? `${esc(yName(t.offer.from))} 주사위에서 고르는 중` : "첫 주사위"], [t.b ? (hideB ? "?" : t.b.v) : 0, t.b ? (hideB ? "카드 (비공개)" : `카드 ${yCardLabel(t.b.card)}`) : "카드 대기"],
    ...free.map((v, i) => [v, t.oe && t.oe.i === i ? yOeLabel(t.oe) : t.held?.[i] ? "고정" : "굴림", t.held?.[i] && v ? "held" : "", t.oe && t.oe.i === i])];
  const used = [t.extra ? "1회 더 굴리기" : "", t.oe ? yOeLabel(t.oe) : ""].filter(Boolean);
  return `<div class="ydice">${cells.map(([v, l, c, oe], i) => `<div class="ycell ${i < 2 ? "fix" : ""} ${c ? "hold" : ""} ${oe ? "oe" : ""}">${dieHTML(v, c || "")}<span>${l}</span></div>`).join("")}</div>
    ${used.length ? `<div class="ymeta yitem-used">아이템 사용: ${used.join(" · ")}</div>` : ""}${y.settings.digital && t.step === "roll" ? `<div class="ymeta">굴린 횟수 ${t.rolls} / ${yMaxR(y, t)}</div>` : ""}${!y.settings.digital && t.step === "roll" ? `<div class="ymeta">${t.rolls ? `${t.rolls}번째 굴림 (최대 ${yMaxR(y, t)}번) · 테두리 = 고정한 주사위` : `진행자가 실물 주사위 눈을 입력하는 중 · 최대 ${yMaxR(y, t)}번`}</div>` : ""}`;
}
function ySheetHTML(code, dice, pick) {
  const sh = ySheet(code), tot = yTotal(sh);
  const row = ([k, label, fn]) => {
    const used = sh[k] != null, pot = !used && dice ? fn(dice) : null;
    return `<button class="yrow ${used ? "used" : ""} ${pick === k ? "sel" : ""}" ${!used && dice ? `data-ycat="${k}"` : "disabled"}><span>${label}</span><b>${used ? sh[k] : pot != null ? `<em>${pot}</em>` : ""}</b></button>`;
  };
  return `<div class="ysheet"><div class="ycol">${YCATS.slice(0, 6).map(row).join("")}<div class="yrow sum"><span>보너스 (63↑)</span><b>${tot.up}/63 ${tot.bonus ? "+35" : ""}</b></div></div>
    <div class="ycol">${YCATS.slice(6).map(row).join("")}<div class="yrow sum"><span>합계</span><b>${tot.total}</b></div></div></div>`;
}
// 아이템: 굴리는 단계에서 내 차례일 때만 사용
function yItemsHTML(y, t, code, active) {
  const re = yItLeft(y, code, "re"), oe = yItLeft(y, code, "oe"), maxR = yMaxR(y, t);
  if (!active) return `<div class="ymeta small">남은 아이템 · 1회 더 굴리기 ${re}장 · 홀짝 주사위 ${oe}장</div>`;
  if (yLocal.oe) {
    const free = t.free.map((v, i) => i).filter(i => !t.held[i]);
    return `<div class="yitems"><div class="ymeta">홀짝 주사위로 바꿀 굴림 주사위를 누르고 홀 · 짝을 고르세요</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap">${free.map(i => `<button class="sm ${yLocal.oe.i === i ? "amber" : "ghost"}" data-yoei="${i}">${i + 1}번 주사위</button>`).join("")}</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="sm ${yLocal.oe.p === "odd" ? "amber" : "ghost"}" data-yoep="odd">홀 (1·3·5)</button><button class="sm ${yLocal.oe.p === "even" ? "amber" : "ghost"}" data-yoep="even">짝 (2·4·6)</button></div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="sm ghost" data-yitem="oex">취소</button><button class="sm blue" data-yitem="oeok" ${yLocal.oe.i != null && yLocal.oe.p ? "" : "disabled"}>홀짝 주사위 사용</button></div></div>`;
  }
  return `<div class="yitems row" style="justify-content:center;flex-wrap:nowrap">
    <button class="sm ${t.extra || re <= 0 ? "ghost" : "amber"}" data-yitem="re" ${t.extra || re <= 0 ? "disabled" : ""}>1회 더 굴리기 (${re}장)</button>
    <button class="sm ${t.oe || oe <= 0 || t.rolls >= maxR ? "ghost" : "amber"}" data-yitem="oe" ${t.oe || oe <= 0 || t.rolls >= maxR ? "disabled" : ""}>홀짝 주사위 (${oe}장)</button></div>`;
}
function yHandHTML(y, code, selectable) {
  const hand = yHand(y, code);
  return `<div class="ymeta">${selectable ? "낼 카드를 고르세요" : "남은 카드"}</div><div class="yhand">${hand.map(c => `<button class="ycard ${yLocal.card === c ? "sel" : ""}" ${selectable ? `data-ycard="${c}"` : "disabled"}>${yCardLabel(c)}</button>`).join("") || `<span class="muted small">없음</span>`}</div>`;
}
function yachtPlayerHTML(code) {
  const y = Y(); if (!y) return `<div class="q">비밀 요트다이스 준비 중</div>`;
  const inGame = (y.order || []).includes(code), t = y.turn;
  const tk = t ? `${y.round}-${y.ti}` : y.phase;
  if (yLocal.turnKey !== tk) yLocal = { ...yLocal, turnKey: tk, card: null, joker: null, free: [0, 0, 0], cat: null, take: null, oe: null };
  if (y.phase === "mid") return `<div class="q">중간 순위 · ${y.settings.mid}라운드 종료</div><div class="ymeta">점수는 비공개 · 순위만 공개돼요</div>${inGame ? yMidHTML(y, code) : yMidHTML(y, null)}<div class="wait-msg">진행자가 이어서 진행하면 다시 시작해요</div>${inGame ? ySheetHTML(code, null) : ""}`;
  if (y.phase === "play" && t) {
    const mine = t.code === code;
    let h = `<div class="ymeta">${y.round} / ${y.settings.rounds} 라운드 · <b>${esc(yName(t.code))}</b> 차례</div>${yDiceRow(y, code)}`;
    if (!inGame) return h + `<div class="wait-msg">관전 중</div>`;
    if (mine && t.step === "take") {
      h += `<div class="ymeta">${esc(yName(t.offer.from))}님의 최종 주사위 중 가져올 1개를 고르세요</div><div class="ydice">${t.offer.vals.map((v, i) => `<div class="ycell">${dieHTML(v, yLocal.take === i ? "held" : "", `data-ytake="${i}"`)}</div>`).join("")}</div>
        <button class="primary" data-yact="take" ${yLocal.take != null ? "" : "disabled"}>이 주사위 가져오기</button>`;
    } else if (mine && t.step === "card") {
      h += yHandHTML(y, code, true);
      if (isJ(yLocal.card)) h += `<div class="ymeta">조커: 원하는 숫자를 고르세요</div><div class="yhand">${[1, 2, 3, 4, 5, 6].map(v => `<button class="ycard ${yLocal.joker === v ? "sel" : ""}" data-yjok="${v}">${v}</button>`).join("")}</div>`;
      const ok = yLocal.card && (!isJ(yLocal.card) || yLocal.joker);
      h += `<button class="primary" data-yact="card" ${ok ? "" : "disabled"}>이 카드 내기 (바꿀 수 없어요)</button>`;
    } else if (mine && t.step === "roll" && y.settings.digital) {
      h += `<div class="ymeta">굴릴 주사위 3개 · 눌러서 고정/해제</div><div class="ydice three">${t.free.map((v, i) => `<div class="ycell">${dieHTML(v, t.held[i] ? "held" : "", t.rolls ? `data-yhold="${i}"` : "")}<span>${t.held[i] ? "고정" : ""}</span></div>`).join("")}</div>
        <div class="row" style="flex-wrap:nowrap">${t.rolls < yMaxR(y, t) ? `<button class="primary grow" data-yact="roll">굴리기 (${t.rolls}/${yMaxR(y, t)})</button>` : ""}${t.rolls ? `<button class="blue grow" data-yact="keep">이 주사위로 확정</button>` : ""}</div>${yItemsHTML(y, t, code, true)}`;
    } else if (mine && t.step === "roll") {
      h += `<div class="wait-msg">실물 주사위를 굴리세요 · 진행자가 결과를 입력하면 여기에 바로 보여요</div>${yItemsHTML(y, t, code, true)}`;
    } else if (mine && t.step === "score") {
      const sh = ySheet(code), c = YCATS.find(x => x[0] === yLocal.cat);
      h += `<div class="ymeta">기입할 족보를 고르세요 (나만 보여요)</div>`;
      h += `<button class="primary" data-yact="score" ${c ? "" : "disabled"}>${c ? `${c[1]}에 ${c[2](yDice(t))}점 기록` : "족보 선택"}</button>`;
      return h + ySheetHTML(code, yDice(t), yLocal.cat);
    } else if (!mine) {
      h += `<div class="wait-msg">${esc(yName(t.code))}님 차례예요</div>`;
    }
    if (y.rorders) h += `<div class="ymeta small">이번 라운드 순서: ${yTurnOrder(y).map(c => esc(yName(c))).join(" → ")}</div>`;
    return h + ySheetHTML(code, null) + (mine && t.step === "card" ? "" : yHandHTML(y, code, false)) + (mine && t.step === "roll" ? "" : yItemsHTML(y, t, code, false));
  }
  if (y.phase === "predict") {
    if (!inGame) return `<div class="q">점수 예측 시간</div><div class="wait-msg">관전 중</div>`;
    const mine = yPred(code), others = y.order.filter(c => c !== code), my = yTotal(ySheet(code)).total;
    if (mine) return `<div class="q">점수 예측</div><div class="done-msg">제출 완료</div><div class="ymeta">내 점수 ${my}점</div>`;
    return `<div class="q">다른 사람의 최종 점수를 예측하세요</div><div class="ymeta">±${y.settings.tol}점 안이면 맞힌 걸로 · 맞힌 사람마다 +${y.settings.bonusPer}점 · 내 점수 ${my}점</div>
      <div class="ypred" id="ypred">${others.map(c => `<label class="row"><span class="grow">${esc(yName(c))}</span><input type="number" inputmode="numeric" data-ypred="${c}" value="${yLocal.pred[c] ?? ""}" style="width:110px"></label>`).join("")}</div>
      <button class="primary" data-yact="pred">예측 제출</button>`;
  }
  return `<div class="q">비밀 요트다이스 결과</div>${yResultsHTML(y, code)}`;
}
function yResults(y) {
  const tol = y.settings.tol, per = y.settings.bonusPer;
  const base = Object.fromEntries(y.order.map(c => [c, yTotal(ySheet(c)).total]));
  return y.order.map(c => {
    const p = yPred(c) || {}, hits = y.order.filter(o => o !== c && p[o] != null && Math.abs(p[o] - base[o]) <= tol);
    return { code: c, base: base[c], hits: hits.length, bonus: hits.length * per, total: base[c] + hits.length * per };
  }).sort((a, b) => b.total - a.total || b.base - a.base);
}
function yResultsHTML(y, me) {
  return `<div class="cards">${yResults(y).map((r, i) => `<div class="cardp ${i === 0 ? "top1" : ""}" style="${r.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}"><span class="rk">${i + 1}위</span><span class="nm">${esc(yName(r.code))}</span><span class="sc">${r.total}</span><span class="sub">기본 ${r.base} + 예측 ${r.hits}명</span></div>`).join("")}</div>`;
}
function yachtPlayerBind(code, st) {
  const y = Y(); if (!y) return;
  const t = y.turn, rr = () => { lastRenderKey = ""; renderPlayer(); };
  $app.onclick = e => {
    const el = e.target.closest("[data-ycard],[data-yjok],[data-yhold],[data-yset],[data-ycat],[data-ytake],[data-yitem],[data-yoei],[data-yoep],[data-yact]"); if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.ycard) { yLocal.card = d.ycard; if (!isJ(d.ycard)) yLocal.joker = null; return rr(); }
    if (d.yjok) { yLocal.joker = +d.yjok; return rr(); }
    if (d.yhold != null && t) { update(ref(db, "game/yacht/turn/held"), { [d.yhold]: !t.held[+d.yhold] }); return; }
    if (d.yset != null) { const i = +d.yset; yLocal.free[i] = yLocal.free[i] % 6 + 1; return rr(); }
    if (d.ycat) { yLocal.cat = d.ycat; return rr(); }
    if (d.yoei != null && yLocal.oe) { yLocal.oe.i = +d.yoei; return rr(); }
    if (d.yoep && yLocal.oe) { yLocal.oe.p = d.yoep; return rr(); }
    if (d.yitem && t && t.step === "roll" && t.code === code) {
      const it = (y.items || {})[code] || {};
      if (d.yitem === "re" && !t.extra && yItLeft(y, code, "re") > 0) update(ref(db, "game/yacht"), { "turn/extra": 1, [`items/${code}/re`]: (it.re || 0) + 1 });
      if (d.yitem === "oe" && !t.oe && yItLeft(y, code, "oe") > 0) { yLocal.oe = { i: t.free.findIndex((v, i) => !t.held[i]), p: null }; if (yLocal.oe.i < 0) yLocal.oe.i = null; return rr(); }
      if (d.yitem === "oex") { yLocal.oe = null; return rr(); }
      if (d.yitem === "oeok" && yLocal.oe && yLocal.oe.i != null && yLocal.oe.p && !t.oe && yItLeft(y, code, "oe") > 0) {
        update(ref(db, "game/yacht"), { "turn/oe": { i: yLocal.oe.i, p: yLocal.oe.p }, [`turn/held/${yLocal.oe.i}`]: false, [`items/${code}/oe`]: (it.oe || 0) + 1 }); yLocal.oe = null; return;
      }
      return;
    }
    if (d.ytake != null) { yLocal.take = +d.ytake; return rr(); }
    if (d.yact === "take" && t && t.step === "take" && t.code === code && yLocal.take != null) {
      const v = t.offer.vals[yLocal.take];
      update(ref(db, "game/yacht"), { "turn/a": { v, from: t.offer.from }, "turn/offer": null, "turn/step": "card", "last/passed": v });
      return;
    }
    const a = d.yact;
    if (a === "card" && t && t.step === "card" && t.code === code && yLocal.card) {
      const v = isJ(yLocal.card) ? yLocal.joker : +yLocal.card[0]; if (!v) return;
      update(ref(db, "game/yacht"), { "turn/b": { v, card: yLocal.card }, "turn/step": "roll", [`used/${code}/${yLocal.card}`]: y.round });
    }
    if (a === "roll" && t && t.rolls < yMaxR(y, t)) update(ref(db, "game/yacht/turn"), { free: t.free.map((v, i) => t.held[i] && v ? v : t.oe && t.oe.i === i ? rollPar(t.oe.p) : rollD()), rolls: t.rolls + 1 });
    if (a === "keep" && t && t.rolls) update(ref(db, "game/yacht/turn"), { step: "score" });
    if (a === "phys" && t && yLocal.free.every(Boolean)) update(ref(db, "game/yacht/turn"), { free: [...yLocal.free], step: "score" });
    if (a === "score" && t && t.step === "score" && yLocal.cat) {
      const c = YCATS.find(x => x[0] === yLocal.cat); if (!c || ySheet(code)[c[0]] != null) return;
      set(ref(db, `responses/${st.id}/sheet_${code}/${c[0]}`), c[2](yDice(t)));
      yachtAdvance(y);
    }
    if (a === "pred") {
      const vals = {}; let ok = true;
      document.querySelectorAll("[data-ypred]").forEach(i => { const v = i.value.trim(); if (v === "" || isNaN(+v)) ok = false; else vals[i.dataset.ypred] = Math.round(+v); });
      if (!ok) { el.textContent = "모든 사람의 점수를 입력하세요"; return; }
      set(ref(db, `responses/${st.id}/pred_${code}`), vals);
    }
  };
  document.querySelectorAll("[data-ypred]").forEach(i => i.oninput = () => { yLocal.pred[i.dataset.ypred] = i.value; });
}
function yachtScreenHTML(st) {
  const y = Y(); if (!y) return `<div class="big">비밀 요트다이스</div><div class="mid">준비 중</div>`;
  const players = `<div class="ypl">${y.order.map(c => { const used = Object.entries(y.used?.[c] || {}).filter(([card]) => !(y.settings.reveal === "end" && y.turn && y.turn.code === c && y.turn.b && y.turn.b.card === card));
    return `<div class="cardp ${y.turn?.code === c ? "on" : ""}"><span class="nm">${esc(yName(c))}</span><span class="sub">낸 카드 ${used.map(([card]) => yCardLabel(card)).join(" ") || "-"}</span><span class="sub">아이템 남음 · +1굴림 ${yItLeft(y, c, "re")} · 홀짝 ${yItLeft(y, c, "oe")}</span></div>`; }).join("")}</div>`;
  if (y.phase === "play" && y.turn) {
    const l = y.last;
    return `<div class="big">${y.round} / ${y.settings.rounds} 라운드 · ${esc(yName(y.turn.code))} 차례</div>${yDiceRow(y, null)}
      ${l && l.to ? (l.passed == null ? `<div class="mid">${esc(yName(l.to))}님이 ${esc(yName(l.code))}님의 주사위 <b style="color:var(--amber)">${(l.dice || []).join(" · ")}</b> 중에서 고르는 중</div>` : `<div class="mid">${esc(yName(l.to))}님이 ${esc(yName(l.code))}님의 주사위 중 <b style="color:var(--amber)">${l.passed}</b>을(를) 가져갔어요 <span class="muted">(${(l.dice || []).join(" · ")})</span></div>`) : ""}
      ${y.rorders ? `<div class="ymeta">이번 라운드 순서: ${yTurnOrder(y).map(c => `<span style="${c === y.turn.code ? "color:var(--amber);font-weight:900" : ""}">${esc(yName(c))}</span>`).join(" → ")}</div>` : ""}${players}`;
  }
  if (y.phase === "mid") return `<div class="big">중간 순위 · ${y.settings.mid}라운드 종료</div><div class="mid">점수는 비공개 · 순위만 공개</div>${yMidHTML(y, null)}`;
  if (y.phase === "predict") {
    const n = y.order.filter(c => yPred(c)).length;
    return `<div class="big">점수 예측 시간</div><div class="mid">다른 사람의 최종 점수를 맞혀보세요 · ±${y.settings.tol}점 안이면 정답 · 1명당 +${y.settings.bonusPer}점</div><div class="mid">${n} / ${y.order.length} 제출</div>
      <div class="cards subm">${y.order.map(c => `<div class="cardp ${yPred(c) ? "on" : ""}"><span class="nm">${esc(yName(c))}</span></div>`).join("")}</div>`;
  }
  return `<div class="big">비밀 요트다이스 최종 순위</div>${yResultsHTML(y, null)}`;
}
// 진행자: 전체 점수표(진행자만 봄) + 진행 버튼
function yachtHostHTML(st) {
  const y = Y(); if (!y) return `<div class="muted">비밀 요트다이스 상태가 없어요. 무대 시작에서 다시 적용하세요.</div>`;
  const t = y.turn;
  const status = y.phase === "play" && t ? `${y.round}/${y.settings.rounds} 라운드 · ${esc(yName(t.code))} 차례 · ${{ take: "가져올 주사위 고르는 중", card: "카드 고르는 중", roll: y.settings.digital ? "주사위 굴리는 중" : "실물 주사위 굴리는 중", score: "족보 고르는 중" }[t.step]}${t.extra ? " · 1회 더 굴리기 사용" : ""}${t.oe ? ` · ${t.oe.i + 1}번 굴림 주사위 = ${yOeLabel(t.oe)}` : ""}` : y.phase === "mid" ? `${y.settings.mid}라운드 종료 · 중간 순위 공개 중` : y.phase === "predict" ? `점수 예측 중 (${y.order.filter(c => yPred(c)).length}/${y.order.length} 제출)` : "최종 결과 공개됨";
  const head = `<tr><th></th>${y.order.map(c => `<th>${esc(yName(c))}</th>`).join("")}</tr>`;
  const rows = YCATS.map(([k, label]) => `<tr><td>${label}</td>${y.order.map(c => `<td>${ySheet(c)[k] ?? ""}</td>`).join("")}</tr>`).join("");
  const tots = y.order.map(c => yTotal(ySheet(c)));
  const res = y.phase !== "play" ? Object.fromEntries(yResults(y).map(r => [r.code, r])) : null;
  const dIn = (v, attrs) => `<input ${/class=/.test(attrs) ? "" : `class="ydin" `}inputmode="numeric" maxlength="1" value="${v >= 1 && v <= 6 ? v : ""}" ${attrs}>`;
  let phys = "";
  if (y.phase === "play" && t && !y.settings.digital && t.step === "roll") {
    const d = yDraftFor(t), live = yLive(), ok = d.free.every(v => v >= 1 && v <= 6);
    const dirty = d.free.some((v, i) => (v || 0) !== ((t.free || [])[i] || 0)) || d.held.some((h, i) => !!h !== !!(t.held || [])[i]);
    const cell = (inp, lab, btn) => `<div class="ydcell">${inp}${btn || `<span class="ydlab">${lab}</span>`}</div>`;
    phys = `<div class="yhin">
      <div class="row" style="justify-content:space-between;margin-bottom:8px"><b class="small">실물 주사위 입력</b>
        <label class="row small" style="flex-wrap:nowrap;gap:6px"><input type="checkbox" id="yLive" ${live ? "checked" : ""} style="width:auto"> 입력 즉시 반영</label></div>
      <div class="row" style="flex-wrap:nowrap;gap:8px;align-items:flex-start">
        ${cell(dIn(t.a?.v, `disabled`), "가져온 주사위")}${cell(dIn(t.b?.v, `disabled`), "카드")}<span class="muted" style="align-self:center;margin-top:-22px">+</span>
        ${d.free.map((v, i) => cell(dIn(v, `data-yfree="${i}" class="ydin ${d.held[i] ? "held" : ""}"`), "", `<button class="ydhold ${d.held[i] ? "on" : ""}" data-yheld="${i}">${d.held[i] ? "고정됨" : "고정"}</button>`)).join("")}
      </div>
      <div class="row" style="margin-top:8px">
        ${live ? "" : `<button class="sm ${dirty ? "amber" : "ghost"}" data-yhost="papply">${dirty ? "적용 (아직 안 보임)" : "적용됨"}</button>`}
        <button class="sm blue" data-yhost="phys" ${ok ? "" : "disabled"}>최종 결과로 확정</button>
        <span class="muted small">굴림 ${t.rolls || 0} / ${yMaxR(y, t)}${t.oe ? ` · ${t.oe.i + 1}번은 ${yOeLabel(t.oe)} (${t.oe.p === "odd" ? "1·3·5" : "2·4·6"})` : ""} · 고정: 다시 굴리지 않고 남겨둔 주사위</span></div></div>`;
  }
  return `<div class="ymeta" style="text-align:left">${status}</div>${phys}
    <div class="row" style="margin:6px 0">${y.phase === "play" ? `<button class="sm ghost" data-yhost="redo">이번 차례 처음부터</button><button class="sm ghost" data-yhost="predict">바로 예측 단계로</button>` : ""}${y.phase === "mid" ? `<button class="sm blue" data-yhost="resume">이어서 진행</button>` : ""}${y.phase === "predict" ? `<button class="sm blue" data-yhost="done">최종 결과 공개</button>` : ""}${y.phase === "done" ? `<button class="sm ghost" data-yhost="predict">예측 단계로 되돌리기</button>` : ""}</div>
    <div style="overflow:auto"><table class="ytable">${head}${rows}
      <tr class="s"><td>보너스</td>${tots.map(x => `<td>${x.up}/63 ${x.bonus ? "+35" : ""}</td>`).join("")}</tr>
      <tr class="s"><td>기본 합계</td>${tots.map(x => `<td>${x.total}</td>`).join("")}</tr>
      ${res ? `<tr class="s"><td>예측 보너스</td>${y.order.map(c => `<td>${res[c].hits}명 +${res[c].bonus}</td>`).join("")}</tr><tr class="s"><td>최종</td>${y.order.map(c => `<td><b>${res[c].total}</b></td>`).join("")}</tr>` : ""}
    </table></div>`;
}
function yachtHostAction(act) {
  const y = Y(); if (!y) return;
  if (act === "redo" && y.turn) {
    const t = y.turn, u = { turn: yNewTurn(t.code, t.a, t.a ? null : t.offer) }, it = (y.items || {})[t.code] || {};
    if (t.b) u[`used/${t.code}/${t.b.card}`] = null;
    if (t.extra) u[`items/${t.code}/re`] = Math.max(0, (it.re || 0) - 1);
    if (t.oe) u[`items/${t.code}/oe`] = Math.max(0, (it.oe || 0) - 1);
    const st = stage();
    update(ref(db, "game/yacht"), u); logAct(`요트: ${yName(t.code)} 차례 처음부터 (${st.title || ""})`);
  }
  if (act === "phys") yApplyDraft(true);
  if (act === "papply") yApplyDraft(false);
  if (act === "resume") { update(ref(db, "game/yacht"), { phase: "play" }); logAct("요트: 중간 순위 공개 후 이어서 진행"); }
  if (act === "predict") { update(ref(db, "game/yacht"), { phase: "predict", turn: null }); logAct("요트: 예측 단계"); }
  if (act === "done") { update(ref(db, "game"), { "yacht/phase": "done", "stage/revealed": true, screen: "stage" }); logAct("요트: 최종 결과 공개"); }
}
let yOrder = [];
// 진행자 실물 주사위 입력 초안 (적용을 눌러야 모니터·플레이어에 보임)
let yDraft = { key: null, free: [0, 0, 0], held: [false, false, false] };
const yDraftFor = t => { const k = `${t.code}:${t.b?.card || ""}:${t.a?.v || ""}`; if (yDraft.key !== k) yDraft = { key: k, free: [...(t.free || [0, 0, 0])], held: [...(t.held || [false, false, false])] }; return yDraft; };
const yLive = () => { try { return localStorage.getItem("bb_ylive") === "1"; } catch { return false; } };
function yApplyDraft(final) {
  const y = Y(), t = y && y.turn; if (!t || t.step !== "roll") return;
  const d = yDraftFor(t), free = d.free.map(v => v >= 1 && v <= 6 ? v : 0);
  if (final && !free.every(Boolean)) return;
  const changed = free.some((v, i) => v !== (t.free || [])[i]);
  const u = { free, held: [...d.held], rolls: (t.rolls || 0) + (changed && free.some(Boolean) ? 1 : 0) };
  if (final) u.step = "score";
  update(ref(db, "game/yacht/turn"), u);
  if (final) logAct(`요트: ${yName(t.code)} 주사위 ${[t.a?.v, t.b?.v, ...free].join(" ")} 확정`);
}
function drawYOrder() {
  const box = document.getElementById("yOrder"); if (!box) return;
  box.innerHTML = playersArr().map(p => { const i = yOrder.indexOf(p.code); return `<button class="sm ${i >= 0 ? "blue" : "ghost"}" data-yord="${p.code}">${i >= 0 ? i + 1 + ". " : ""}${esc(p.name)}</button>`; }).join("");
}

// =================================================================
// 그림 대결 (양자택일 ⑦ 순위 도장깨기)
// 상태: game/duel · 그림: responses/{무대}/d{n}_{코드} · 투표: responses/{무대}/v{n}_{코드}
// 투표 화면의 그림은 A/B로 표시(누가 그렸는지 숨김)
// rank = 지금 순위(1위부터). 대결은 rank[k](방어) vs rank[k+1](도전).
// 이긴 사람이 rank[k]에 앉아 바로 위(k-1)와 다시 대결, 진 사람은 k+2위로 확정
// =================================================================
const D = () => S.game.duel || null;
const dName = c => S.players[c]?.name || c;
const dPair = d => [d.rank[d.k], d.rank[d.k + 1]]; // [방어, 도전]
const dSides = d => { const p = dPair(d); return d.swap ? [p[1], p[0]] : p; }; // 투표 화면의 1번/2번 (이름 없이 무작위 배치)
const dKey = d => stage().id + ":" + d.n;
const dNo = d => (d.log || []).length + 1;
const dImg = (d, c) => resp()[`d${d.n}_${c}`];
const dVote = (d, c) => resp()[`v${d.n}_${c}`];
const dVoters = d => { const p = dPair(d); return playersArr().map(x => x.code).filter(c => !p.includes(c)); };
function dTally(d) { const p = dPair(d), t = { [p[0]]: 0, [p[1]]: 0 }; let n = 0; dVoters(d).forEach(c => { const v = dVote(d, c); if (v && t[v.pick] != null) { t[v.pick]++; n++; } }); return { t, n }; }
// 세부 단계: count(카운트다운) → draw → over(시간 끝) / vote → over
const dSub = d => d.phase === "draw" ? (now() < d.startAt ? "count" : now() < d.drawEnd ? "draw" : "over") : d.phase === "vote" ? (now() < d.voteEnd ? "vote" : "over") : d.phase;
let dOrd = [], dsel = { key: null, pick: null }, dDraft = { n: null, v: "" }, dAuto = "", lastDuelScr = "", lastDuelHost = "";
function duelInit(rank, s) {
  const start = Math.min(rank.length, Math.max(2, Math.round(s.start) || rank.length));
  const fixed = {}; rank.forEach((c, i) => { if (i >= start) fixed[c] = i + 1; }); // 시작 순위 아래는 그대로 확정
  return { rank, k: start - 2, n: 1, phase: "ready", prompts: s.prompts, pi: 0, drawSec: s.drawSec, voteSec: s.voteSec, anon: s.anon !== false, fixed, log: [] };
}
function duelKeyFor(code) {
  const d = D(); if (!d) return "none";
  if (d.phase === "done") return JSON.stringify([d.phase, d.rank, d.fixed]);
  const [a, b] = dPair(d), res = d.phase === "result" ? dTally(d) : null;
  return JSON.stringify([d.phase, dSub(d), d.n, d.k, d.rank, d.fixed, d.prompt, d.winner, d.swap, !!dImg(d, a), !!dImg(d, b), dVote(d, code)?.pick || null, res]);
}
const duelDrawing = code => { const d = D(), cv = document.getElementById("dcv"); return !!(d && cv && d.phase === "draw" && dSub(d) === "draw" && cv.dataset.dk === dKey(d) && !dImg(d, code)); };
function dRankHTML(d) {
  const done = d.phase === "done", cur = done ? [] : dPair(d), fx = d.fixed || {};
  return `<div class="cards dlad">${d.rank.map((c, i) => { const f = fx[c], on = cur.includes(c);
    if (done) return `<div class="cardp ${i < 2 ? "on" : ""}"><span class="sub">${i + 1}위${i < 2 ? " · 결승 직행" : ""}</span><span class="nm">${esc(dName(c))}</span></div>`;
    return `<div class="cardp ${f ? "fix" : on ? "on" : ""}"><span class="sub">${i + 1}위${f ? " 확정" : on ? (c === cur[1] ? " · 도전" : " · 방어") : ""}</span><span class="nm">${esc(dName(c))}</span></div>`; }).join("")}</div>`;
}
const dAB = i => `<span class="k k${i}">${"AB"[i]}</span>`;
const dAnon = d => d.anon !== false; // 투표 중 그린 사람 숨기기 (기본 켬)
const dImgHTML = (d, c) => { const im = dImg(d, c); return im ? `<img src="${im.img}" alt="">` : `<span class="dnone">그림 없음</span>`; };
function duelPlayerHTML(code) {
  const d = D(); if (!d) return `<div class="q">그림 대결</div><div class="wait-msg">준비 중</div>`;
  const myRank = d.rank.indexOf(code) + 1;
  if (d.phase === "done") return `<div class="q">도장깨기 끝</div>${myRank ? `<div class="done-msg">최종 ${myRank}위</div>` : ""}${dRankHTML(d)}`;
  const [def, ch] = dPair(d), drawer = code === def || code === ch, sub = dSub(d), fx = (d.fixed || {})[code];
  const role = drawer ? `<div class="drole draw">그리기 · vs ${esc(dName(code === def ? ch : def))}</div>` : `<div class="drole vote">투표하기</div>`;
  const info = `<div class="muted small" style="text-align:center">대결 #${dNo(d)} · ${esc(dName(def))} vs ${esc(dName(ch))}${myRank ? ` · 나는 지금 ${myRank}위${fx ? " 확정" : ""}` : ""}</div>`;
  const pr = d.prompt ? `<div class="q">제시어 · ${esc(d.prompt)}</div>` : "";
  let b = "";
  if (d.phase === "ready") b = drawer ? `<div class="q">곧 그림 대결이에요</div><div class="wait-msg">제시어는 시작과 함께 공개돼요</div>` : `<div class="q">${esc(dName(def))} vs ${esc(dName(ch))}</div><div class="wait-msg">두 사람이 그리고 나면 더 잘 그린 그림에 투표해요</div>`;
  else if (d.phase === "draw") {
    if (sub === "count") b = `<div class="countdown" data-dcount="${d.startAt}"></div>`;
    else if (drawer) {
      const mine = dImg(d, code);
      b = mine ? `${pr}<div class="done-msg">제출 완료</div><div class="canvas-wrap"><img src="${mine.img}" style="width:100%"></div>`
        : sub === "over" ? `${pr}<div class="done-msg" style="color:var(--red)">시간 종료</div>`
        : `${pr}<div class="timer" data-dend="${d.drawEnd}"></div><div class="canvas-wrap"><canvas id="dcv" width="600" height="600" data-dk="${dKey(d)}"></canvas></div><div class="row dbtns"><button class="ghost" id="dclr">지우기</button><button class="primary grow" id="dsend">제출</button></div>`;
    } else b = `${pr}<div class="timer" data-dend="${d.drawEnd}"></div><div class="wait-msg">두 사람이 그리는 중이에요</div>`;
  } else if (d.phase === "vote") {
    const mv = dVote(d, code), key = dKey(d);
    if (dsel.key !== key) dsel = { key, pick: null };
    const pick = mv ? mv.pick : dsel.pick, dis = drawer || mv || sub === "over";
    b = `${pr}<div class="timer" data-dend="${d.voteEnd}"></div><div class="dpair">${dSides(d).map((c, i) => `<button class="opt dopt ${!drawer && pick === c ? "sel" : ""}" data-dpick="${c}" ${dis ? "disabled" : ""}><span class="dhd">${dAB(i)}<span class="dlab">${dAnon(d) ? "익명" : esc(dName(c))}</span></span>${dImgHTML(d, c)}</button>`).join("")}</div>`
      + (drawer ? `<div class="wait-msg">다른 사람들이 투표하는 중이에요</div>` : mv ? `<div class="done-msg">투표 완료</div>` : sub === "over" ? `<div class="done-msg" style="color:var(--red)">시간 종료</div>`
        : `<button class="primary" id="dvote" ${dsel.pick ? "" : "disabled"}>${dsel.pick ? `${"AB"[dSides(d).indexOf(dsel.pick)]}에 투표` : "더 잘 그린 그림을 고르세요"}</button>`);
  } else if (d.phase === "result") {
    const { t } = dTally(d);
    b = `${pr}<div class="dpair">${dSides(d).map((c, i) => `<div class="opt dopt ${d.winner === c ? "win" : ""}"><span class="dhd">${dAB(i)}<span class="dlab">${esc(dName(c))} · ${t[c]}표</span></span>${dImgHTML(d, c)}</div>`).join("")}</div><div class="done-msg">${d.winner ? `${esc(dName(d.winner))} 승!` : "동점 · 진행자가 정해요"}</div>`;
  }
  return role + info + b;
}
function duelPlayerBind(code) {
  const cv = document.getElementById("dcv");
  if (cv) {
    const ctx = cv.getContext("2d"), reset = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); };
    reset();
    let on = false;
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener("pointerdown", e => { e.preventDefault(); on = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); });
    cv.addEventListener("pointermove", e => { if (!on) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.strokeStyle = "#111"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); });
    cv.addEventListener("pointerup", () => on = false);
    document.getElementById("dclr").onclick = reset;
    document.getElementById("dsend").onclick = () => duelSendDraw(code);
  }
  document.querySelectorAll("[data-dpick]").forEach(b => b.onclick = () => {
    if (b.disabled) return; dsel.pick = b.dataset.dpick;
    document.querySelectorAll("[data-dpick]").forEach(x => x.classList.toggle("sel", x === b));
    const v = document.getElementById("dvote"); if (v) { v.disabled = false; v.textContent = `${"AB"[[...document.querySelectorAll("[data-dpick]")].indexOf(b)]}에 투표`; }
  });
  const vb = document.getElementById("dvote"); if (vb) vb.onclick = () => duelSendVote(code);
}
function duelSendDraw(code) {
  const d = D(), cv = document.getElementById("dcv"); if (!d || !cv || cv.dataset.dk !== dKey(d)) return;
  runTransaction(ref(db, `responses/${stage().id}/d${d.n}_${code}`), cur => cur ? undefined : { img: canvasSnap(cv), by: code, at: serverTimestamp() });
}
function duelSendVote(code) {
  const d = D(); if (!d || dsel.key !== dKey(d) || !dsel.pick) return;
  runTransaction(ref(db, `responses/${stage().id}/v${d.n}_${code}`), cur => cur ? undefined : { pick: dsel.pick, by: code, at: serverTimestamp() });
}
function duelScreenHTML() {
  const d = D(); if (!d) return `<div class="big">그림 대결</div><div class="mid">준비 중</div>`;
  if (d.phase === "done") return `<div class="big">순위 도장깨기 · 최종 순위</div>${dRankHTML(d)}`;
  const [def, ch] = dPair(d), sub = dSub(d), { t, n } = dTally(d);
  const head = `<div class="big">순위 도장깨기 · 대결 #${dNo(d)}</div><div class="dvs"><span>${d.k + 1}위 <b>${esc(dName(def))}</b></span><i>VS</i><span><b>${esc(dName(ch))}</b> 도전</span></div>`;
  const pr = d.prompt ? `<div class="mid">제시어 <b style="color:var(--amber)">${esc(d.prompt)}</b></div>` : "";
  if (d.phase === "ready") return head + `<div class="mid">곧 시작해요</div>` + dRankHTML(d);
  if (d.phase === "draw") return head + (sub === "count" ? `<div class="countdown" data-dcount="${d.startAt}"></div>` : `${pr}<div class="timer" data-dend="${d.drawEnd}"></div><div class="mid">${[def, ch].map(c => `${esc(dName(c))} ${dImg(d, c) ? "제출 완료" : "그리는 중"}`).join(" · ")}</div>`) + dRankHTML(d);
  const res = d.phase === "result";
  return head + `${pr}${res ? "" : `<div class="mid">투표 ${n} / ${dVoters(d).length} · <span data-dend="${d.voteEnd}"></span>초</div>`}
    <div class="dpair big">${dSides(d).map((c, i) => `<div class="dside ${res && d.winner === c ? "win" : ""}"><div class="dhd">${dAB(i)}${res ? `<span class="dlab">${esc(dName(c))} · ${t[c]}표</span>` : `<span class="dlab">${dAnon(d) ? "익명" : esc(dName(c))}</span>`}</div>${dImgHTML(d, c)}</div>`).join("")}</div>
    ${res ? `<div class="mid" style="font-weight:900;color:var(--amber)">${d.winner ? `${esc(dName(d.winner))} 승!` : "동점 · 진행자가 정해요"}</div>` : ""}`;
}
function duelHostHTML() {
  const d = D(); if (!d) return `<div class="muted">그림 대결 상태가 없어요. 게임 시작에서 다시 적용하세요.</div>`;
  if (d.phase === "done") return `<div class="ymeta" style="text-align:left">도장깨기 끝 · 최종 순위</div>${dRankHTML(d)}`;
  const [def, ch] = dPair(d), sub = dSub(d), V = dVoters(d), { t, n } = dTally(d), pr = d.prompts || [];
  const head = `<div class="ymeta" style="text-align:left"><b>대결 #${dNo(d)}</b> · ${d.k + 1}위 ${esc(dName(def))} <span class="muted">방어</span> vs ${d.k + 2}위 ${esc(dName(ch))} <span class="muted">도전</span> · <span class="muted">${dAnon(d) ? "익명 투표" : "공개 투표"}</span></div>`;
  let b = "";
  if (d.phase === "ready") {
    const v = dDraft.n === d.n ? dDraft.v : (pr[d.pi || 0] || "");
    b = `<div class="row" style="flex-wrap:nowrap;margin-top:8px"><input class="grow" id="dPrompt" value="${esc(v)}" placeholder="제시어"><button class="sm blue" data-dhost="draw">그리기 시작</button></div>
      <label class="row small" style="margin-top:6px;flex-wrap:nowrap"><input type="checkbox" id="dAnon" ${dAnon(d) ? "checked" : ""} style="width:auto"> 투표할 때 그린 사람 숨기기 (A/B 순서도 섞어요)</label>
      <div class="muted small" style="margin-top:4px">${pr.length ? `제시어 목록 ${Math.min((d.pi || 0) + 1, pr.length)} / ${pr.length}번째 · 바꿔 써도 돼요` : "제시어를 입력하세요"} · 시작하면 ${LEAD / 1000}초 카운트다운 뒤 ${d.drawSec}초 동안 그려요</div>`;
  } else if (d.phase === "draw") {
    b = `<div style="margin-top:6px">제시어 <b>${esc(d.prompt)}</b> · ${sub === "count" ? "카운트다운" : sub === "draw" ? `그리는 중 <span data-dend="${d.drawEnd}"></span>초` : "시간 종료"} · ${[def, ch].map(c => `${esc(dName(c))} ${dImg(d, c) ? "제출 ✓" : "…"}`).join(" / ")}</div>
      <div class="row" style="margin-top:6px"><button class="sm blue" data-dhost="vote">투표 시작</button><span class="muted small">둘 다 내거나 시간이 끝나면 자동으로 투표로 넘어가요</span></div>`;
  } else {
    const res = d.phase === "result";
    b = `<div style="margin-top:6px">제시어 <b>${esc(d.prompt)}</b> · 투표 ${n} / ${V.length}${res ? "" : ` · <span data-dend="${d.voteEnd}"></span>초`}</div>
      <div class="dpair host">${dSides(d).map((c, i) => `<div class="dside ${res && d.winner === c ? "win" : ""}"><div class="dhd">${dAB(i)}<span class="dlab">${esc(dName(c))} · ${t[c]}표</span></div>${dImgHTML(d, c)}</div>`).join("")}</div>
      ${res ? `<div class="row" style="margin-top:6px">${d.winner ? `<b>${esc(dName(d.winner))} 승</b>` : `<b style="color:var(--red)">동점 · 승자를 정해주세요</b>`}<span class="muted small">승자 지정</span>${[def, ch].map(c => `<button class="sm ${d.winner === c ? "amber" : "ghost"}" data-dhost="win" data-arg="${c}">${esc(dName(c))}</button>`).join("")}<button class="sm blue" data-dhost="next" ${d.winner ? "" : "disabled"}>${d.k === 0 ? "최종 확정" : "다음 대결"}</button></div>`
        : `<div class="row" style="margin-top:6px"><button class="sm blue" data-dhost="result">결과 공개</button><span class="muted small">시간이 끝나면 자동으로 공개돼요 · 다 투표해도 기다려요</span></div>`}`;
  }
  return head + b + `<div class="row" style="margin:8px 0">${d.phase !== "ready" ? `<button class="sm ghost" data-dhost="redo">이번 대결 다시</button>` : ""}</div>` + dRankHTML(d);
}
// 단계 넘기기: 진행자 화면이 여러 개여도 한 번만 넘어가게 트랜잭션으로
const dAdvance = (from, n, fn) => runTransaction(ref(db, "game/duel"), cur => cur && cur.phase === from && cur.n === n ? fn(cur) : undefined);
function duelHostAction(act, arg) {
  const d = D(); if (!d || d.phase === "done") return;
  const [def, ch] = dPair(d);
  if (act === "draw" && d.phase === "ready") {
    const el = document.getElementById("dPrompt"), prompt = ((el && el.value) || (dDraft.n === d.n ? dDraft.v : "")).trim();
    if (!prompt) { if (el) el.focus(); return; }
    const at = now() + LEAD;
    dAdvance("ready", d.n, cur => ({ ...cur, phase: "draw", prompt, startAt: at, drawEnd: at + cur.drawSec * 1000, swap: cur.anon !== false && Math.random() < 0.5, winner: null })); // 익명일 때만 A/B 순서 섞기
    set(ref(db, "game/screen"), "stage");
    logAct(`그림 대결 #${dNo(d)}: ${dName(def)} vs ${dName(ch)} · 제시어 ${prompt}`);
  }
  if (act === "vote") dAdvance("draw", d.n, cur => ({ ...cur, phase: "vote", voteEnd: now() + cur.voteSec * 1000 }));
  if (act === "result") dAdvance("vote", d.n, cur => { const { t } = dTally(cur); return { ...cur, phase: "result", winner: t[ch] > t[def] ? ch : t[def] > t[ch] ? def : null }; });
  if (act === "win" && d.phase === "result" && (arg === def || arg === ch)) set(ref(db, "game/duel/winner"), arg);
  if (act === "redo") { update(ref(db, "game/duel"), { phase: "ready", n: d.n + 1, winner: null, prompt: null }); dDraft = { n: d.n + 1, v: d.prompt || "" }; logAct(`그림 대결 #${dNo(d)} 다시`); }
  if (act === "next" && d.phase === "result" && d.winner) {
    const { t } = dTally(d), w = d.winner, loser = w === ch ? def : ch;
    const rank = [...d.rank], fixed = { ...(d.fixed || {}) };
    if (w === ch) { rank[d.k] = ch; rank[d.k + 1] = def; }
    fixed[loser] = d.k + 2;
    const log = [...(d.log || []), { def, ch, prompt: d.prompt || "", vd: t[def], vc: t[ch], w }];
    const u = { rank, fixed, log, winner: null, prompt: null, n: d.n + 1, pi: (d.pi || 0) + 1 };
    if (d.k === 0) { fixed[w] = 1; u.phase = "done"; } else { u.k = d.k - 1; u.phase = "ready"; }
    dAdvance("result", d.n, () => ({ ...d, ...u }));
    logAct(`그림 대결: ${dName(w)} 승 (${t[def]}:${t[ch]}) · ${dName(loser)} ${d.k + 2}위 확정${d.k === 0 ? ` · ${dName(w)} 1위` : ""}`);
  }
}
function duelTick(r) {
  const d = D(); if (!d) return;
  document.querySelectorAll("[data-dend]").forEach(el => { const s = Math.max(0, Math.ceil((+el.dataset.dend - now()) / 1000)); el.textContent = s; el.classList.toggle("low", s <= 5); });
  document.querySelectorAll("[data-dcount]").forEach(el => { el.textContent = Math.max(1, Math.ceil((+el.dataset.dcount - now()) / 1000)); });
  if (d.phase === "done") return;
  const sub = dSub(d), [def, ch] = dPair(d);
  if (r === "play") {
    const code = localStorage.getItem("bb_code");
    if (code && S.players[code] && sub === "over") {
      const k = dKey(d) + ":" + d.phase;
      if (dAuto !== k) { // 시간이 끝나면 지금 상태 그대로 제출
        dAuto = k;
        if (d.phase === "draw" && (code === def || code === ch) && !dImg(d, code)) duelSendDraw(code);
        if (d.phase === "vote" && code !== def && code !== ch && !dVote(d, code)) duelSendVote(code);
      }
    }
    renderPlayer();
  }
  if (r === "screen") { const k = d.n + d.phase + sub; if (k !== lastDuelScr) { lastDuelScr = k; renderScreen(); } }
  if (r === "host") {
    const k = d.n + d.phase + sub; if (k !== lastDuelHost) { lastDuelHost = k; updateHost(); }
    if (d.phase === "draw" && sub !== "count" && ((dImg(d, def) && dImg(d, ch)) || now() >= d.drawEnd + 2000)) duelHostAction("vote");
    if (d.phase === "vote" && now() >= d.voteEnd + 2000) duelHostAction("result"); // 다 투표해도 시간 또는 진행자 버튼으로만 끝남
  }
}
function drawDOrder() {
  const box = document.getElementById("dOrder"); if (!box) return;
  box.innerHTML = playersArr().map(p => { const i = dOrd.indexOf(p.code); return `<button class="sm ${i >= 0 ? "blue" : "ghost"}" type="button" data-dord="${p.code}">${i >= 0 ? i + 1 + "위 " : ""}${esc(p.name)}</button>`; }).join("");
}

// 모든 선언이 끝난 뒤 시작
start();
