// 진입점: 파이어베이스를 불러온 뒤 나머지 파일을 순서대로 읽어 들임
// 파일끼리는 같은 전역 범위를 쓰는 일반 스크립트라, 한 파일만 고쳐도 됨
// 버전(?v=)은 index.html에서 이 파일에 붙인 값을 모든 파일에 똑같이 붙임
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import * as rtdb from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, HOST_PIN } from "../config.js";

window.FB = { initializeApp, ...rtdb, firebaseConfig, HOST_PIN };

const FILES = [
  "core.js",          // 상태·공통 도우미·진행 단계·타이머
  "games/wordle.js",  // 단어 워들
  "games/flags.js",   // 만국기
  "games/order.js",   // 순서 맞추기
  "games/yacht.js",   // 비밀 요트다이스
  "games/duel.js",
  "games/hunt.js",    // 수식 보물찾기    // 그림 대결
  "join.js",          // 참가 화면
  "rules.js",         // 규칙 보기 바텀시트
  "player.js",        // 플레이어 화면
  "host.js",          // 진행자 화면
  "screen.js",        // 모니터 화면
  "main.js",          // 시작
];
const v = new URL(import.meta.url).searchParams.get("v") || "";
const base = new URL(".", import.meta.url);
for (const f of FILES) {
  await new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = new URL(f + (v ? `?v=${v}` : ""), base).href;
    s.async = false; s.onload = ok; s.onerror = () => fail(new Error(f));
    document.head.append(s);
  }).catch(e => { document.getElementById("app").innerHTML = `<div class="center muted">파일을 불러오지 못했어요 (${e.message}). 새로고침해 주세요.</div>`; throw e; });
}
