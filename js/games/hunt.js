"use strict";
// =================================================================
// 수식 보물찾기 (메인매치 2)
// - 숨겨 둔 숫자·기호 추첨권을 가져오면 진행자가 앱에서 뽑아 줌 (정해진 묶음에서 실제로 뽑음)
// - 조커는 실물 카드: 진행자가 보유 수를 올리고 내림. 아무 숫자(1~10)나 기호로 쓰고, 사용 카드 수에는 안 셈
// - 시간이 끝나면 각자 보유 카드로 수식을 만들어 제출
// - 순위: 100과의 차이(작을수록) → 카드 점수 = 사용한 카드 − 남긴 카드(클수록) → 먼저 제출
// - 휴대폰 수식 결과 미리보기는 진행자가 켜고 끔 (preview)
// 상태: game/hunt, 제출: responses/{무대}/{코드}
// =================================================================
const HN = Array.from({ length: 10 }, (_, i) => "n" + (i + 1));          // 숫자 카드 n1~n10
const HO = ["oa", "os", "om", "od"];                                      // 기호 카드 + − × ÷
const HLAB = { oa: "+", os: "−", om: "×", od: "÷" };
const hLab = k => k === "J" ? "조커" : k[0] === "n" ? k.slice(1) : HLAB[k];
const hIsNum = k => k[0] === "n";
const HU = () => S.game.hunt || null;
const hName = c => S.players[c]?.name || c;
const hHand = (h, c) => (h && h.hands && h.hands[c]) || {};
const hCount = (hand, withJ) => Object.entries(hand).reduce((s, [k, v]) => s + (k === "J" && !withJ ? 0 : v || 0), 0);
const hCodes = () => playersArr().map(p => p.code);

function huntInit(cfg) {
  const deck = {};
  HN.forEach(k => { deck[k] = cfg.num; });
  HO.forEach(k => { deck[k] = cfg.ops[k] || 0; });
  return { deck, start: { ...deck }, hands: {}, phase: "hunt", showRemain: !!cfg.showRemain, preview: cfg.preview !== false, last: null, log: [] };
}

// 수식 계산: tok = ["n7","om","J:n3","oa",...] / 곱셈·나눗셈 먼저, 최종 결과는 소수 넷째 자리까지 반올림
const hTokVal = t => t.startsWith("J:") ? t.slice(2) : t;
function hEval(tok) {
  if (!tok.length) return { ok: false, msg: "카드를 눌러 수식을 만드세요" };
  const v = tok.map(hTokVal);
  if (!hIsNum(v[0]) || !hIsNum(v[v.length - 1])) return { ok: false, msg: "숫자로 끝나야 해요" };
  let acc = 0, term = +v[0].slice(1);
  for (let i = 1; i < v.length; i += 2) {
    const op = v[i], n = +v[i + 1].slice(1);
    if (op === "oa") { acc += term; term = n; }
    else if (op === "os") { acc += term; term = -n; }
    else if (op === "om") term *= n;
    else term /= n;
  }
  return { ok: true, v: Math.round((acc + term) * 1e4) / 1e4 };  // 최종 결과는 소수 넷째 자리까지(반올림)
}
const hExprStr = tok => tok.map(t => t.startsWith("J:") ? `<span class="hj">${hLab(t.slice(2))}</span>` : esc(hLab(t))).join(" ");

