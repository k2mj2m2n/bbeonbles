"use strict";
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
    <label class="row small muted" style="flex-wrap:nowrap;gap:6px">플레이어 규칙 보기 <select id="rulesSel" style="width:auto;padding:6px 8px"><option value="">자동 (진행 중인 게임)</option><option value="flow">진행 방식</option><option value="choice">양자택일</option><option value="hunt">수식 보물찾기</option><option value="yacht">비밀 요트다이스</option><option value="prop">명제게임</option><option value="off">숨기기</option></select></label>
    <a href="#/screen" target="_blank"><button class="ghost sm">모니터 열기</button></a></div>

  <div class="hmain">
  <div class="card">
    <h3>게임 시작</h3>
    <div class="grid2">
      <div class="field"><label>종류</label><select id="sType">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
      <div class="field"><label>타이머 (분 · 초, 0=없음)</label><div class="row" style="flex-wrap:nowrap;gap:6px;align-items:center"><input id="sTimerM" type="number" value="0" min="0" style="min-width:0"> 분 <input id="sTimerS" type="number" value="0" min="0" max="59" style="min-width:0"> 초</div></div>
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
      <input id="addM" type="number" value="0" min="0" style="width:64px"> 분 <input id="addS" type="number" value="20" min="0" max="59" style="width:64px"> 초<button class="sm" id="tStart">남은 시간 설정</button>
      <button class="sm" id="lockBtn">제출 마감</button>
      <button class="sm blue" id="revealBtn">결과 공개</button>
      <button class="sm ghost" id="clearResp">제출 초기화</button>
      <button class="sm ghost" id="idleBtn">대기로</button>
    </div>
    <div id="results" style="margin-top:12px"></div>
  </div>

  <div class="card">
    <h3>모니터 화면 제어</h3>
    <div class="seg"><button data-scr="message">메시지</button><button data-scr="stage">현재 게임</button><button data-scr="score">점수판</button><button data-scr="lobby">접속 현황</button><button data-scr="timer">타이머</button><button data-scr="video">영상</button></div>
    <div class="vidpick" id="vidPick"></div>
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
  setupResizers();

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
      : t === "hunt" ? `<div class="grid2"><div class="field"><label>숫자 묶음 (1~10 각 몇 장)</label><input id="hNum" type="number" value="15" min="1" max="20"></div><div class="field"><label>기호 묶음 (+ / − / × / ÷)</label><div class="row" style="flex-wrap:nowrap"><input id="hOa" type="number" value="15" min="0"><input id="hOs" type="number" value="15" min="0"><input id="hOm" type="number" value="15" min="0"><input id="hOd" type="number" value="15" min="0"></div></div></div>
        <label class="row small"><input type="checkbox" id="hRemain" style="width:auto"> 모니터에 남은 묶음 표시 (진행 중에도 바꿀 수 있어요)</label>
        <label class="row small"><input type="checkbox" id="hPreview" checked style="width:auto"> 휴대폰에서 수식 결과 미리보기 (진행 중에도 바꿀 수 있어요)</label>
        <div class="small muted">추첨권 수만큼 묶음을 맞추세요 (기본: 숫자 150장 · 기호 60장, 각 카드 15장). 제한 시간을 넣으면 모니터와 휴대폰에 타이머가 떠요</div>`
      : t === "yacht" ? `<div class="field"><label>참가자 순서 (누른 순서대로 1번부터 · 다시 누르면 빠져요)</label><div class="row" id="yOrder"></div></div>
        <div class="grid2" style="margin-top:6px"><div class="field"><label>라운드 수 (족보 12개)</label><input id="yRounds" type="number" value="12" min="1" max="12"></div><div class="field"><label>중간 순위 공개 (이 라운드 끝난 뒤 · 0=안 함)</label><input id="yMid" type="number" value="6" min="0" max="12"></div>
        <div class="field"><label>기본 굴림 횟수</label><input id="yRolls" type="number" value="2" min="1" max="3"></div><div class="field"><label>아이템 장수 (1회 더 굴리기 / 홀짝 주사위 / 주사위 뒤집기)</label><div class="row" style="flex-wrap:nowrap"><input id="yItRe" type="number" value="1" min="0" max="5"><input id="yItOe" type="number" value="2" min="0" max="5"><input id="yItFl" type="number" value="1" min="0" max="5"></div></div><div class="field"><label>낸 카드 공개 시점</label><select id="yReveal"><option value="end">차례가 끝난 뒤</option><option value="now">내자마자</option></select></div>
        <div class="field"><label>점수 맞히기 · 오차 범위 / 범위 안 / 정확히</label><div class="row" style="flex-wrap:nowrap;gap:6px"><input id="yTol" type="number" value="3" min="0" title="오차 범위 (점)"><input id="yNear" type="number" value="5" min="0" title="오차 범위 안 보너스"><input id="yExact" type="number" value="10" min="0" title="정확히 맞힘 보너스"></div></div>
        </div><div class="ychk"><label class="row small"><input type="checkbox" id="yDigital" style="width:auto"> 앱에서 주사위 굴리기 (끄면 실물 주사위 결과를 입력)</label><label class="row small"><input type="checkbox" id="yJoker" checked style="width:auto"> 조커 카드 사용 (1장 · 숫자는 기입 직전에 결정)</label>
        <label class="row small"><input type="checkbox" id="ySecret" checked style="width:auto"> 카드 주사위 완전 비공개 (끝까지 안 보이고 다음 사람은 나머지 4개 중에서 가져감)</label><label class="row small"><input type="checkbox" id="yShuf" checked style="width:auto"> 라운드마다 차례 순서 섞기 (주사위를 가져오는 상대가 매번 바뀜)</label></div>`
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
    const t = $("sType").value, sec = Math.max(0, (Number($("sTimerM").value) || 0) * 60 + (Number($("sTimerS").value) || 0));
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
      yInit = yachtInit(order, { rounds: Math.max(1, Math.min(12, Math.round(Number($("yRounds").value) || 12))), mid: Math.max(0, Math.round(Number($("yMid").value) || 0)), rolls: Math.max(1, Math.min(3, Math.round(Number($("yRolls").value) || 2))), itRe: Math.max(0, Math.round(Number($("yItRe").value) || 0)), itOe: Math.max(0, Math.round(Number($("yItOe").value) || 0)), itFl: Math.max(0, Math.round(Number($("yItFl").value) || 0)), secretCard: $("ySecret").checked, reveal: $("yReveal").value, predTol: Math.max(0, Math.round(Number($("yTol").value) || 0)), predNear: Math.max(0, Number($("yNear").value) || 0), predExact: Math.max(0, Number($("yExact").value) || 0), digital: $("yDigital").checked, joker: $("yJoker").checked, shuffle: $("yShuf").checked });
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
    let hInit = null;
    if (t === "hunt") {
      const g = id => Math.max(0, Math.round(Number($(id).value) || 0));
      hInit = huntInit({ num: Math.max(1, g("hNum")), ops: { oa: g("hOa"), os: g("hOs"), om: g("hOm"), od: g("hOd") }, showRemain: $("hRemain").checked, preview: $("hPreview").checked });
      hHost.sel = null; st.title = st.title || "수식 보물찾기";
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
    update(ref(db, "game"), { stage: st, screen: S.game.screen === "timer" ? "timer" : "stage", [`history/${st.id}`]: st, ...(yInit ? { yacht: yInit } : {}), ...(dInit ? { duel: dInit } : {}), ...(hInit ? { hunt: hInit } : {}) });
    logAct(`${TYPES[t]} 적용${st.title ? ": " + st.title : ""}`);
  };
  document.querySelectorAll(".goBtn").forEach(b => b.onclick = () => {
    const st = stage(); if (!SPLIT.includes(st.type) || st.started) return;
    const at = now() + LEAD, u = { "stage/started": true, "stage/startAt": at, screen: S.game.screen === "timer" ? "timer" : "stage" };
    if (st.timerSec) u["stage/timerEnd"] = at + st.timerSec * 1000 + (st.type === "flags" ? flagTotal(st) * (st.per || 3) * 1000 : 0); // 만국기는 외우는 시간이 끝난 뒤부터 타이머
    update(ref(db, "game"), u);
    logAct(`시작: ${TYPES[st.type]}${st.title ? " " + st.title : ""}`);
  });
  $("tStart").onclick = () => { const sec = Math.max(0, (Number($("addM").value) || 0) * 60 + (Number($("addS").value) || 0)); update(ref(db, "game/stage"), sec ? { timerEnd: now() + sec * 1000, locked: false } : { timerEnd: null }); logAct(`타이머 ${sec}초`); };
  $("lockBtn").onclick = () => { set(ref(db, "game/stage/locked"), !stage().locked); logAct(stage().locked ? "제출 재개" : "제출 마감"); };
  $("revealBtn").onclick = () => { update(ref(db, "game"), { "stage/revealed": !stage().revealed, "stage/locked": true, screen: "stage" }); logAct(stage().revealed ? "공개 취소" : "결과 공개"); };
  $("clearResp").onclick = () => { remove(ref(db, `responses/${stage().id}`)); logAct("제출 초기화"); };
  $("idleBtn").onclick = () => { set(ref(db, "game/stage"), { type: "idle", id: "idle" + Date.now().toString(36) }); logAct("대기 화면"); };
  document.querySelectorAll("[data-scr]").forEach(b => b.onclick = () => { set(ref(db, "game/screen"), b.dataset.scr); logAct(`모니터: ${b.textContent}`); });
  $("vidPick").onclick = e => {
    const b = e.target.closest("[data-vid]"); if (!b) return;
    const id = b.dataset.vid, name = (VIDEOS.find(v => v[0] === id) || [, ""])[1];
    update(ref(db, "game"), { screen: "video", video: { id, at: now() } }); logAct(`모니터: 영상 ${name} 재생`);
  };
  $("msgBtn").onclick = () => { set(ref(db, "game/message"), $("msg").value.trim()); logAct("문구 변경"); };
  $("hideScores").onchange = e => set(ref(db, "game/hideScores"), e.target.checked);
  $("rulesSel").onchange = e => { set(ref(db, "game/rulesId"), e.target.value || null); logAct(`플레이어 규칙 보기: ${e.target.selectedOptions[0].textContent}`); };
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
    const so = e.target.closest("[data-psort],[data-ssort]"); if (so) {
      const S2 = so.dataset.psort ? pSort : sSort, k = so.dataset.psort || so.dataset.ssort;
      if (S2.k === k) S2.d = -S2.d; else { S2.k = k; S2.d = (k === "score" || k === "online") ? -1 : 1; }
      updateHost(); return;
    }
    const aw = e.target.closest("[data-away]"); if (aw) { const c = aw.dataset.away, p = S.players[c]; if (p) { update(ref(db, `players/${c}`), { away: !p.away }); logAct(`${p.name}: ${p.away ? "참여" : "미참여"}로 변경`); } return; }
    const del = e.target.closest("[data-del]"); if (del && del.dataset.confirm === "1") { remove(ref(db, `players/${del.dataset.del}`)); logAct(`플레이어 삭제: ${S.players[del.dataset.del]?.name}`); }
    else if (del) { del.dataset.confirm = "1"; del.textContent = "한 번 더"; setTimeout(() => { del.dataset.confirm = ""; del.textContent = "삭제"; }, 2500); }
    const dh = e.target.closest("[data-dhost]"); if (dh && !dh.disabled) {
      const a = dh.dataset.dhost;
      if (a !== "redo" || confirm("이번 대결을 처음부터 다시 할까요? 그린 그림과 투표는 무효가 돼요")) duelHostAction(a, dh.dataset.arg);
    }
    if (stage().type === "hunt" && e.target.closest("[data-hsel],[data-hkind],[data-hjk],[data-hhost],[data-hsort],[data-hex]")) { huntHostClick(e); return; }
    const yh = e.target.closest("[data-yhost]"); if (yh) {
      const msg = { redo: "지금 차례를 처음(카드 내기)부터 다시 할까요? 낸 카드는 돌려줘요.", predict: "남은 라운드를 건너뛰고 점수 맞히기 단계로 갈까요?", done: "", phys: "", papply: "" }[yh.dataset.yhost];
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
  document.querySelectorAll("#stageCtl > :not(#idleBtn)").forEach(el => { el.hidden = st.type === "duel" || st.type === "hunt"; });
  $("lockBtn").textContent = st.locked ? "제출 재개" : "제출 마감";
  document.querySelectorAll(".goBtn").forEach(b => { b.disabled = !SPLIT.includes(st.type) || !!st.started; b.textContent = st.started && SPLIT.includes(st.type) ? "진행 중" : "시작"; });
  $("revealBtn").textContent = st.revealed ? "공개 취소" : "결과 공개";
  const ae = document.activeElement;
  if (!(st.type === "yacht" && ae && ae.dataset && ae.dataset.yfree != null) && !(st.type === "duel" && ae && ae.id === "dPrompt") && !(st.type === "hunt" && ae && ae.dataset && ae.dataset.hkeep != null)) $("results").innerHTML = st.type === "idle" ? "" : st.type === "hunt" ? huntHostHTML(st) : st.type === "yacht" ? yachtHostHTML(st) : st.type === "duel" ? duelHostHTML() : resultsHTML(false);
  $("scrNow").textContent = `지금 모니터: ${{ stage: "현재 게임", score: "점수판", message: "메시지", lobby: "접속 현황", timer: "타이머", video: "영상" }[S.game.screen] || "접속 현황"}${S.game.screen === "video" && S.game.video ? ` · ${(VIDEOS.find(v => v[0] === S.game.video.id) || [, ""])[1]}` : ""}`;
  renderVidPick();
  document.querySelectorAll(".seg [data-scr]").forEach(b => b.classList.toggle("on", b.dataset.scr === (S.game.screen || "lobby")));
  $("hideScores").checked = !!S.game.hideScores;
  if (document.activeElement !== $("rulesSel")) $("rulesSel").value = S.game.rulesId || "";
  $("hideSubmit").checked = !!S.game.hideSubmit;
  if (document.activeElement?.id !== "msg") $("msg").value = S.game.message || "";
  const focusedSet = document.activeElement?.dataset?.setfor;
  if (!focusedSet) {
    const rk = {}; ranked().forEach((p, i) => { rk[p.code] = i + 1; });
    const rows = pSorted(playersArrWithRank(rk), sSort);
    $("scoreList").innerHTML = rows.length ? `<table class="ptable"><thead><tr>${sortTh("ssort", sSort, "rank", "순위", "num")}${sortTh("ssort", sSort, "name", "이름")}${sortTh("ssort", sSort, "team", "팀")}${sortTh("ssort", sSort, "score", "점수", "num")}<th class="num">조정</th></tr></thead><tbody>${rows.map(p => `<tr class="${p.away ? "away" : ""}"><td class="num muted">${p.rank}</td><td class="nm">${esc(p.name)}</td><td>${tBadge(teamOf(p.code))}</td><td class="num"><button class="editsc" data-edit="${p.code}" title="눌러서 점수 직접 입력">${p.score || 0}</button></td><td><div class="adj">${[-5, -1, 1, 3, 5].map(d => `<button class="sm ${d > 0 ? "" : "ghost"}" data-pt="${d}" data-code="${p.code}">${d > 0 ? "+" : ""}${d}</button>`).join("")}</div></td></tr>`).join("")}</tbody></table>` : `<div class="muted small">플레이어를 먼저 추가하세요</div>`;
  }
  const T = teamsArr();
  $("teamList").innerHTML = T.map(x => `<div class="tchip" style="border-color:${tColor(x)}"><b style="color:${tColor(x)}">${esc(x.name)}</b><span class="muted small">${x.codes.map(c => esc(S.players[c].name)).join(", ")}</span><button class="sm ghost" data-unteam="${x.id}">풀기</button></div>`).join("");
  $("teamScore").innerHTML = T.map(x => `<div class="li" style="border-left:4px solid ${tColor(x)}"><span class="nm grow">${esc(x.name)} <span class="muted small" style="font-weight:400">${x.codes.length}명 합계</span></span><b style="color:var(--amber);width:3em;text-align:right">${teamScore(x)}</b>
    ${[-1, 1, 3, 5].map(d => `<button class="sm ${d > 0 ? "" : "ghost"}" data-tpt="${d}" data-team="${x.id}">${d > 0 ? "+" : ""}${d}</button>`).join("")}<span class="muted small">팀원 모두</span></div>`).join("");
  {
    const rows = pSorted(playersArrWithRank({}, true), pSort);
    $("pList").innerHTML = rows.length ? `<table class="ptable"><thead><tr><th></th>${sortTh("psort", pSort, "name", "이름")}${sortTh("psort", pSort, "team", "팀")}${sortTh("psort", pSort, "code", "코드", "num")}${sortTh("psort", pSort, "online", "접속")}${sortTh("psort", pSort, "away", "참여")}<th></th></tr></thead><tbody>${rows.map(p => `<tr class="${p.away ? "away" : ""}"><td><input type="checkbox" data-pick="${p.code}" ${pickSet.has(p.code) ? "checked" : ""} style="width:auto;margin:0"></td><td class="nm">${esc(p.name)}</td><td>${tBadge(teamOf(p.code))}</td><td class="num code">${p.code}</td><td><span class="dot ${p.online ? "on" : ""}" title="${p.online ? "접속 중" : "접속 안 함"}"></span></td><td><button class="sm ${p.away ? "ghost" : "green"} ptog" data-away="${p.code}" title="누르면 ${p.away ? "참여" : "미참여"}로 바뀌어요">${p.away ? "미참여" : "참여"}</button></td><td><button class="sm ghost" data-del="${p.code}">삭제</button></td></tr>`).join("")}</tbody></table>` : "";
  }
  const H = Object.values(S.game.history || {}).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  $("hist").innerHTML = H.map(h => {
    const n = Object.keys(S.responses[h.id] || {}).length, cur = h.id === st.id;
    const sub = h.type === "choice" ? (h.options || []).join(" / ") : h.type === "draw" ? `${SHAPES[h.shape] || ""}${h.category ? " + " + h.category : ""}` : h.type === "timing" ? `${h.target || 10}초` : h.type === "wordle" ? `정답 ${decAns(h.ans).join("")}` : h.type === "order" ? (h.ans || []).map(i => (h.items || [])[i]).join(" → ") : h.type === "flags" ? `${(h.shown || []).length}개 · ${(h.shown || []).map(flagName).slice(0, 4).join(", ")}…` : "";
    return `<div class="li"><span class="pill">${TYPES[h.type] || h.type}</span><span class="grow"><span class="nm">${esc(h.title || sub || TYPES[h.type])}</span>${h.title && sub ? `<br><span class="muted small">${esc(sub)}</span>` : ""}</span><span class="muted small" style="white-space:nowrap">${h.startedAt ? new Date(h.startedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : ""} · ${n}명</span>${cur ? `<span class="pill on">지금</span>` : `<button class="sm" data-load="${h.id}">불러오기</button>`}</div>`;
  }).join("") || `<div class="muted small">무대를 시작하면 여기에 쌓여요</div>`;
  $("log").innerHTML = Object.values(S.log).sort((a, b) => b.at - a.at).slice(0, 40).map(l => `<div>${new Date(l.at).toLocaleTimeString("ko-KR")} · ${esc(l.by)} · ${esc(l.msg)}</div>`).join("");
}


