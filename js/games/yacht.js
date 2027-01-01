"use strict";
// =================================================================
// 비밀 요트다이스 (준결승 변형 룰)
// - 5개 중 1개: 직전 차례 플레이어의 최종 주사위 5개 중 내가 고른 것 / 1개: 내가 낸 숫자 카드 → 두 개는 고정
// - 나머지 3개만 굴림(기본 2번). 아이템: 1회 더 굴리기, 홀짝 주사위(굴림 주사위 1개를 홀 1·3·5 / 짝 2·4·6 중에서만 나오게)
// - 정해 둔 라운드가 끝나면 중간 순위와 점수 공개. 실물 주사위를 쓰면 결과만 입력
// - 족보 기입은 본인 폰에서 비공개, 같은 족보 중복 기입 불가
// - 마지막에 점수 맞히기: 다른 사람의 최종 족보 점수를 예측 → 오차 3점 이내 +5, 정확히 +10
// - 결승 미진출자(관전자)도 네 명의 점수를 예측 → 오차 3점 이내로 맞힌 수만큼 커피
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
// 기입 성공: 숫자 칸은 같은 눈 3개 이상(= 눈 × 3 이상), 나머지 족보는 0점이 아니면 성공
const ySuccKeys = sheet => YCATS.filter(([k]) => { const v = sheet[k]; if (v == null) return false; return YUPPER.includes(k) ? v >= 3 * +k[1] : v > 0; }).map(c => c[0]);
const yCatName = k => { const c = YCATS.find(x => x[0] === k); return c ? (YUPPER.includes(k) ? `${c[1]}` : c[1]) : k; };
// 예측은 "k4,ch,..." 문자열로 저장 (빈 문자열 = 하나도 성공 못 했다고 예측)
const yPredSet = (p, c) => (p && typeof p[c] === "string" ? p[c].split(",").filter(Boolean) : null);
function yTotal(sheet) {
  const up = YUPPER.reduce((s, k) => s + (sheet[k] || 0), 0), bonus = up >= 63 ? 35 : 0;
  const low = YCATS.filter(c => !YUPPER.includes(c[0])).reduce((s, c) => s + (sheet[c[0]] || 0), 0);
  return { up, bonus, low, total: up + bonus + low };
}
const YCARDS = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b", "5a", "5b", "6a", "6b", "J"];
const isJ = c => !!c && c[0] === "J";
const yCardLabel = c => isJ(c) ? "조커" : c[0];
const Y = () => S.game.yacht || null;
const ySheet = code => resp()["sheet_" + code] || {};
const yPred = code => resp()["pred_" + code] || null;
// 점수 맞히기 설정 (옛 상태와 호환되게 기본값)
const yPS = y => ({ tol: y.settings.predTol ?? 3, near: y.settings.predNear ?? 5, exact: y.settings.predExact ?? 10 });
const yPredVal = (p, c) => { const v = p && p[c]; return v === "" || v == null || isNaN(+v) ? null : +v; };
const yPredPts = (y, guess, actual) => { const s = yPS(y); if (guess == null) return 0; const d = Math.abs(guess - actual); return d === 0 ? s.exact : d <= s.tol ? s.near : 0; };
const yWatchers = y => playersArr().map(p => p.code).filter(c => !(y.order || []).includes(c));
const yName = c => S.players[c]?.name || c;
const rollD = () => 1 + Math.floor(Math.random() * 6);
const yDice = t => [t.a?.v ?? null, t.b?.v ?? null, ...(t.free || [null, null, null])];
const yNewTurn = (code, a, offer) => ({ code, a: a || null, offer: offer || null, b: null, free: [0, 0, 0], held: [false, false, false], rolls: 0, extra: 0, oe: null, fl: null, step: offer ? "take" : "card" });
const yMaxR = (y, t) => (y.settings.rolls || 3) + (t && t.extra ? 1 : 0);
const YIT = { re: "itRe", oe: "itOe", fl: "itFl" };
const YIT_DEF = { re: 1, oe: 2, fl: 1 };
// 기본 장수 + 칩으로 추가 구매한 장수 − 사용한 장수
const yItBuy = (y, code, k) => (((y.buy || {})[code] || {})[k]) || 0;
const yItLeft = (y, code, k) => Math.max(0, (y.settings[YIT[k]] ?? YIT_DEF[k]) + yItBuy(y, code, k) - ((((y.items || {})[code] || {})[k]) || 0));
// 카드 주사위 완전 비공개: 차례가 끝나도 안 보이고, 다음 사람 후보에서도 빠짐
// 카드 주사위는 항상 완전 비공개 (룰 확정). 옛 설정값과 상관없이 적용
const ySecret = y => true;
// 아이템(홀짝·뒤집기) 고르는 중이면 굴리기·확정을 막음
const yItemBusy = () => !!(yLocal.oe || yLocal.fl);
const rollPar = p => (p === "odd" ? [1, 3, 5] : [2, 4, 6])[Math.floor(Math.random() * 3)];
const yOeLabel = oe => oe ? (oe.p === "odd" ? "홀 주사위" : "짝 주사위") : "";
// 중간·최종 순위 (점수 동점은 같은 순위)
function yRanks(y) {
  const t = Object.fromEntries(y.order.map(c => [c, yTotal(ySheet(c)).total]));
  const o = y.order.slice().sort((a, b) => t[b] - t[a]);
  return o.map(c => ({ code: c, total: t[c], rank: 1 + o.filter(x => t[x] > t[c]).length }));
}
const yMidHTML = (y, me) => `<div class="cards">${yRanks(y).map(r => `<div class="cardp ${r.rank === 1 ? "top1" : ""}" style="${r.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}"><span class="rk">${r.rank}위</span><span class="nm">${esc(yName(r.code))}</span><span class="sc">${r.total}</span></div>`).join("")}</div>`;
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
// 기입할 때 쓰는 주사위 5개: 조커는 마지막에 고른 숫자로 (안 골랐으면 null)
const yScoreDice = t => { if (t.b && isJ(t.b.card) && !t.b.v) { if (!yLocal.joker) return null; const d = yDice(t); d[1] = yLocal.joker; return d; } return yDice(t); };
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
  const vals = ySecret(y) ? dice.filter((_, i) => i !== 1) : dice;
  const u = { ti, round, last: { code: t.code, dice: vals, passed: null, to } };
  if (done) { u.phase = "predict"; u.turn = null; }
  else { u.turn = yNewTurn(to, null, { vals, from: t.code }); if (round > y.round && y.settings.mid && y.round === y.settings.mid) u.phase = "mid"; }
  update(ref(db, "game/yacht"), u);
}
// 공개 주사위 줄 (모니터·플레이어 공통). 카드 주사위는 '턴 종료 후 공개' 설정이면 ?로 가림
function yDiceRow(y, viewer) {
  const t = y.turn; if (!t) return "";
  const hideB = (ySecret(y) || y.settings.reveal === "end") && viewer !== t.code;
  const free = t.rolls > 0 || !y.settings.digital || (t.step !== "card" && t.step !== "roll" && t.step !== "take") ? t.free : [0, 0, 0];
  const cells = [[t.a?.v, t.a?.from ? `${esc(yName(t.a.from))}에게서 가져옴` : t.offer ? `${esc(yName(t.offer.from))} 주사위에서 고르는 중` : "첫 주사위"], [t.b ? (hideB || !t.b.v ? "?" : t.b.v) : 0, t.b ? (hideB ? "카드 (비공개)" : isJ(t.b.card) ? (t.b.v ? `조커 → ${t.b.v}` : "조커 (숫자는 마지막에)") : `카드 ${yCardLabel(t.b.card)}`) : "카드 대기"],
    ...free.map((v, i) => [v, t.fl && t.fl.i === i ? `뒤집음 ${t.fl.from}→${t.fl.to}` : t.oe && t.oe.i === i ? yOeLabel(t.oe) : t.held?.[i] ? "고정" : "굴림", t.held?.[i] && v ? "held" : "", (t.oe && t.oe.i === i) || (t.fl && t.fl.i === i)])];
  const used = [t.extra ? "1회 더 굴리기" : "", t.oe ? yOeLabel(t.oe) : "", t.fl ? "주사위 뒤집기" : ""].filter(Boolean);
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
  const re = yItLeft(y, code, "re"), oe = yItLeft(y, code, "oe"), fl = yItLeft(y, code, "fl"), maxR = yMaxR(y, t);
  if (!active) return `<div class="ymeta small">남은 아이템 · 1회 더 굴리기 ${re}장 · 홀짝 주사위 ${oe}장 · 주사위 뒤집기 ${fl}장</div>`;
  if (yLocal.fl) return `<div class="yitems"><div class="ymeta">뒤집을 굴림 주사위를 고르세요 (반대편 눈으로 바뀌어요 · 1↔6 2↔5 3↔4)</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap">${t.free.map((v, i) => v ? `<button class="sm ${yLocal.fl.i === i ? "amber" : "ghost"}" data-yfli="${i}">${i + 1}번 ${v}→${7 - v}</button>` : "").join("")}</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="sm ghost" data-yitem="flx">취소</button><button class="sm blue" data-yitem="flok" ${yLocal.fl.i != null ? "" : "disabled"}>뒤집기</button></div></div>`;
  if (yLocal.oe) {
    const free = t.free.map((v, i) => i).filter(i => !t.held[i]);
    return `<div class="yitems"><div class="ymeta">홀짝 주사위로 바꿀 굴림 주사위를 누르고 홀 · 짝을 고르세요</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap">${free.map(i => `<button class="sm ${yLocal.oe.i === i ? "amber" : "ghost"}" data-yoei="${i}">${i + 1}번 주사위</button>`).join("")}</div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="sm ${yLocal.oe.p === "odd" ? "amber" : "ghost"}" data-yoep="odd">홀 (1·3·5)</button><button class="sm ${yLocal.oe.p === "even" ? "amber" : "ghost"}" data-yoep="even">짝 (2·4·6)</button></div>
      <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="sm ghost" data-yitem="oex">취소</button><button class="sm blue" data-yitem="oeok" ${yLocal.oe.i != null && yLocal.oe.p ? "" : "disabled"}>홀짝 주사위 사용</button></div></div>`;
  }
  return `<div class="yitems row" style="justify-content:center;flex-wrap:nowrap">
    <button class="sm ${t.extra || re <= 0 || !t.rolls ? "ghost" : "amber"}" data-yitem="re" ${t.extra || re <= 0 || !t.rolls ? "disabled" : ""}>+1 굴리기 ${re}장</button>
    <button class="sm ${t.oe || oe <= 0 || !t.rolls || t.rolls >= maxR ? "ghost" : "amber"}" data-yitem="oe" ${t.oe || oe <= 0 || !t.rolls || t.rolls >= maxR ? "disabled" : ""}>홀짝 ${oe}장</button>
    <button class="sm ${t.fl || fl <= 0 || !t.rolls ? "ghost" : "amber"}" data-yitem="fl" ${t.fl || fl <= 0 || !t.rolls ? "disabled" : ""}>뒤집기 ${fl}장</button></div>`;
}
function yHandHTML(y, code, selectable) {
  const hand = yHand(y, code);
  // 같은 숫자 카드는 한 장으로 묶고 남은 장수를 뱃지로 표시 (수식 보물찾기와 같은 방식)
  const groups = []; hand.forEach(c => { const k = yCardLabel(c), g = groups.find(x => x.k === k); if (g) g.ids.push(c); else groups.push({ k, ids: [c] }); });
  return `<div class="ymeta">${selectable ? "낼 카드를 고르세요" : "남은 카드"}</div><div class="yhand">${groups.map(g => { const on = g.ids.includes(yLocal.card);
    return `<button class="ycard ${isJ(g.ids[0]) ? "jk" : ""} ${on ? "sel" : ""}" ${selectable ? `data-ycard="${on ? yLocal.card : g.ids[0]}"` : "disabled"}>${g.k}${g.ids.length > 1 ? `<i>×${g.ids.length}</i>` : ""}</button>`; }).join("") || `<span class="muted small">없음</span>`}</div>`;
}
function yachtPlayerHTML(code) {
  const y = Y(); if (!y) return `<div class="q">비밀 요트다이스 준비 중</div>`;
  const inGame = (y.order || []).includes(code), t = y.turn;
  const tk = t ? `${y.round}-${y.ti}` : y.phase;
  if (yLocal.turnKey !== tk) yLocal = { ...yLocal, turnKey: tk, card: null, joker: null, free: [0, 0, 0], cat: null, take: null, oe: null, fl: null };
  if (y.phase === "mid") return `<div class="q">중간 순위 · ${y.settings.mid}라운드 종료</div><div class="ymeta">지금까지의 순위와 점수예요</div>${inGame ? yMidHTML(y, code) : yMidHTML(y, null)}<div class="wait-msg">진행자가 이어서 진행하면 다시 시작해요</div>${inGame ? ySheetHTML(code, null) : ""}`;
  if (y.phase === "play" && t) {
    const mine = t.code === code;
    let h = `<div class="ymeta">${y.round} / ${y.settings.rounds} 라운드 · <b>${esc(yName(t.code))}</b> 차례</div>${yDiceRow(y, code)}`;
    if (!inGame) return h + `<div class="wait-msg">관전 중</div>`;
    if (mine && t.step === "take") {
      h += `<div class="ymeta">${esc(yName(t.offer.from))}님의 최종 주사위 중 가져올 1개를 고르세요</div><div class="ydice">${t.offer.vals.map((v, i) => `<div class="ycell">${dieHTML(v, yLocal.take === i ? "held" : "", `data-ytake="${i}"`)}</div>`).join("")}</div>
        <button class="primary" data-yact="take" ${yLocal.take != null ? "" : "disabled"}>이 주사위 가져오기</button>`;
    } else if (mine && t.step === "card") {
      h += yHandHTML(y, code, true);
      if (isJ(yLocal.card)) h += `<div class="ymeta">조커: 숫자는 주사위를 다 굴린 뒤 족보를 기입하기 전에 정해요</div>`;
      const ok = !!yLocal.card;
      h += `<button class="primary" data-yact="card" ${ok ? "" : "disabled"}>이 카드 내기 (바꿀 수 없어요)</button>`;
    } else if (mine && t.step === "roll" && y.settings.digital) {
      h += `<div class="ymeta">굴릴 주사위 3개 · 눌러서 고정/해제</div><div class="ydice three">${t.free.map((v, i) => `<div class="ycell">${dieHTML(v, t.held[i] ? "held" : "", t.rolls ? `data-yhold="${i}"` : "")}<span>${t.held[i] ? "고정" : ""}</span></div>`).join("")}</div>
        <div class="row" style="flex-wrap:nowrap">${t.rolls < yMaxR(y, t) ? `<button class="primary grow" data-yact="roll" ${yItemBusy() ? "disabled" : ""}>굴리기 (${t.rolls}/${yMaxR(y, t)})</button>` : ""}${t.rolls ? `<button class="blue grow" data-yact="keep" ${yItemBusy() ? "disabled" : ""}>이 주사위로 확정</button>` : ""}</div>${yItemBusy() ? `<div class="ymeta">아이템을 사용하거나 취소하면 굴리기 · 확정을 할 수 있어요</div>` : ""}${yItemsHTML(y, t, code, true)}`;
    } else if (mine && t.step === "roll") {
      h += `<div class="wait-msg">실물 주사위를 굴리세요 · 진행자가 결과를 입력하면 여기에 바로 보여요</div>${yItemsHTML(y, t, code, true)}`;
    } else if (mine && t.step === "score") {
      const c = YCATS.find(x => x[0] === yLocal.cat), jk = t.b && isJ(t.b.card), dice = yScoreDice(t);
      if (jk) h += `<div class="ymeta">조커 숫자를 고르세요 (기록하면 바꿀 수 없어요)</div><div class="yhand">${[1, 2, 3, 4, 5, 6].map(v => `<button class="ycard ${yLocal.joker === v ? "sel" : ""}" data-yjok="${v}">${v}</button>`).join("")}</div>`;
      h += `<div class="ymeta">기입할 족보를 고르세요 (나만 보여요)</div>`;
      h += `<button class="primary" data-yact="score" ${c && dice ? "" : "disabled"}>${jk && !dice ? "조커 숫자 먼저 선택" : c ? `${c[1]}에 ${c[2](dice)}점 기록` : "족보 선택"}</button>`;
      return h + ySheetHTML(code, dice, yLocal.cat);
    } else if (!mine) {
      h += `<div class="wait-msg">${esc(yName(t.code))}님 차례예요</div>`;
    }
    if (y.rorders) h += `<div class="ymeta small">이번 라운드 순서: ${yTurnOrder(y).map(c => esc(yName(c))).join(" → ")}</div>`;
    return h + ySheetHTML(code, null) + (mine && t.step === "card" ? "" : yHandHTML(y, code, false)) + (mine && t.step === "roll" ? "" : yItemsHTML(y, t, code, false));
  }
  if (y.phase === "predict") {
    const ps = yPS(y), targets = inGame ? y.order.filter(c => c !== code) : y.order.slice(), mine = yPred(code);
    const head = inGame ? `<div class="ymeta">다른 플레이어의 최종 족보 점수를 예측하세요 · 오차 ${ps.tol}점 이내 +${ps.near}점 · 정확히 맞히면 +${ps.exact}점</div>`
      : `<div class="ymeta">결승 플레이어 네 명의 최종 점수를 예측하세요 · 오차 ${ps.tol}점 이내로 맞힌 수만큼 커피를 드려요</div>`;
    if (mine) return `<div class="q">점수 맞히기</div><div class="done-msg">제출 완료</div>${inGame ? `<div class="ymeta">내 점수 ${yTotal(ySheet(code)).total}점</div>` : ""}<div class="ymeta">${targets.map(c => `${esc(yName(c))} ${yPredVal(mine, c) ?? "-"}점`).join(" · ")}</div>`;
    return `<div class="q">점수 맞히기</div>${head}
      <div class="ypred" id="ypred">${targets.map(c => `<label class="ypp ypnum"><span class="ypn">${esc(yName(c))}</span><input type="number" inputmode="numeric" min="0" max="400" placeholder="예상 점수" data-ypv="${c}" value="${yLocal.pred[c] ?? ""}"></label>`).join("")}</div>
      <button class="primary" data-yact="pred">예측 제출</button>`;
  }
  return `<div class="q">비밀 요트다이스 결과</div>${yResultsHTML(y, code)}`;
}
function yResults(y) {
  const base = Object.fromEntries(y.order.map(c => [c, yTotal(ySheet(c)).total]));
  return y.order.map(c => {
    const p = yPred(c) || {}, det = y.order.filter(o => o !== c).map(o => ({ o, g: yPredVal(p, o), pts: yPredPts(y, yPredVal(p, o), base[o]) }));
    const bonus = det.reduce((a, x) => a + x.pts, 0);
    return { code: c, base: base[c], bonus, total: base[c] + bonus, det };
  }).sort((a, b) => b.total - a.total || b.base - a.base);
}
// 관전자 점수 맞히기: 오차 범위 안으로 맞힌 수 = 커피 수
function yWatchResults(y) {
  const tol = yPS(y).tol, base = Object.fromEntries(y.order.map(c => [c, yTotal(ySheet(c)).total]));
  return yWatchers(y).map(c => { const p = yPred(c); if (!p) return null; const hits = y.order.filter(o => { const g = yPredVal(p, o); return g != null && Math.abs(g - base[o]) <= tol; }).length; return { code: c, hits }; }).filter(Boolean).sort((a, b) => b.hits - a.hits);
}
function yResultsHTML(y, me) {
  const w = yWatchResults(y);
  return `<div class="cards">${yResults(y).map((r, i) => `<div class="cardp ${i === 0 ? "top1" : ""}" style="${r.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}"><span class="rk">${i + 1}위</span><span class="nm">${esc(yName(r.code))}</span><span class="sc">${r.total}</span><span class="sub">족보 ${r.base} + 점수 맞히기 ${r.bonus}</span><span class="sub">${r.det.map(x => `${esc(yName(x.o))} ${x.g ?? "-"}${x.pts ? ` (+${x.pts})` : ""}`).join(" · ")}</span></div>`).join("")}</div>
    ${w.length ? `<div class="ymeta" style="margin-top:10px"><b>관전자 점수 맞히기</b> · 오차 ${yPS(y).tol}점 이내로 맞힌 수만큼 커피</div><div class="cards">${w.map(x => `<div class="cardp ${x.hits ? "on" : ""}" style="${x.code === me ? "box-shadow:inset 0 0 0 2px var(--amber)" : ""}"><span class="nm">${esc(yName(x.code))}</span><span class="sc">☕ ${x.hits}</span></div>`).join("")}</div>` : ""}`;
}
function yachtPlayerBind(code, st) {
  const y = Y(); if (!y) return;
  const t = y.turn, rr = () => { lastRenderKey = ""; renderPlayer(); };
  $app.oninput = e => { const i = e.target.closest("[data-ypv]"); if (i) yLocal.pred[i.dataset.ypv] = i.value; };
  $app.onclick = e => {
    const el = e.target.closest("[data-yps],[data-ycard],[data-yjok],[data-yhold],[data-yset],[data-ycat],[data-ytake],[data-yitem],[data-yoei],[data-yoep],[data-yfli],[data-yact]"); if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.ycard) { yLocal.card = d.ycard; if (!isJ(d.ycard)) yLocal.joker = null; return rr(); }
    if (d.yjok) { yLocal.joker = +d.yjok; return rr(); }
    if (d.yhold != null && t) { update(ref(db, "game/yacht/turn/held"), { [d.yhold]: !t.held[+d.yhold] }); return; }
    if (d.yset != null) { const i = +d.yset; yLocal.free[i] = yLocal.free[i] % 6 + 1; return rr(); }
    if (d.ycat) { yLocal.cat = d.ycat; return rr(); }
    if (d.yoei != null && yLocal.oe) { yLocal.oe.i = +d.yoei; return rr(); }
    if (d.yfli != null && yLocal.fl) { yLocal.fl.i = +d.yfli; return rr(); }
    if (d.yoep && yLocal.oe) { yLocal.oe.p = d.yoep; return rr(); }
    if (d.yitem && t && t.step === "roll" && t.code === code) {
      const it = (y.items || {})[code] || {};
      if (d.yitem === "re" && !t.extra && t.rolls && yItLeft(y, code, "re") > 0) update(ref(db, "game/yacht"), { "turn/extra": 1, [`items/${code}/re`]: (it.re || 0) + 1 });
      if (d.yitem === "oe" && !t.oe && t.rolls && t.rolls < yMaxR(y, t) && yItLeft(y, code, "oe") > 0) { yLocal.fl = null; yLocal.oe = { i: t.free.findIndex((v, i) => !t.held[i]), p: null }; if (yLocal.oe.i < 0) yLocal.oe.i = null; return rr(); }
      if (d.yitem === "oex") { yLocal.oe = null; return rr(); }
      if (d.yitem === "fl" && !t.fl && t.rolls && yItLeft(y, code, "fl") > 0) { yLocal.oe = null; yLocal.fl = { i: null }; return rr(); }
      if (d.yitem === "flx") { yLocal.fl = null; return rr(); }
      if (d.yitem === "flok" && yLocal.fl && yLocal.fl.i != null && !t.fl && yItLeft(y, code, "fl") > 0) {
        const i = yLocal.fl.i, v = t.free[i]; yLocal.fl = null; if (!v) return rr();
        update(ref(db, "game/yacht"), { [`turn/free/${i}`]: 7 - v, "turn/fl": { i, from: v, to: 7 - v }, [`items/${code}/fl`]: (it.fl || 0) + 1 }); return;
      }
      if (d.yitem === "oeok" && yLocal.oe && yLocal.oe.i != null && yLocal.oe.p && !t.oe && yItLeft(y, code, "oe") > 0) {
        const { i, p } = yLocal.oe; yLocal.oe = null;
        update(ref(db, "game/yacht"), { "turn/oe": { i, p }, [`turn/held/${i}`]: false, [`items/${code}/oe`]: (it.oe || 0) + 1 }); return rr();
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
      const b = isJ(yLocal.card) ? { card: yLocal.card, v: 0 } : { card: yLocal.card, v: +yLocal.card[0] };
      update(ref(db, "game/yacht"), { "turn/b": b, "turn/step": "roll", [`used/${code}/${yLocal.card}`]: y.round });
    }
    if ((a === "roll" || a === "keep") && yItemBusy()) return;
    if (a === "roll" && t && t.rolls < yMaxR(y, t)) update(ref(db, "game/yacht/turn"), { free: t.free.map((v, i) => t.held[i] && v ? v : t.oe && t.oe.i === i ? rollPar(t.oe.p) : rollD()), rolls: t.rolls + 1 });
    if (a === "keep" && t && t.rolls) update(ref(db, "game/yacht/turn"), { step: "score" });
    if (a === "phys" && t && yLocal.free.every(Boolean)) update(ref(db, "game/yacht/turn"), { free: [...yLocal.free], step: "score" });
    if (a === "score" && t && t.step === "score" && yLocal.cat) {
      const c = YCATS.find(x => x[0] === yLocal.cat), dice = yScoreDice(t); if (!c || !dice || ySheet(code)[c[0]] != null) return;
      set(ref(db, `responses/${st.id}/sheet_${code}/${c[0]}`), c[2](dice));
      yachtAdvance({ ...y, turn: { ...t, b: { ...t.b, v: dice[1] } } });
    }
    if (a === "pred") {
      const targets = y.order.includes(code) ? y.order.filter(c => c !== code) : y.order.slice();
      const vals = Object.fromEntries(targets.map(c => [c, yLocal.pred[c] === "" || yLocal.pred[c] == null ? "" : Math.round(+yLocal.pred[c])]));
      if (targets.some(c => vals[c] === "" || isNaN(vals[c]))) { if (!confirm("비어 있는 칸이 있어요. 그대로 제출할까요?")) return; }
      set(ref(db, `responses/${st.id}/pred_${code}`), vals);
    }
  };
}
function yachtScreenHTML(st) {
  const y = Y(); if (!y) return `<div class="big">비밀 요트다이스</div><div class="mid">준비 중</div>`;
  const players = `<div class="ypl">${y.order.map(c => { const used = Object.entries(y.used?.[c] || {}).filter(([card]) => !(y.settings.reveal === "end" && y.turn && y.turn.code === c && y.turn.b && y.turn.b.card === card));
    return `<div class="cardp ${y.turn?.code === c ? "on" : ""}"><span class="nm">${esc(yName(c))}</span><span class="sub">${ySecret(y) ? `낸 카드 비공개 · ${Object.keys(y.used?.[c] || {}).length}장 사용` : `낸 카드 ${used.map(([card]) => yCardLabel(card)).join(" ") || "-"}`}</span><span class="sub">아이템 남음 · +1굴림 ${yItLeft(y, c, "re")} · 홀짝 ${yItLeft(y, c, "oe")} · 뒤집기 ${yItLeft(y, c, "fl")}</span></div>`; }).join("")}</div>`;
  if (y.phase === "play" && y.turn) {
    const l = y.last;
    return `<div class="big">${y.round} / ${y.settings.rounds} 라운드 · ${esc(yName(y.turn.code))} 차례</div>${yDiceRow(y, null)}
      ${l && l.to ? (l.passed == null ? `<div class="mid">${esc(yName(l.to))}님이 ${esc(yName(l.code))}님의 주사위 <b style="color:var(--amber)">${(l.dice || []).join(" · ")}</b> 중에서 고르는 중</div>` : `<div class="mid">${esc(yName(l.to))}님이 ${esc(yName(l.code))}님의 주사위 중 <b style="color:var(--amber)">${l.passed}</b>을(를) 가져갔어요 <span class="muted">(${(l.dice || []).join(" · ")})</span></div>`) : ""}
      ${y.rorders ? `<div class="ymeta">이번 라운드 순서: ${yTurnOrder(y).map(c => `<span style="${c === y.turn.code ? "color:var(--amber);font-weight:900" : ""}">${esc(yName(c))}</span>`).join(" → ")}</div>` : ""}${players}`;
  }
  if (y.phase === "mid") return `<div class="big">중간 순위 · ${y.settings.mid}라운드 종료</div><div class="mid">지금까지의 순위와 점수</div>${yMidHTML(y, null)}`;
  if (y.phase === "predict") {
    const n = y.order.filter(c => yPred(c)).length, ps = yPS(y), wn = yWatchers(y).filter(c => yPred(c)).length;
    return `<div class="big">점수 맞히기 시간</div><div class="mid">다른 플레이어의 최종 점수를 예측하세요 · 오차 ${ps.tol}점 이내 +${ps.near}점 · 정확히 +${ps.exact}점</div><div class="mid">결승 ${n} / ${y.order.length} 제출 · 관전자 ${wn}명 제출</div>
      <div class="cards subm">${y.order.map(c => `<div class="cardp ${yPred(c) ? "on" : ""}"><span class="nm">${esc(yName(c))}</span></div>`).join("")}</div>`;
  }
  return `<div class="big">비밀 요트다이스 최종 순위</div>${yResultsHTML(y, null)}`;
}
// 진행자: 전체 점수표(진행자만 봄) + 진행 버튼
function yachtHostHTML(st) {
  const y = Y(); if (!y) return `<div class="muted">비밀 요트다이스 상태가 없어요. 무대 시작에서 다시 적용하세요.</div>`;
  const t = y.turn;
  const status = y.phase === "play" && t ? `${y.round}/${y.settings.rounds} 라운드 · ${esc(yName(t.code))} 차례 · ${{ take: "가져올 주사위 고르는 중", card: "카드 고르는 중", roll: y.settings.digital ? "주사위 굴리는 중" : "실물 주사위 굴리는 중", score: "족보 고르는 중" }[t.step]}${t.extra ? " · 1회 더 굴리기 사용" : ""}${t.oe ? ` · ${t.oe.i + 1}번 굴림 주사위 = ${yOeLabel(t.oe)}` : ""}${t.fl ? ` · ${t.fl.i + 1}번 주사위 뒤집음 ${t.fl.from}→${t.fl.to}` : ""}` : y.phase === "mid" ? `${y.settings.mid}라운드 종료 · 중간 순위 공개 중` : y.phase === "predict" ? `점수 맞히기 중 (결승 ${y.order.filter(c => yPred(c)).length}/${y.order.length} · 관전자 ${yWatchers(y).filter(c => yPred(c)).length}명 제출)` : "최종 결과 공개됨";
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
  const buy = y.phase === "play" ? `<div class="ybuy"><b class="small">아이템 추가 구매 (칩 2개)</b><table class="ptable"><thead><tr><th>이름</th><th class="num">+1 굴리기</th><th class="num">홀짝</th><th class="num">뒤집기</th></tr></thead><tbody>${y.order.map(c => `<tr><td class="nm">${esc(yName(c))}</td>${["re", "oe", "fl"].map(k => `<td class="num"><span class="jk"><button class="sm ghost" data-yhost="buy:${c}:${k}:-1" ${yItBuy(y, c, k) ? "" : "disabled"}>−</button> ${yItLeft(y, c, k)}${yItBuy(y, c, k) ? `<span class="muted small"> (+${yItBuy(y, c, k)})</span>` : ""} <button class="sm ghost" data-yhost="buy:${c}:${k}:1">+</button></span></td>`).join("")}</tr>`).join("")}</tbody></table><div class="muted small">남은 장수 (괄호 = 구매한 장수). 칩 2개를 받은 뒤 + 를 누르세요</div></div>` : "";
  return `<div class="ymeta" style="text-align:left">${status}</div>${phys}${buy}
    <div class="row" style="margin:6px 0">${y.phase === "play" ? `<button class="sm ghost" data-yhost="redo">이번 차례 처음부터</button><button class="sm ghost" data-yhost="predict">바로 점수 맞히기로</button>` : ""}${y.phase === "mid" ? `<button class="sm blue" data-yhost="resume">이어서 진행</button>` : ""}${y.phase === "predict" ? `<button class="sm blue" data-yhost="done">최종 결과 공개</button>` : ""}${y.phase === "done" ? `<button class="sm ghost" data-yhost="predict">점수 맞히기로 되돌리기</button>` : ""}</div>
    <div style="overflow:auto"><table class="ytable">${head}${rows}
      <tr class="s"><td>보너스</td>${tots.map(x => `<td>${x.up}/63 ${x.bonus ? "+35" : ""}</td>`).join("")}</tr>
      <tr class="s"><td>기본 합계</td>${tots.map(x => `<td>${x.total}</td>`).join("")}</tr>
      ${res ? `<tr class="s"><td>점수 맞히기</td>${y.order.map(c => `<td>+${res[c].bonus}<br><span class="muted small">${res[c].det.map(x => `${esc(yName(x.o))} ${x.g ?? "-"}`).join(" · ")}</span></td>`).join("")}</tr><tr class="s"><td>최종</td>${y.order.map(c => `<td><b>${res[c].total}</b></td>`).join("")}</tr>` : ""}
    </table></div>${(() => { const w = yWatchers(y).map(c => ({ c, p: yPred(c) })).filter(x => x.p); if (!w.length) return ""; const wr = Object.fromEntries(yWatchResults(y).map(x => [x.code, x.hits]));
      return `<div class="ymeta" style="text-align:left;margin-top:8px"><b>관전자 점수 맞히기</b> (오차 ${yPS(y).tol}점 이내 = 커피 1잔)</div><table class="ptable"><thead><tr><th>이름</th>${y.order.map(c => `<th class="num">${esc(yName(c))}</th>`).join("")}<th class="num">커피</th></tr></thead><tbody>${w.map(x => `<tr><td class="nm">${esc(yName(x.c))}</td>${y.order.map(o => `<td class="num">${yPredVal(x.p, o) ?? "-"}</td>`).join("")}<td class="num"><b>${res ? wr[x.c] ?? 0 : "?"}</b></td></tr>`).join("")}</tbody></table>`; })()}`;
}
function yachtHostAction(act) {
  const y = Y(); if (!y) return;
  if (act === "redo" && y.turn) {
    const t = y.turn, u = { turn: yNewTurn(t.code, t.a, t.a ? null : t.offer) }, it = (y.items || {})[t.code] || {};
    if (t.b) u[`used/${t.code}/${t.b.card}`] = null;
    if (t.extra) u[`items/${t.code}/re`] = Math.max(0, (it.re || 0) - 1);
    if (t.oe) u[`items/${t.code}/oe`] = Math.max(0, (it.oe || 0) - 1);
    if (t.fl) u[`items/${t.code}/fl`] = Math.max(0, (it.fl || 0) - 1);
    const st = stage();
    update(ref(db, "game/yacht"), u); logAct(`요트: ${yName(t.code)} 차례 처음부터 (${st.title || ""})`);
  }
  if (act.startsWith("buy:")) {
    const [, c, k, d] = act.split(":"), n = +d;
    runTransaction(ref(db, `game/yacht/buy/${c}/${k}`), v => Math.max(0, (v || 0) + n));
    logAct(`요트: ${yName(c)} ${{ re: "1회 더 굴리기", oe: "홀짝 주사위", fl: "주사위 뒤집기" }[k]} ${n > 0 ? "구매 +1" : "구매 취소 −1"}`); return;
  }
  if (act === "phys") yApplyDraft(true);
  if (act === "papply") yApplyDraft(false);
  if (act === "resume") { update(ref(db, "game/yacht"), { phase: "play" }); logAct("요트: 중간 순위 공개 후 이어서 진행"); }
  if (act === "predict") { update(ref(db, "game/yacht"), { phase: "predict", turn: null }); logAct("요트: 점수 맞히기 단계"); }
  if (act === "done") { update(ref(db, "game"), { "yacht/phase": "done", "stage/revealed": true, screen: "stage" }); logAct("요트: 최종 결과 공개"); }
}
let yOrder = [];
// 진행자 실물 주사위 입력 초안 (적용을 눌러야 모니터·플레이어에 보임)
let yDraft = { key: null, free: [0, 0, 0], held: [false, false, false] };
const yDraftFor = t => { const k = `${t.code}:${t.b?.card || ""}:${t.a?.v || ""}:${t.fl ? t.fl.i + "-" + t.fl.to : ""}`; if (yDraft.key !== k) yDraft = { key: k, free: [...(t.free || [0, 0, 0])], held: [...(t.held || [false, false, false])] }; return yDraft; };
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