// 제출 기록 점수
function hScore(tok, hand) {
  const e = hEval(tok); if (!e.ok) return null;
  const used = tok.filter(t => !t.startsWith("J:")).length;
  const left = hCount(hand, false) - used;
  return { v: e.v, d: Math.round(Math.abs(e.v - 100) * 1e4) / 1e4, used, left, cs: used - left };
}
// 기진출자: 참여는 하지만 순위에 기록하지 않음 (카드 점수의 절반을 칩으로)
const hEx = c => !!(((HU() || {}).ex || {})[c]);
function hRanking() {
  const R = resp();
  const list = hCodes().map(c => ({ code: c, r: R[c] || null, ex: hEx(c) })).sort((a, b) => {
    if (a.ex !== b.ex) return a.ex ? 1 : -1;
    if (!a.r && !b.r) return 0; if (!a.r) return 1; if (!b.r) return -1;
    return a.r.d - b.r.d || ((b.r.used - b.r.left) - (a.r.used - a.r.left)) || (a.r.at || 0) - (b.r.at || 0);
  });
  let n = 0; list.forEach(x => { x.rank = x.ex ? null : ++n; });
  return list;
}
const hChipHalf = r => r ? (r.used - r.left) / 2 : null;
const hRankHTML = me => `<div class="cards hrank">${hRanking().map(x => `<div class="cardp ${x.rank === 1 && x.r ? "top1" : ""}" style="${x.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}${x.ex ? ";opacity:.7" : ""}">
  <span class="rk">${x.ex ? "기진출" : x.r ? x.rank + "위" : "-"}</span><span class="nm">${esc(hName(x.code))}</span>${x.r ? `<span class="sc">${x.r.v}</span><span class="sub hx">${hExprStr(x.r.tok || [])}</span><span class="sub">차이 ${x.r.d} · 카드 점수 ${x.r.used - x.r.left} (사용 ${x.r.used} − 남김 ${x.r.left})</span>${x.ex ? `<span class="sub">순위 미기록 · 칩 ${hChipHalf(x.r)}개</span>` : ""}` : `<span class="sub">${x.ex ? "기진출 · " : ""}미제출</span>`}</div>`).join("")}</div>`;

// 보유 카드 칩
function hHandHTML(hand, used, attr) {
  const keys = [...HN, ...HO, "J"].filter(k => (hand[k] || 0) > 0);
  if (!keys.length) return `<div class="muted" style="text-align:center">아직 카드가 없어요</div>`;
  return `<div class="hhand">${keys.map(k => { const n = hand[k] - ((used && used[k]) || 0);
    return `<button class="hcard ${hIsNum(k) ? "num" : k === "J" ? "jk" : "op"}" ${attr ? `${attr}="${k}"` : ""} ${attr && n <= 0 ? "disabled" : ""}><b>${esc(hLab(k))}</b>${hand[k] > 1 || used ? `<i>${used ? n : "×" + hand[k]}</i>` : ""}</button>`; }).join("")}</div>`;
}

