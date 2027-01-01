"use strict";
// =================================================================
// 규칙 보기 (플레이어 화면 좌상단 버튼 → 바텀시트)
// 양자택일은 선택 항목과 미니게임을 진행하면서 공개하므로 기본 규칙만 적음
// =================================================================
const RULES = [
  { id: "flow", tab: "진행 방식", html: `
    <p class="rlead">네 개의 게임으로 최후의 1인을 가려요.</p>
    <h4>결승 진출</h4>
    <ul>
      <li>메인매치 1 <b>양자택일</b>: 1위 · 2위 결승 진출</li>
      <li>메인매치 2 <b>수식 보물찾기</b>: 1위 결승 진출</li>
      <li>남은 한 자리는 두 메인매치의 점수를 합산해 가장 높은 플레이어가 차지해요</li>
    </ul>
    <h4>결승</h4>
    <ul>
      <li>결승 1라운드 <b>비밀 요트다이스</b>: 4명 중 상위 2명이 다음 라운드로</li>
      <li>결승 2라운드 <b>명제게임</b>: 1:1로 우승자 결정</li>
    </ul>
    <h4>공통 규칙</h4>
    <ul>
      <li>모든 게임은 이 단말기로 진행해요</li>
      <li>플레이어 간의 협상, 정보 거래, 거짓말은 모두 허용돼요</li>
      <li>결승에 못 가도 판정단 · 주사위 담당으로 계속 참여하고, 상품을 받을 기회도 있어요</li>
    </ul>` },
  { id: "choice", tab: "양자택일", html: `
    <p class="rlead">두 개의 선택지 중 하나를 골라 최대한 많은 승점을 모으는 게임이에요.</p>
    <ul>
      <li>최대 여섯 번의 선택과 네 개의 미니게임을 진행해요</li>
      <li>선택 항목과 미니게임 규칙은 미리 공개되지 않고, 진행 순서에 따라 하나씩 공개돼요</li>
      <li>선택은 단말기로 해요. 제한 시간이 끝나면 그때 골라 둔 상태 그대로 제출돼요</li>
      <li>승점이 바뀔 때마다 모두의 누적 승점이 공개돼요</li>
    </ul>
    <h4>종료</h4>
    <ul>
      <li>최종 1위와 2위는 바로 결승에 진출해요</li>
      <li>최종 승점만큼 칩으로 바꿔 드려요. 승점이 0 이하면 칩은 없어요</li>
      <li>결승에 못 가도 이번 승점은 남은 한 자리 경쟁에 반영돼요</li>
    </ul>` },
  { id: "hunt", tab: "수식 보물찾기", html: `
    <p class="rlead">숨겨진 추첨권을 찾아 카드를 모으고, 가진 카드로 100에 가장 가까운 수식을 만드는 게임이에요.</p>
    <h4>숨겨진 것</h4>
    <table class="rtab"><tbody>
      <tr><td>숫자 추첨권</td><td class="num">100장</td><td>숫자 카드 1장 (1~10)</td></tr>
      <tr><td>기호 추첨권</td><td class="num">80장</td><td>기호 카드 1장 (+ − × ÷)</td></tr>
      <tr><td>조커 카드</td><td class="num">5장</td><td>원하는 숫자나 기호로 사용</td></tr>
    </tbody></table>
    <ul>
      <li>추첨권을 진행자에게 내면 그 자리에서 카드를 뽑아 줘요. 뽑은 카드는 단말기에 기록돼요</li>
      <li>카드 더미는 숫자 1~10 각 10장, 기호 각 20장으로 정해져 있어요</li>
      <li>추첨권과 보물은 모두 실내에 있어요. 다른 사람 짐은 뒤지지 마세요</li>
      <li>추첨권 외에 실제 보물(선물 교환권)도 숨겨져 있어요. 점수와 관계없이 찾은 사람이 가져요</li>
    </ul>
    <h4>뽑기권 구매 (칩 사용)</h4>
    <table class="rtab"><tbody>
      <tr><td>짝수 뽑기</td><td>2 · 4 · 6 · 8 · 10 중 1장</td><td class="num">칩 1개</td></tr>
      <tr><td>홀수 뽑기</td><td>1 · 3 · 5 · 7 · 9 중 1장</td><td class="num">칩 1개</td></tr>
      <tr><td>덧셈 · 뺄셈 뽑기</td><td>+ · − 중 1장</td><td class="num">칩 2개</td></tr>
      <tr><td>곱셈 · 나눗셈 뽑기</td><td>× · ÷ 중 1장</td><td class="num">칩 2개</td></tr>
    </tbody></table>
    <ul><li>구매한 뽑기는 카드 더미가 아니라 모든 카드가 같은 확률인 별도 뽑기예요</li></ul>
    <h4>수식 제출</h4>
    <ul>
      <li>수색 시간이 끝나면 5분 안에 단말기로 수식을 제출해요. 제출한 수식은 바꿀 수 없어요</li>
      <li>곱셈 · 나눗셈 먼저, 덧셈 · 뺄셈 나중. 괄호는 없어요</li>
      <li>카드를 이어 붙여 두 자리 수를 만들 수 없어요</li>
      <li>소수까지 계산하고, 최종 결과는 소수점 넷째 자리까지 반올림해요</li>
    </ul>
    <h4>순위</h4>
    <ol>
      <li>결과가 100에 가까운 순서</li>
      <li>같으면 카드 점수가 높은 순서 (카드 점수 = 사용한 카드 수 − 남긴 카드 수, 조커 제외)</li>
      <li>그래도 같으면 먼저 제출한 순서</li>
    </ol>
    <ul>
      <li>1위는 바로 결승에 진출해요</li>
      <li>이미 결승에 진출한 2명도 참여할 수 있어요. 순위에는 기록되지 않고, 카드 점수의 절반만큼 칩을 받아요</li>
    </ul>` },
  { id: "yacht", tab: "비밀 요트다이스", html: `
    <p class="rlead">주사위 다섯 개로 족보를 만들어 높은 점수를 얻는 결승 1라운드예요. 네 명 중 상위 두 명이 다음 라운드로 가요.</p>
    <h4>기본 규칙</h4>
    <ul>
      <li>매 턴 주사위 다섯 개로 족보를 만들어 점수판의 빈칸 하나에 기입해요</li>
      <li>한 번 기입한 칸에는 다시 쓸 수 없고, 맞는 족보가 없으면 빈칸 하나에 0점을 써야 해요</li>
      <li>점수판은 본인만 볼 수 있어요</li>
    </ul>
    <table class="rtab"><tbody>
      <tr><td>1 ~ 6</td><td>해당 눈의 합 · 합계 63점 이상이면 보너스 +35</td></tr>
      <tr><td>포카드</td><td>같은 눈 4개 이상 → 다섯 개의 합</td></tr>
      <tr><td>풀하우스</td><td>같은 눈 3개 + 2개 → 25점</td></tr>
      <tr><td>스몰 스트레이트</td><td>4개 연속 → 30점</td></tr>
      <tr><td>라지 스트레이트</td><td>5개 연속 → 40점</td></tr>
      <tr><td>야찌</td><td>5개 모두 같은 눈 → 50점</td></tr>
      <tr><td>찬스</td><td>조건 없음 → 다섯 개의 합</td></tr>
    </tbody></table>
    <h4>주사위 다섯 개를 정하는 법</h4>
    <ol>
      <li><b>가져오기 1개:</b> 직전 차례 플레이어의 주사위 중 카드 주사위를 뺀 4개 중 하나를 골라 가져와요. 첫 차례는 무작위예요</li>
      <li><b>카드 1개:</b> 숫자 카드 한 장을 내서 주사위 하나의 눈을 정해요. 낸 카드와 그 눈은 나만 알고, 다른 사람에게는 낸 장수만 보여요</li>
      <li><b>굴리기 3개:</b> 최대 두 번 굴리고, 굴릴 때마다 남길 주사위를 골라요</li>
    </ol>
    <h4>숫자 카드</h4>
    <ul>
      <li>1~6 카드 각 2장 + 조커 1장, 총 13장. 한 번 낸 카드는 다시 못 써요</li>
      <li>조커는 낼 때 숫자를 정하지 않고, 다 굴린 뒤 족보를 기입하기 직전에 1~6 중에서 정해요</li>
    </ul>
    <h4>아이템</h4>
    <table class="rtab"><tbody>
      <tr><td>홀짝 주사위</td><td class="num">2장</td><td>홀 · 짝을 정한 뒤 굴려요 (홀 1·3·5 / 짝 2·4·6)</td></tr>
      <tr><td>1회 더 굴리기</td><td class="num">1장</td><td>이번 턴에 한 번 더 굴려요</td></tr>
      <tr><td>주사위 뒤집기</td><td class="num">1장</td><td>굴린 주사위 하나를 반대편 눈으로 (1↔6, 2↔5, 3↔4)</td></tr>
    </tbody></table>
    <ul>
      <li>첫 번째 굴림이 끝난 뒤부터 쓸 수 있고, 한 턴에 하나만 써요</li>
      <li>칩 2개로 아이템을 한 장 더 살 수 있어요</li>
    </ul>
    <h4>순위</h4>
    <ul>
      <li>여섯 번째 라운드가 끝나면 현재 순위와 점수가 공개돼요</li>
      <li>마지막에 <b>족보 맞히기</b>: 다른 플레이어마다 기입에 성공한 족보를 모두 골라요. 한 사람의 성공 족보를 빠짐없이 맞히면 +10점</li>
      <li>성공 기준: 숫자 칸은 같은 눈 3개 이상, 나머지는 0점이 아닐 때</li>
      <li>족보 점수 + 맞히기 보너스 합계 상위 두 명이 진출해요. 동점이면 메인매치 종합 순위가 높은 사람이 진출해요</li>
    </ul>` },
  { id: "prop", tab: "명제게임", html: `
    <p class="rlead">판정단의 O · X가 정확히 반반으로 갈리는 명제를 만드는 결승 2라운드예요.</p>
    <ul>
      <li>판정단은 결승에 진출하지 못한 플레이어들이에요</li>
      <li><b>정보 수집 5분:</b> 준비된 채팅방에서 판정단에게 자유롭게 질문하고 대화할 수 있어요. 일부 판정단에게만 특정 행동이나 지령을 시켜 명제를 만들어 내는 건 안 돼요</li>
      <li>판정단은 반드시 사실대로 답해요. 단, 프라이버시 등 곤란한 질문에는 답하지 않아도 돼요</li>
      <li><b>명제 작성 5분:</b> 명제는 O · X로 답할 수 있어야 하고, 띄어쓰기를 빼고 12자 이하여야 해요. 사실 명제만 가능해요</li>
      <li>명제를 진행요원에게 내면 판정단에게 전달되고, 판정단이 O · X를 동시에 표시해요. 정확히 반반이면 1점</li>
    </ul>
    <h4>라운드</h4>
    <ul>
      <li>1라운드에 명제 3개, 2라운드에 명제 4개를 제출해요</li>
      <li>1라운드가 끝나면 판정단이 바뀌어요. 1라운드에 참여하지 않은 사람 중에서 두 플레이어가 절반씩 직접 지명해요. 바뀐 뒤 5분간 추가 정보 수집</li>
      <li>점수가 같으면 서든데스로 명제를 하나씩 추가해 한 명만 성공할 때까지 진행해요</li>
    </ul>` },
];
let rulesTab = null;
function rulesDefaultTab() {
  const t = (stage() || {}).type || "";
  if (t === "hunt") return "hunt";
  if (t === "yacht") return "yacht";
  if (["choice", "timing", "draw", "order", "duel"].includes(t)) return "choice";
  return "flow";
}
function rulesRender() {
  const box = document.getElementById("rulesSheet"); if (!box) return;
  const cur = RULES.find(r => r.id === rulesTab) || RULES[0];
  box.querySelector(".rtabs").innerHTML = RULES.map(r => `<button class="rtabb ${r.id === cur.id ? "on" : ""}" data-rtab="${r.id}">${r.tab}</button>`).join("");
  const body = box.querySelector(".rbody"); body.innerHTML = `<h3>${cur.tab}</h3>${cur.html}`; body.scrollTop = 0;
  const on = box.querySelector(".rtabb.on"); if (on) on.scrollIntoView({ inline: "nearest", block: "nearest" });
}
function rulesOpen() {
  let wrap = document.getElementById("rulesWrap");
  if (!wrap) {
    wrap = document.createElement("div"); wrap.id = "rulesWrap";
    wrap.innerHTML = `<div class="rback" data-rclose></div><div class="rsheet" id="rulesSheet" role="dialog" aria-label="게임 규칙"><div class="rgrab" data-rclose><span></span></div><div class="rhead"><b>게임 규칙</b><button class="sm ghost" data-rclose>닫기</button></div><div class="rtabs"></div><div class="rbody"></div></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener("click", e => {
      if (e.target.closest("[data-rclose]")) return rulesClose();
      const t = e.target.closest("[data-rtab]"); if (t) { rulesTab = t.dataset.rtab; rulesRender(); }
    });
  }
  rulesTab = rulesDefaultTab(); rulesRender();
  requestAnimationFrame(() => wrap.classList.add("open"));
}
function rulesClose() { const w = document.getElementById("rulesWrap"); if (w) w.classList.remove("open"); }
document.addEventListener("click", e => { if (e.target.closest("[data-rules]")) rulesOpen(); });
window.addEventListener("hashchange", rulesClose);
