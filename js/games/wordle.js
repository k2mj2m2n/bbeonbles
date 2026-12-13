"use strict";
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