// ---------- 플레이어 ----------
let hLocal = { sid: null, tok: [], jpick: false };
function huntPlayerKey(code) { const h = HU(); return JSON.stringify([h && h.phase, h && h.preview, hHand(h, code), resp()[code] || null, hLocal.tok, hLocal.jpick, h && h.last && h.last.at]); }
function huntPlayerHTML(code) {
  const h = HU(), st = stage(); if (!h) return `<div class="q">보물찾기 준비 중</div>`;
  if (hLocal.sid !== st.id) hLocal = { sid: st.id, tok: [], jpick: false };
  const hand = hHand(h, code), mine = resp()[code];
  const timer = st.timerEnd ? `<div class="timer" data-timer></div>` : "";
  const mineLast = h.last && (h.last.items || []).find(x => x.code === code);
  if (h.phase === "hunt") return `<div class="q">수식 보물찾기</div>${timer}
    <div class="ymeta">추첨권을 찾아 진행자에게 가져가면 카드를 뽑아 줘요. 추첨권 · 조커는 넘겨줄 수 있고, 뽑은 카드는 못 넘겨요</div>
    ${mineLast ? `<div class="hnew">방금 뽑음 · ${mineLast.cards.map(k => `<b>${esc(hLab(k))}</b>`).join(" ")}</div>` : ""}
    <div class="hsec">내 카드 <span class="muted small">${hCount(hand, false)}장${hand.J ? ` + 조커 ${hand.J}장` : ""}</span></div>${hHandHTML(hand)}`;
  if (h.phase === "done") return `<div class="q">결과</div>${hRankHTML(code)}`;
  // 제출 단계: 한 번 제출하면 바꿀 수 없음 (진행자가 제출 취소를 해 주면 다시 만들 수 있음)
  if (mine) return `<div class="q">수식 제출 완료</div>${timer}
    <div class="hexpr">${hExprStr(mine.tok || [])}</div>
    <div class="hval">${h.preview !== false ? `= <b>${mine.v}</b> <span class="muted small">· 100과 차이 ${mine.d} · ` : `<span class="muted small">`}카드 점수 ${mine.used - mine.left} (사용 ${mine.used} − 남김 ${mine.left})</span></div>
    <div class="done-msg">제출한 수식은 바꿀 수 없어요. 결과 발표를 기다려 주세요</div>`;
  // 제출 단계: 수식 만들기
  const used = {}; hLocal.tok.forEach(t => { const k = t.startsWith("J:") ? "J" : t; used[k] = (used[k] || 0) + 1; });
  const wantNum = hLocal.tok.length % 2 === 0, e = hEval(hLocal.tok);
  const sc = hScore(hLocal.tok, hand), pv = h.preview !== false;
  return `<div class="q">수식을 만들어 제출하세요</div>${timer}
    <div class="hexpr">${hLocal.tok.length ? hExprStr(hLocal.tok) : `<span class="muted">${wantNum ? "숫자" : "기호"} 카드를 누르세요</span>`}</div>
    <div class="hval">${e.ok ? (pv ? `= <b>${e.v}</b> <span class="muted small">· 100과 차이 ${Math.round(Math.abs(e.v - 100) * 1e4) / 1e4} · 카드 점수 ${sc.cs} (사용 ${sc.used} − 남김 ${sc.left})</span>` : `<span class="muted small">결과 미리보기 꺼짐 · 카드 점수 ${sc.cs} (사용 ${sc.used} − 남김 ${sc.left})</span>`) : `<span class="muted small">${e.msg}</span>`}</div>
    ${hLocal.jpick ? `<div class="ymeta">지금은 <b>${wantNum ? "숫자" : "기호"}</b> 자리예요. 조커를 어떤 ${wantNum ? "숫자" : "기호"}로 쓸까요?</div><div class="hhand">${(wantNum ? HN : HO).map(k => `<button class="hcard ${wantNum ? "num" : "op"}" data-hj="${k}"><b>${esc(hLab(k))}</b></button>`).join("")}</div><button class="ghost sm" data-hact="jx">취소</button>`
      : `<div class="ymeta small">다음에 낼 카드: <b>${wantNum ? "숫자" : "기호"}</b></div>${hHandHTML(hand, used, "data-hcard")}`}
    <div class="row" style="flex-wrap:nowrap;justify-content:center"><button class="ghost sm" data-hact="back" ${hLocal.tok.length ? "" : "disabled"}>하나 지우기</button><button class="ghost sm" data-hact="clear" ${hLocal.tok.length ? "" : "disabled"}>처음부터</button></div>
    <div class="ymeta small">숫자와 기호가 번갈아 놓여요. 조커는 그 자리에 맞는 숫자나 기호로 쓸 수 있어요</div>
    <button class="primary" data-hact="submit" ${e.ok ? "" : "disabled"}>제출 (한 번만 가능)</button>`;
}
function huntPlayerBind(code, st) {
  const rr = () => { lastRenderKey = ""; renderPlayer(); };
  $app.onclick = ev => {
    const el = ev.target.closest("[data-hcard],[data-hj],[data-hact]"); if (!el || el.disabled) return;
    const h = HU(); if (!h || h.phase !== "submit") return;
    const hand = hHand(h, code), wantNum = hLocal.tok.length % 2 === 0, d = el.dataset;
    if (d.hcard) {
      const k = d.hcard;
      if (k === "J") { hLocal.jpick = true; return rr(); }
      if (hIsNum(k) !== wantNum) return;
      hLocal.tok.push(k); return rr();
    }
    if (d.hj) { if (hIsNum(d.hj) === wantNum) hLocal.tok.push("J:" + d.hj); hLocal.jpick = false; return rr(); }
    if (d.hact === "jx") { hLocal.jpick = false; return rr(); }
    if (d.hact === "back") { hLocal.tok.pop(); return rr(); }
    if (d.hact === "clear") { hLocal.tok = []; return rr(); }
    if (d.hact === "submit") {
      if (resp()[code]) return;
      if (!confirm("이 수식으로 제출할까요? 제출하면 바꿀 수 없어요.")) return;
      // 보유 카드 안에서만 썼는지 다시 확인
      const cnt = {}; hLocal.tok.forEach(t => { const k = t.startsWith("J:") ? "J" : t; cnt[k] = (cnt[k] || 0) + 1; });
      if (Object.entries(cnt).some(([k, n]) => n > (hand[k] || 0))) { hLocal.tok = []; return rr(); }
      const s = hScore(hLocal.tok, hand); if (!s) return;
      set(ref(db, `responses/${st.id}/${code}`), { tok: hLocal.tok.slice(), ...s, at: serverTimestamp() });
      if (navigator.vibrate) navigator.vibrate(30);
    }
  };
}

