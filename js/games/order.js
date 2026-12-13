"use strict";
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
// 순서 맞추기 정답 줄
const ordAnsHTML = st => `<div class="ordans">${(st.ans || []).map((i, p) => `<span><b>${p + 1}</b>${esc((st.items || [])[i])}</span>`).join("")}</div>`;