// 패널 너비 조절: 세 칸 사이 경계에 마우스를 올리면 손잡이가 보이고, 끌면 좌우 너비가 바뀜 (두 번 누르면 원래대로)
let rszObs = null;
function setupResizers() {
  const host = document.querySelector(".host"), main = host && host.querySelector(".hmain"), side = host && host.querySelector(".hcol.side");
  if (!main || !side) return;
  const LS = { r: "bb.hostSplit", w: "bb.hostSide" };
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const apply = () => {
    const r = parseFloat(get(LS.r)), w = parseFloat(get(LS.w));
    main.style.gridTemplateColumns = r > 0 && r < 1 && innerWidth > 1100 ? `minmax(0,${r}fr) minmax(0,${1 - r}fr)` : "";
    if (w > 0) { side.style.flex = `0 0 ${w}px`; main.style.flex = "1 1 0"; } else { side.style.flex = ""; main.style.flex = ""; }
  };
  const mk = cls => { const d = document.createElement("div"); d.className = "rsz " + cls; host.appendChild(d); return d; };
  const h1 = mk("r1"), h2 = mk("r2");
  const place = () => {
    const hb = host.getBoundingClientRect(), mb = main.getBoundingClientRect(), sb = side.getBoundingClientRect();
    const first = main.firstElementChild, fb = first && first.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(main).columnGap) || 14;
    const twoCol = fb && fb.right < mb.right - gap;
    h1.hidden = !twoCol;
    if (twoCol) Object.assign(h1.style, { left: fb.right + gap / 2 - hb.left + "px", top: mb.top - hb.top + "px", height: mb.height + "px" });
    const sameRow = Math.abs(sb.top - mb.top) < 4 && sb.left > mb.right;
    h2.hidden = !sameRow;
    if (sameRow) { const t = Math.min(mb.top, sb.top), b = Math.max(mb.bottom, sb.bottom); Object.assign(h2.style, { left: (mb.right + sb.left) / 2 - hb.left + "px", top: t - hb.top + "px", height: b - t + "px" }); }
  };
  const drag = (h, onMove) => h.addEventListener("pointerdown", e => {
    e.preventDefault(); h.setPointerCapture(e.pointerId); h.classList.add("drag"); document.body.classList.add("rszing");
    const mv = ev => { onMove(ev.clientX); apply(); place(); };
    const up = () => { h.classList.remove("drag"); document.body.classList.remove("rszing"); h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
    h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
  });
  drag(h1, x => {
    const mb = main.getBoundingClientRect(), gap = parseFloat(getComputedStyle(main).columnGap) || 14, inner = mb.width - gap;
    const c1 = Math.max(280, Math.min(inner - 280, x - mb.left - gap / 2));
    set(LS.r, (c1 / inner).toFixed(4));
  });
  drag(h2, x => {
    const hb = host.getBoundingClientRect(), pad = parseFloat(getComputedStyle(host).paddingRight) || 14, gap = parseFloat(getComputedStyle(host).columnGap) || 14;
    const w = Math.max(300, Math.min(hb.width * 0.6, hb.right - pad - x - gap / 2));
    set(LS.w, Math.round(w));
  });
  h1.addEventListener("dblclick", () => { set(LS.r, null); apply(); place(); });
  h2.addEventListener("dblclick", () => { set(LS.w, null); apply(); place(); });
  apply(); place();
  if (rszObs) rszObs.disconnect();
  rszObs = new ResizeObserver(() => place());
  [host, main, side].forEach(el => rszObs.observe(el));
  addEventListener("resize", () => { apply(); place(); });
}