// ---------- 모니터 ----------
function huntScreenHTML(st) {
  const h = HU(); if (!h) return `<div class="big">수식 보물찾기</div><div class="mid">준비 중</div>`;
  const timer = st.timerEnd ? `<div class="timer" data-timer></div>` : "";
  if (h.phase === "done") return `<div class="big">수식 보물찾기 · 최종 순위</div>${hRankHTML(null)}`;
  if (h.phase === "submit") {
    const R = resp(), n = hCodes().filter(c => R[c]).length;
    return `<div class="big">수식 제출 시간</div>${timer}<div class="mid">${n} / ${hCodes().length} 제출</div>
      <div class="cards subm">${hCodes().map(c => `<div class="cardp ${R[c] ? "on" : ""}"><span class="nm">${esc(hName(c))}</span></div>`).join("")}</div>`;
  }
  const last = h.last, logs = (h.log || []).slice(-8).reverse();
  return `<div class="big">수식 보물찾기</div>${timer}
    ${last ? `<div class="hlast">${(last.items || []).map(x => `<div><span class="hln">${esc(hName(x.code))}</span>${x.cards.map(k => `<span class="hcard big ${hIsNum(k) ? "num" : "op"}"><b>${esc(hLab(k))}</b></span>`).join("")}</div>`).join("")}</div>` : `<div class="mid">추첨권을 찾아 진행자에게 가져오세요</div>`}
    ${logs.length > 1 ? `<div class="hlog">${logs.slice(1).map(x => `<span>${esc(hName(x.code))} ${x.cards.map(hLab).join(" ")}</span>`).join("")}</div>` : ""}
    ${h.showRemain ? hRemainHTML(h) : ""}`;
}
const hRemainHTML = h => `<div class="hremain">${[...HN, ...HO].map(k => `<span class="${(h.deck[k] || 0) ? "" : "zero"}"><b>${esc(hLab(k))}</b> ${h.deck[k] || 0}</span>`).join("")}</div>`;

