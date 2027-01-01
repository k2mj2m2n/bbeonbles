"use strict";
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
  if (me.away) {
    if (lastRenderKey === "away" + me.name) return;
    lastRenderKey = "away" + me.name;
    $app.innerHTML = `<div style="min-height:80dvh;display:grid;place-items:center;text-align:center;padding:24px"><div><div class="brand" style="font-size:22px;margin-bottom:18px"><b>뻔</b>블스 플랜</div><div style="font-size:22px;font-weight:800;margin-bottom:8px">${esc(me.name)}</div><div class="muted">지금은 미참여 상태예요.<br>진행자가 참여로 바꾸면 다시 게임 화면이 열려요.</div></div></div>`;
    return;
  }
  rulesRender();
  const st = stage();
  const myKey = unitKey(st, code), myTeam = teamOf(code);
  const mine = resp()[myKey];
  const hideScore = S.game.hideScores;
  const key = JSON.stringify([(rulesCurrent() || {}).id, st.id, st.type, st.locked, st.revealed, !!mine, mine && mine.v, me.name, hideScore ? 0 : me.score, st.timerEnd, timeUp(st), phase(st), mine && mine.rows ? mine.rows.length : 0, myTeam && myTeam.name, myTeam && myTeam.color, st.teamMode, st.type === "flags" ? flagStep(st) : 0, st.type === "yacht" ? JSON.stringify([S.game.yacht, resp()["sheet_" + code], resp()["pred_" + code]]) : 0, st.type === "duel" ? duelKeyFor(code) : 0, st.type === "wordle" ? [wprac.on, wprac.i] : 0, st.type === "order" && osel.sid === st.id ? [osel.s.join(), ordPenLeft() > 0] : 0, st.type === "hunt" ? huntPlayerKey(code) : 0]);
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
  else if (st.type === "hunt") body = huntPlayerHTML(code);
  if (myKey !== code && st.type !== "idle" && st.type !== "yacht" && st.type !== "duel" && st.type !== "hunt") body = `<div class="teamnote">팀전 · ${esc(myTeam.name)} 대표로 한 명만 제출돼요${mine && mine.by && mine.by !== code ? ` · ${esc(S.players[mine.by]?.name || "")}님이 제출` : ""}</div>` + body;
  if (st.revealed && mine && st.type !== "draw" && st.type !== "timing" && st.type !== "wordle") body += `<div class="muted" style="text-align:center">결과가 모니터에 공개됐어요</div>`;

  $app.innerHTML = `<div class="player${st.type === "yacht" || st.type === "hunt" ? " yscroll" : ""}">
    <div class="p-head"><div class="grow"><div class="name">${esc(me.name)} ${tBadge(myTeam)}</div><div class="muted small">코드 ${esc(code)}</div></div><div class="row" style="flex-wrap:nowrap;gap:10px;align-items:center"><div class="score" id="myScore">${hideScore ? "" : (me.score || 0) + "점"}</div>${rulesCurrent() ? `<button class="rules-btn" data-rules>규칙 보기</button>` : ""}</div></div>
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
  if (st.type === "yacht") yachtPlayerBind(code, st); else if (st.type === "hunt") huntPlayerBind(code, st); else $app.onclick = null;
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
