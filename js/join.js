"use strict";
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