// ---------- 진행자 ----------
let hHost = { sel: null, kind: "num", n: 1, buy: "even" };  // 뽑을 사람은 한 명만, 뽑고 나면 선택 해제
function huntHostHTML(st) {
  const h = HU(); if (!h) return `<div class="muted">보물찾기 상태가 없어요. 무대 시작에서 다시 적용하세요.</div>`;
  const R = resp(), codes = hCodes();
  const remN = HN.reduce((s, k) => s + (h.deck[k] || 0), 0), remO = HO.reduce((s, k) => s + (h.deck[k] || 0), 0);
  const phaseTxt = { hunt: "수색 · 뽑기 중", submit: "수식 제출 중", done: "결과 공개됨" }[h.phase];
  return `<div class="ymeta" style="text-align:left">${phaseTxt} · 남은 묶음 숫자 ${remN}장 · 기호 ${remO}장</div>
    <div class="row" style="margin:6px 0">
      ${h.phase === "hunt" ? `<button class="sm blue" data-hhost="submit">수식 제출 시작</button>` : ""}
      ${h.phase === "submit" ? `<button class="sm ghost" data-hhost="hunt">뽑기로 되돌리기</button><button class="sm blue" data-hhost="done">결과 공개</button>` : ""}
      ${h.phase === "done" ? `<button class="sm ghost" data-hhost="submit">제출 단계로 되돌리기</button>` : ""}
      <label class="row small" style="margin-left:auto"><input type="checkbox" data-hhost="remain" ${h.showRemain ? "checked" : ""} style="width:auto"> 모니터에 남은 묶음 표시</label>
      <label class="row small"><input type="checkbox" data-hhost="preview" ${h.preview !== false ? "checked" : ""} style="width:auto"> 휴대폰 수식 결과 미리보기</label>
    </div>
    ${h.phase === "hunt" ? `<div class="hform">
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button class="sm ${hHost.kind === "num" ? "amber" : "ghost"}" data-hkind="num">숫자 추첨권</button><button class="sm ${hHost.kind === "op" ? "amber" : "ghost"}" data-hkind="op">기호 추첨권</button>
        <input type="number" id="hN" data-hkeep min="1" max="10" value="${hHost.n}" style="width:70px"> 장씩
        <button class="sm blue" data-hhost="draw" ${hHost.sel && S.players[hHost.sel] ? "" : "disabled"}>${hHost.sel && S.players[hHost.sel] ? `${esc(hName(hHost.sel))} 뽑기` : "아래 표에서 사람을 고르세요"}</button>
        <button class="sm ghost" data-hhost="undo" ${h.last ? "" : "disabled"}>마지막 뽑기 취소</button>
      </div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px">
        <span class="small muted">칩 구매 뽑기</span>
        <select id="hBuy" data-hkeep onchange="hHost.buy=this.value" style="width:auto;padding:6px 8px">${Object.entries(HBUY).map(([k, b]) => `<option value="${k}" ${hHost.buy === k ? "selected" : ""}>${b.name} · 칩 ${b.chip}개</option>`).join("")}</select>
        <button class="sm amber" data-hhost="buy" ${hHost.sel && S.players[hHost.sel] ? "" : "disabled"}>${hHost.sel && S.players[hHost.sel] ? `${esc(hName(hHost.sel))} 구매 뽑기` : "구매 뽑기"}</button>
        <span class="small muted">칩을 받은 뒤 누르세요 · 더미와 상관없이 같은 확률로 1장</span>
      </div></div>` : ""}
    ${huntTable(h)}`;
}
// 진행자 표: 행을 누르면 뽑을 사람으로 선택, 헤더를 누르면 정렬
const hSort = { k: "rank", d: 1 };
function huntTable(h) {
  const rows = hRanking().map(({ code: c, r, ex, rank }, i) => { const hand = hHand(h, c);
    return { c, r, ex, hand, rank: ex ? 900 + i : rank, name: hName(c), num: HN.reduce((s, k) => s + (hand[k] || 0), 0), op: HO.reduce((s, k) => s + (hand[k] || 0), 0), J: hand.J || 0 }; });
  const v = x => ({ rank: x.rank, name: x.name, num: x.num, op: x.op, all: x.num + x.op, J: x.J, d: x.r ? x.r.d : Infinity })[hSort.k];
  rows.sort((a, b) => { const p = v(a), q = v(b); const c = typeof p === "string" ? p.localeCompare(q, "ko") : (p === q ? 0 : p > q ? 1 : -1); return hSort.d * c || a.rank - b.rank; });
  const th = (k, l, cls = "") => `<th class="sortable ${cls} ${hSort.k === k ? "on" : ""}" data-hsort="${k}">${l}<span class="arr">${hSort.k === k ? (hSort.d > 0 ? "▲" : "▼") : ""}</span></th>`;
  const pick = h.phase === "hunt";
  return `<div class="scroll"><table class="ptable htab2"><thead><tr>${pick ? "<th></th>" : ""}${th("rank", "순위", "num")}${th("name", "이름")}${th("num", "숫자", "num")}${th("op", "기호", "num")}${th("all", "합계", "num")}<th>보유 카드</th>${th("J", "조커", "num")}${th("d", "제출")}<th>기진출</th></tr></thead><tbody>
    ${rows.map(x => `<tr class="${pick ? "pick" : ""} ${pick && hHost.sel === x.c ? "sel" : ""}" ${pick ? `data-hsel="${x.c}"` : ""}>${pick ? `<td><span class="radio ${hHost.sel === x.c ? "on" : ""}"></span></td>` : ""}<td class="num muted">${x.ex ? "기진출" : x.r ? x.rank : "-"}</td><td class="nm">${esc(x.name)}</td><td class="num">${x.num}</td><td class="num">${x.op}</td><td class="num"><b>${x.num + x.op}</b></td>
      <td class="hx">${[...HN, ...HO].filter(k => x.hand[k]).map(k => `${esc(hLab(k))}${x.hand[k] > 1 ? "×" + x.hand[k] : ""}`).join(" ") || "-"}</td>
      <td class="num"><span class="jk"><button class="sm ghost" data-hjk="${x.c}" data-d="-1" ${x.J ? "" : "disabled"}>−</button> ${x.J} <button class="sm ghost" data-hjk="${x.c}" data-d="1">+</button></span></td>
      <td>${x.r ? `${hExprStr(x.r.tok || [])} = <b>${x.r.v}</b><br><span class="muted small">차이 ${x.r.d} · 카드 점수 ${x.r.used - x.r.left} (사용 ${x.r.used} − 남김 ${x.r.left})</span>${x.ex ? `<br><span class="small" style="color:var(--amber)">칩 ${hChipHalf(x.r)}개 (카드 점수 ÷ 2)</span>` : ""} <button class="sm ghost" data-hunsub="${x.c}">제출 취소</button>` : "-"}</td>
      <td><button class="sm ${x.ex ? "amber" : "ghost"}" data-hex="${x.c}">${x.ex ? "기진출" : "일반"}</button></td></tr>`).join("")}
    </tbody></table></div>`;
}
function huntHostClick(e) {
  const t = e.target;
  const so = t.closest("[data-hsort]"); if (so) { const k = so.dataset.hsort; if (hSort.k === k) hSort.d = -hSort.d; else { hSort.k = k; hSort.d = ["num", "op", "all", "J"].includes(k) ? -1 : 1; } return rerender(); }
  const us = t.closest("[data-hunsub]"); if (us) { const c = us.dataset.hunsub; if (!confirm(`${hName(c)}님의 제출을 취소할까요? 다시 수식을 만들어 제출할 수 있게 돼요.`)) return; set(ref(db, `responses/${stage().id}/${c}`), null); logAct(`보물찾기: ${hName(c)} 제출 취소`); return; }
  const ex = t.closest("[data-hex]"); if (ex) { const c = ex.dataset.hex, v = !hEx(c); update(ref(db, "game/hunt/ex"), { [c]: v || null }); logAct(`보물찾기: ${hName(c)} ${v ? "기진출(순위 미기록)" : "일반 참가"}로 변경`); return; }
  if (t.closest("[data-hjk]") === null) { const s = t.closest("[data-hsel]"); if (s) { const c = s.dataset.hsel; hHost.sel = hHost.sel === c ? null : c; return rerender(); } }
  const k = t.closest("[data-hkind]"); if (k) { hHost.kind = k.dataset.hkind; return rerender(); }
  const j = t.closest("[data-hjk]"); if (j && !j.disabled) {
    const c = j.dataset.hjk, d = +j.dataset.d;
    runTransaction(ref(db, `game/hunt/hands/${c}/J`), v => Math.max(0, (v || 0) + d));
    logAct(`보물찾기: ${hName(c)} 조커 ${d > 0 ? "+1" : "−1"}`); return;
  }
  const b = t.closest("[data-hhost]"); if (!b || b.disabled) return;
  const a = b.dataset.hhost;
  if (a === "remain") { update(ref(db, "game/hunt"), { showRemain: b.checked }); return; }
  if (a === "preview") { update(ref(db, "game/hunt"), { preview: b.checked }); logAct(`보물찾기: 결과 미리보기 ${b.checked ? "켬" : "끔"}`); return; }
  if (a === "submit" || a === "hunt" || a === "done") {
    if (a === "done" && !confirm("결과를 공개할까요? 모니터와 휴대폰에 순위가 떠요")) return;
    update(ref(db, "game/hunt"), { phase: a }); logAct(`보물찾기: ${{ submit: "수식 제출 시작", hunt: "뽑기로 되돌림", done: "결과 공개" }[a]}`); return;
  }
  if (a === "draw") { if (!hHost.sel || !S.players[hHost.sel]) return; const who = hHost.sel; hHost.sel = null; hHost.n = Math.max(1, Math.min(10, +(document.getElementById("hN")?.value) || 1)); huntDraw([who], hHost.kind, hHost.n); rerender(); }
  if (a === "buy") { if (!hHost.sel || !S.players[hHost.sel]) return; const who = hHost.sel; hHost.buy = document.getElementById("hBuy")?.value || hHost.buy; hHost.sel = null; huntBuy(who, hHost.buy); rerender(); return; }
  if (a === "undo" && confirm("마지막 뽑기를 취소할까요? 뽑힌 카드는 묶음으로 돌아가요 (구매 뽑기는 카드만 회수돼요)")) huntUndo();
}
// 정해진 묶음에서 무작위로 뽑음 (트랜잭션으로 동시에 눌러도 안전)
function huntDraw(codes, kind, n) {
  if (!codes.length) return;
  const pool = kind === "num" ? HN : HO; let result = null;
  runTransaction(ref(db, "game/hunt"), h => {
    if (!h) return h;
    h.hands = h.hands || {}; const items = [];
    for (const c of codes) {
      const cards = [];
      for (let i = 0; i < n; i++) {
        const tot = pool.reduce((s, k) => s + (h.deck[k] || 0), 0); if (!tot) break;
        let r = Math.random() * tot, pick = pool[0];
        for (const k of pool) { r -= h.deck[k] || 0; if (r < 0) { pick = k; break; } }
        h.deck[pick]--; h.hands[c] = h.hands[c] || {}; h.hands[c][pick] = (h.hands[c][pick] || 0) + 1; cards.push(pick);
      }
      if (cards.length) items.push({ code: c, cards });
    }
    if (!items.length) return h;
    h.last = { items, at: Date.now() };
    h.log = [...(h.log || []), ...items.map(x => ({ code: x.code, cards: x.cards }))].slice(-40);
    result = items; return h;
  }).then(() => {
    if (result) logAct(`보물찾기 뽑기: ${result.map(x => `${hName(x.code)} ${x.cards.map(hLab).join(" ")}`).join(" / ")}`);
    else alert(`${kind === "num" ? "숫자" : "기호"} 묶음이 비었어요`);
  });
}
// 칩으로 사는 뽑기: 카드 더미와 무관하게 구성 카드가 같은 확률, 더미 수량은 그대로
const HBUY = {
  even: { name: "짝수 뽑기", chip: 1, pool: ["n2", "n4", "n6", "n8", "n10"] },
  odd: { name: "홀수 뽑기", chip: 1, pool: ["n1", "n3", "n5", "n7", "n9"] },
  as: { name: "덧셈 · 뺄셈 뽑기", chip: 2, pool: ["oa", "os"] },
  md: { name: "곱셈 · 나눗셈 뽑기", chip: 2, pool: ["om", "od"] },
};
function huntBuy(code, type) {
  const b = HBUY[type]; if (!b) return; let pick = null;
  runTransaction(ref(db, "game/hunt"), h => {
    if (!h) return h;
    pick = b.pool[Math.floor(Math.random() * b.pool.length)];
    h.hands = h.hands || {}; h.hands[code] = h.hands[code] || {}; h.hands[code][pick] = (h.hands[code][pick] || 0) + 1;
    const items = [{ code, cards: [pick] }];
    h.last = { items, at: Date.now(), buy: type };
    h.log = [...(h.log || []), { code, cards: [pick] }].slice(-40);
    return h;
  }).then(() => { if (pick) logAct(`보물찾기 구매 뽑기: ${hName(code)} ${b.name}(칩 ${b.chip}) → ${hLab(pick)}`); });
}
function huntUndo() {
  runTransaction(ref(db, "game/hunt"), h => {
    if (!h || !h.last) return h;
    for (const x of h.last.items || []) for (const k of x.cards) {
      if (!h.last.buy) h.deck[k] = (h.deck[k] || 0) + 1;
      if (h.hands && h.hands[x.code] && h.hands[x.code][k]) h.hands[x.code][k]--;
    }
    const nItems = (h.last.items || []).length; h.log = (h.log || []).slice(0, Math.max(0, (h.log || []).length - nItems));
    h.last = null; return h;
  }).then(() => logAct("보물찾기: 마지막 뽑기 취소"));
}
