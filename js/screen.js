"use strict";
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

// 룰 영상 (유튜브). 같은 영상이면 다시 그리지 않아야 재생이 끊기지 않음
const VIDEOS = [
  ["puF7x4rxIpk", "오프닝"], ["gxmrBNScufw", "소개"], ["P10WbFvuwmw", "양자택일"],
  ["atMjIS8vhKc", "수식 보물찾기"], ["vQ177Yu4rno", "비밀 요트다이스"], ["76jvzGKmkBc", "명제게임"],
];
function renderScreen() {
  const st = stage(), mode = S.game.screen || "lobby", P = playersArr(), R = resp();
  if (mode === "video") {
    const v = S.game.video || {}, key = `${v.id}:${v.at || 0}`;
    const cur = document.getElementById("vidWrap");
    if (cur && cur.dataset.key === key) return;
    $app.innerHTML = v.id ? `<div class="vidfull" id="vidWrap" data-key="${esc(key)}"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3" title="룰 영상" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe></div>`
      : `<div class="screen"><div class="big" style="margin:auto 0">영상을 선택해 주세요</div></div>`;
    return;
  }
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
  } else if (mode === "timer") {
    body = `<div class="big">${esc(st.type === "idle" ? "대기" : st.title || TYPES[st.type])}</div><div class="clock" data-clock></div><div class="mid clockmsg" data-clockmsg hidden></div>`;
  } else if (mode === "score") {
    body = `<div class="big">점수판</div>${scoreBoardHTML()}`;
  } else if (mode === "message") {
    body = `<div class="big" style="margin:auto 0">${esc(S.game.message || "")}</div>`;
  } else if (mode === "stage" && st.type === "yacht") {
    body = yachtScreenHTML(st);
  } else if (mode === "stage" && st.type === "hunt") {
    body = huntScreenHTML(st);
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
