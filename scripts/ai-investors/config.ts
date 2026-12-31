// 모든 AI는 운영자 추적 시작일(2026-03-06)에 0원으로 시작해 매월 10일 100만원을 입금했다고 가정한다.
export const START = "2026-03-06";
export const DEPOSIT_DAY = 10;
export const DEPOSIT_KRW = 1_000_000;

// 주식 수수료(매수·매도 각각). 실제 증권사보다 넉넉히 잡았다.
export const STOCK_FEE = 0.001;

// 52주 고점·6개월 수익률 계산에 시작일 1년 전부터의 가격이 필요하다.
export const PRICE_HISTORY_FROM = "2025-01-01";
// 공포탐욕기계는 S&P500 사상 최고가 대비 하락폭을 쓰므로 지수만 길게 받는다.
export const SP500_HISTORY_FROM = "1990-01-01";
// 재무는 10년 ROE 계산에 필요한 만큼만 보관한다 (10-K 하나에 3년치가 들어 있음).
export const FUNDAMENTALS_FILED_FROM = "2014-01-01";

export const AI_IDS = [
  "wallstreet",
  "korean_ant",
  "fear_greed",
  "buffett",
  "burry",
  "hobanhoney",
  "hottakkul",
  "jjapbankkul",
  "wonyotti",
  "martin",
  "port",
] as const;
export type AiId = (typeof AI_IDS)[number];

// 위키백과 변경 표엔 CIK가 없고, 인수로 상장폐지된 회사는 SEC 티커 목록에서도 빠진다.
// 한 번 ai_universe에 기록되면 이후엔 DB 값을 쓰므로, 이 목록은 처음 기록 전에 빠진 회사만 필요하다.
// 편출됐지만 야후 시세가 아예 없어 계산할 수 없는 종목 (2026-10-11 확인). 매일 오류 로그가 쌓이지 않게 조용히 뺀다.
export const UNAVAILABLE_REMOVED = ["CTRA", "HOLX"];

export const KNOWN_CIKS: Record<string, string> = {
  EA: "0000712515", // 2026-08 인수로 상장폐지 (SEC 목록에서 빠짐)
  AVB: "0000915912", // 2026-08 인수로 상장폐지 (SEC 목록에서 빠짐)
};

// ---- AI 호반꿀 (박호두 반대매매) · AI 호따꿀 (호반꿀의 반대 = 박호두 따라 하기) · AI 짭반꿀 (짭구 반대매매) ----
// 세 AI는 대상 트레이더와 방향만 다르고 시드 비율·레버리지 비율·진입·종료 규칙이 모두 같다.
export const HOBANHONEY_AIS = {
  hobanhoney: { target: "박호두", mirror: true },
  hottakkul: { target: "박호두", mirror: false },
  jjapbankkul: { target: "짭구", mirror: true },
} as const;
export type HobanhoneyAiId = keyof typeof HOBANHONEY_AIS;
// 9/27 이전 박호두 기록은 관리자가 수동으로 넣어서 종료가격이 없다 → 자동 기록(종료가격 있음)부터 따라 한다.
export const HOBANHONEY_FOLLOW_FROM = "2026-09-27";
export const HOBANHONEY_MARGIN_RATIO = 0.1; // 매번 시드의 10%를 증거금으로
// 박호두는 방송에서 크게 보이는 레버리지로 크로스 매매해서, 그대로 따라 하면 강제청산이 너무 많이 난다.
// 2026-12-04 같은 기록으로 계산: 100% -85%, 50% -82%, 25% -52%, 10% -24% (모두 수수료 포함, 1배 미만은 1배로).
export const HOBANHONEY_LEVERAGE_RATIO = 0.1; // 대상 트레이더 레버리지의 이 비율만 쓴다 (최소 1배)
// Bybit 테이커 수수료와 BTC 기준 유지증거금률. 펀딩비는 계산하지 않는다.
export const FUTURES_FEE = 0.00055;
// Bybit 메이커 수수료. AI 워뇨띠의 지정가 체결(진입·물타기·익절)에 쓴다.
export const MAKER_FEE = 0.0002;
export const MAINTENANCE_MARGIN = 0.005;

// ---- AI 마틴 (BTC 추세추종 + 마틴게일) ----
export const MARTIN_LEVERAGE = 5; // 20배 → 10배 → 5배 → 10배 → 5배 (2026-10-18 사용자 결정)
// 200일선·볼린저 폭 분위를 시작일 전부터 계산하려고 Bybit BTCUSDT 선물 상장(2020-03) 무렵부터 받는다.
export const MARTIN_HISTORY_FROM = "2020-01-01";
// 1회차 증거금은 계좌의 1%, 손실로 끝나면 다음 회차는 직전의 2배 (2026-10-18 사용자 결정 — 쿼터 켈리 제거. 1.5배도 해 봤으나 연패 손실을 못 메워 2배로 되돌림)
export const MARTIN_FIRST_RATIO = 0.01;
export const MARTIN_MULTIPLIER = 2;