// 플레이어 표 정렬: 헤더를 누르면 그 기준으로, 같은 헤더를 다시 누르면 순서를 뒤집음
const pSort = { k: "name", d: 1 }, sSort = { k: "rank", d: 1 };
const playersArrWithRank = (rk) => allPlayersArr().map(p => ({ ...p, rank: rk[p.code] || 0, team: teamOf(p.code)?.name || "" }));
function pSorted(rows, so) {
  const v = p => so.k === "name" ? (p.name || "") : so.k === "team" ? p.team : so.k === "code" ? +p.code : so.k === "online" ? (p.online ? 1 : 0) : so.k === "away" ? (p.away ? 1 : 0) : so.k === "score" ? (p.score || 0) : p.rank;
  return rows.sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === "string" ? x.localeCompare(y, "ko") : x - y; return so.d * c || (a.name || "").localeCompare(b.name || "", "ko"); });
}
const sortTh = (attr, so, k, label, cls = "") => `<th class="sortable ${cls} ${so.k === k ? "on" : ""}" data-${attr}="${k}">${label}<span class="arr">${so.k === k ? (so.d > 0 ? "▲" : "▼") : ""}</span></th>`;


// 모니터 영상 선택 버튼 (누르면 처음부터 재생)
function renderVidPick() {
  const box = document.getElementById("vidPick"); if (!box) return;
  const cur = S.game.screen === "video" && S.game.video ? S.game.video.id : null;
  const html = `<div class="small muted" style="margin:10px 0 6px">룰 영상 · 누르면 모니터에서 처음부터 재생</div><div class="row" style="gap:6px">${VIDEOS.map(([id, name]) => `<button class="sm ${cur === id ? "amber" : "ghost"}" data-vid="${id}">${cur === id ? "▶ " : ""}${esc(name)}</button>`).join("")}</div>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}
