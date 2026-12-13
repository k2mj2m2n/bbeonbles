"use strict";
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
