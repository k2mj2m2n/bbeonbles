"use strict";
// ---------- 만국기 (국기 이미지: flagcdn.com, Flagpedia 무료 CDN) ----------
const FLAGS = { kr: "대한민국", kp: "북한", jp: "일본", cn: "중국", mn: "몽골", vn: "베트남", th: "태국", la: "라오스", kh: "캄보디아", mm: "미얀마", my: "말레이시아", sg: "싱가포르", id: "인도네시아", ph: "필리핀", in: "인도", pk: "파키스탄", bd: "방글라데시", np: "네팔", lk: "스리랑카", bt: "부탄", pw: "팔라우", kz: "카자흐스탄", uz: "우즈베키스탄", tj: "타지키스탄", af: "아프가니스탄", ir: "이란", iq: "이라크", sy: "시리아", jo: "요르단", ps: "팔레스타인", il: "이스라엘", lb: "레바논", sa: "사우디아라비아", ae: "아랍에미리트", qa: "카타르", bh: "바레인", kw: "쿠웨이트", ye: "예멘", om: "오만", tr: "튀르키예",
  eg: "이집트", sd: "수단", ly: "리비아", tn: "튀니지", dz: "알제리", ma: "모로코", ng: "나이지리아", gh: "가나", ci: "코트디부아르", sn: "세네갈", ml: "말리", gn: "기니", cm: "카메룬", ne: "니제르", td: "차드", et: "에티오피아", ke: "케냐", tz: "탄자니아", ug: "우간다", za: "남아프리카공화국", lr: "라이베리아", mr: "모리타니",
  gb: "영국", ie: "아일랜드", fr: "프랑스", de: "독일", it: "이탈리아", es: "스페인", pt: "포르투갈", nl: "네덜란드", be: "벨기에", lu: "룩셈부르크", mc: "모나코", ch: "스위스", at: "오스트리아", pl: "폴란드", cz: "체코", sk: "슬로바키아", si: "슬로베니아", hr: "크로아티아", rs: "세르비아", hu: "헝가리", ro: "루마니아", md: "몰도바", ad: "안도라", bg: "불가리아", gr: "그리스", ua: "우크라이나", ru: "러시아", ee: "에스토니아", lv: "라트비아", lt: "리투아니아", fi: "핀란드", se: "스웨덴", no: "노르웨이", dk: "덴마크", is: "아이슬란드",
  us: "미국", ca: "캐나다", mx: "멕시코", cu: "쿠바", jm: "자메이카", gt: "과테말라", hn: "온두라스", sv: "엘살바도르", ni: "니카라과", pa: "파나마", co: "콜롬비아", ve: "베네수엘라", ec: "에콰도르", pe: "페루", bo: "볼리비아", py: "파라과이", uy: "우루과이", ar: "아르헨티나", cl: "칠레", br: "브라질", au: "호주", nz: "뉴질랜드", fj: "피지", tv: "투발루" };
const FLAG_EASY = ["kr", "kp", "jp", "cn", "mn", "vn", "th", "my", "sg", "id", "ph", "in", "sa", "tr", "il", "eg", "za", "ng", "ke", "ma", "gb", "ie", "fr", "de", "it", "es", "pt", "nl", "be", "ch", "at", "pl", "gr", "ua", "ru", "fi", "se", "no", "dk", "us", "ca", "mx", "cu", "jm", "br", "ar", "cl", "co", "au", "nz"];
// 헷갈리는 국기끼리 묶음: 보기에 함께 섞어서 난이도를 올림
const FLAG_SIMILAR = [["id", "mc", "pl", "sg"], ["ie", "ci", "it"], ["td", "ro", "ad", "md"], ["nl", "lu", "py", "hr"], ["ru", "si", "sk", "rs"], ["au", "nz", "fj", "tv"], ["no", "is", "dk", "fi", "se"], ["ve", "co", "ec"], ["ne", "in"], ["sn", "ml", "gn", "cm"], ["at", "lv", "lb"], ["hn", "ni", "sv", "gt", "ar", "uy"], ["be", "de"], ["eg", "sy", "iq", "ye", "sd"], ["jo", "ps", "kw", "ae"], ["bh", "qa"], ["gh", "bo", "lt", "et"], ["hu", "bg", "ir", "tj"], ["cz", "ph"], ["tr", "tn"], ["jp", "bd", "pw", "kr"], ["us", "lr", "my", "cl"], ["mx", "it", "ie"], ["ee", "ar", "bw"]];
const flagUrl = (c, w = 320) => `https://flagcdn.com/w${w}/${c}.png`;
const flagName = c => FLAGS[c] || c.toUpperCase();
function makeFlagSet(n, nChoices, hard, similar = true) {
  const pool = hard ? Object.keys(FLAGS) : FLAG_EASY;
  const shown = shuffle(pool).slice(0, n), set = new Set(shown);
  const sims = !similar ? [] : shuffle(shown.flatMap(c => FLAG_SIMILAR.filter(g => g.includes(c)).flat()).filter(x => FLAGS[x] && !set.has(x)));
  for (const c of [...sims, ...shuffle(pool), ...shuffle(Object.keys(FLAGS))]) { if (set.size >= nChoices) break; set.add(c); }
  return { shown, choices: shuffle([...set]) };
}
// 진행 단계: -1 시작 전, 0..n-1 n번째 국기 보여주는 중, n 이상 보기에서 고르기
const flagTotal = st => (st.shown || []).length * (st.reps || 1); // 반복 횟수만큼 같은 순서로 다시 보여줌
const flagLabel = (st, step) => { const n = (st.shown || []).length; return `${(st.reps || 1) > 1 ? `${Math.floor(step / n) + 1}회차 · ` : ""}${step % n + 1} / ${n}`; };
const flagStep = st => phase(st) !== "go" ? -1 : Math.min(flagTotal(st), Math.floor((now() - (st.startAt || 0)) / ((st.per || 3) * 1000)));
const preloaded = new Set();
function preloadFlags(st) {
  if (st.type !== "flags" || preloaded.has(st.id)) return; preloaded.add(st.id);
  [...(st.shown || []).flatMap(c => [flagUrl(c, 320), flagUrl(c, 640)]), ...(st.choices || []).map(c => flagUrl(c, 160))].forEach(u => { const i = new Image(); i.src = u; });
}
let fsel = { sid: null, s: new Set() }, lastFlagStep = null;
