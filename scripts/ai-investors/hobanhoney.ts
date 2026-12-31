// AI 호반꿀: 박호두가 포지션을 열면 같은 종목·진입가로 반대 포지션을 잡고, 박호두가 닫을 때 같이 닫는다.
// AI 호따꿀: 호반꿀의 모든 거래를 반대로, 즉 박호두와 같은 방향으로 따라 한다 (같은 함수에 방향만 다르게 돌린다).
// AI 짭반꿀: 호반꿀과 같은 규칙으로 짭구의 반대 포지션을 잡는다.
// 박호두는 큰 레버리지로 자주 잃다가 큰 추세 한 번에 크게 먹는 스타일이라, 매번 시드의 10%만 넣고
// 레버리지도 박호두의 10%만 쓴다.
import {
  DEPOSIT_DAY,
  DEPOSIT_KRW,
  FUTURES_FEE,
  HOBANHONEY_AIS,
  HOBANHONEY_FOLLOW_FROM,
  HOBANHONEY_LEVERAGE_RATIO,
  HOBANHONEY_MARGIN_RATIO,
  MAINTENANCE_MARGIN,
  START,
} from "./config.ts";
import type { HobanhoneyAiId } from "./config.ts";
import { getTraderPositions, logEvent, saveResult } from "./db.ts";
import type { EquityRow, HoldingRow, TradeRow } from "./ledger.ts";
import { loadStoredMarket } from "./market.ts";
import type { Market } from "./market.ts";
import { fetchCandles } from "./sources.ts";
import type { Candle } from "./sources.ts";

const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

interface Followed {
  symbol: string; // DB 형식 "BTC/USDT"
  traderDirection: "Long" | "Short"; // 대상 트레이더의 방향
  direction: "Long" | "Short"; // 이 AI의 방향 (호반꿀·짭반꿀은 트레이더 반대, 호따꿀은 같음)
  leverage: number;
  entryPrice: number;
  openedAt: number;
  closedAt: number | null;
  exitPrice: number | null;
  // 이 시각 전의 1분봉까지만 강제청산을 판정한다 (열린 포지션은 null)
  liquidationCheckUntil: number | null;
  candles: Candle[];
}

interface OpenPosition {
  followed: Followed;
  quantity: number;
  margin: number;
  liquidationPrice: number;
}

type Event =
  | { time: number; order: 0; kind: "deposit" }
  | { time: number; order: 1; kind: "liquidation"; position: OpenPosition }
  | { time: number; order: 2; kind: "close"; followed: Followed }
  | { time: number; order: 3; kind: "open"; followed: Followed }
  | { time: number; order: 4; kind: "record"; date: string };

function kstDate(time: number) {
  return new Date(time + KST_OFFSET_MS).toISOString().slice(0, 10);
}

// 끝난 포지션의 1분봉은 다시 바뀌지 않는다. 포지션 에이전트는 계속 켜져 있으면서 박호두 기록이 바뀔 때마다
// 다시 계산하므로, 받은 것을 기억해 두고 새 포지션 것만 받는다 (매번 다 받으면 100번 넘게 불러서 1분 넘게 걸림).
const closedCandles = new Map<string, Candle[]>();

// 대상 트레이더 행 중 따라 할 수 있는 것: 아직 열려 있거나, 자동 기록이라 종료가격이 남은 것.
async function loadFollowed(now: number, ai: HobanhoneyAiId) {
  const { target, mirror } = HOBANHONEY_AIS[ai];
  const rows = await getTraderPositions(target, HOBANHONEY_FOLLOW_FROM);
  const followed: Followed[] = [];
  for (const row of rows) {
    const exitPrice = Number(row.result_note?.match(/종료가격 ([\d.]+)/)?.[1] ?? NaN);
    const isOpen = row.result === null;
    if (!row.symbol || !row.entry_price || !row.leverage || (!isOpen && Number.isNaN(exitPrice)))
      continue;

    // 관리자가 종료가격을 오독으로 표시한 기록은 실제 손익을 알 수 없다 (2026-10-22 짭구 SOXL: 84.59 → 1.18).
    if (row.result_note?.includes("오독")) continue;

    const openedAt = Date.parse(row.created_at);
    const closedAt = isOpen ? null : Date.parse(row.result_recorded_at!);
    const cacheKey = `${row.symbol}|${openedAt}|${closedAt}`;
    const candles =
      closedCandles.get(cacheKey) ??
      (await fetchCandles(row.symbol.replace("/", ""), openedAt, closedAt ?? now));
    if (candles && closedAt !== null) closedCandles.set(cacheKey, candles);
    if (!candles) {
      // 강제청산 여부를 판정할 수 없으면 따라 하지 않는다.
      await logEvent(
        "error",
        "Bybit 1분봉이 없어 AI 호반꿀·호따꿀·짭반꿀이 따라 하지 않음",
        `${target} ${row.symbol} ${row.created_at}`,
      );
      continue;
    }
    // 에이전트는 종료를 몇 분~수십 분 늦게 기록한다. 박호두는 종료가격에서 닫았으니 그 가격에 마지막으로 닿은 1분봉 뒤로는
    // 이미 닫힌 포지션이다 (2026-10-24 IRYS: 04:08쯤 0.145에 닫았는데 04:24에 기록 → 그 사이 급등으로 AI만 강제청산됨).
    const lastAtExit = isOpen
      ? undefined
      : candles.findLast((c) => c.time < closedAt! && c.low <= exitPrice && exitPrice <= c.high);
    followed.push({
      symbol: row.symbol,
      traderDirection: row.direction,
      direction: mirror ? (row.direction === "Long" ? "Short" : "Long") : row.direction,
      // 화면에 그대로 찍히므로 소수 첫째 자리까지만 (19 × 0.1이 1.9000000000000001로 나오는 것 방지)
      leverage: Math.max(1, Math.round(Number(row.leverage) * HOBANHONEY_LEVERAGE_RATIO * 10) / 10),
      entryPrice: Number(row.entry_price),
      openedAt,
      closedAt,
      exitPrice: isOpen ? null : exitPrice,
      // 종료가격에 닿은 봉을 못 찾으면(종료가격을 잘못 읽은 경우 등) 기록된 종료 시각까지 본다.
      liquidationCheckUntil: isOpen ? null : lastAtExit ? lastAtExit.time + 60_000 : closedAt,
      candles,
    });
  }
  return followed;
}

function profit(position: OpenPosition, price: number) {
  const sign = position.followed.direction === "Long" ? 1 : -1;
  return sign * position.quantity * (price - position.followed.entryPrice);
}

// 미실현 손익은 그 시각 직전 1분봉 종가로. 증거금보다 더 잃을 수는 없다.
function valueAt(position: OpenPosition, time: number) {
  const candle = position.followed.candles.findLast((c) => c.time <= time);
  const price = candle?.close ?? position.followed.entryPrice;
  return Math.max(0, position.margin + profit(position, price));
}

// 격리 마진 기준 강제청산가: 증거금(1/레버리지)에서 유지증거금을 뺀 만큼 불리하게 움직이면 청산.
function liquidationPrice(direction: "Long" | "Short", entry: number, leverage: number) {
  const move = 1 / leverage - MAINTENANCE_MARGIN;
  return direction === "Long" ? entry * (1 - move) : entry * (1 + move);
}

export async function runHobanhoney(market: Market, ai: HobanhoneyAiId) {
  const { target, mirror } = HOBANHONEY_AIS[ai];
  const now = Date.now();
  const followed = await loadFollowed(now, ai);

  const events: Event[] = [];
  // 매월 10일 00:00 (KST) 입금
  for (
    let month = new Date(`${START.slice(0, 7)}-01T00:00:00Z`);
    ;
    month.setUTCMonth(month.getUTCMonth() + 1)
  ) {
    const time = Date.parse(
      `${month.toISOString().slice(0, 7)}-${String(DEPOSIT_DAY).padStart(2, "0")}T00:00:00+09:00`,
    );
    if (time > now) break;
    if (time >= Date.parse(`${START}T00:00:00+09:00`))
      events.push({ time, order: 0, kind: "deposit" });
  }
  for (const f of followed) {
    events.push({ time: f.openedAt, order: 3, kind: "open", followed: f });
    if (f.closedAt !== null)
      events.push({ time: f.closedAt, order: 2, kind: "close", followed: f });
  }
  // 하루 끝(KST)마다 자산 기록, 오늘은 지금 시각으로
  for (let time = Date.parse(`${START}T23:59:59+09:00`); ; time += DAY_MS) {
    events.push({
      time: Math.min(time, now),
      order: 4,
      kind: "record",
      date: kstDate(Math.min(time, now)),
    });
    if (time >= now) break;
  }
  const sortEvents = () => events.sort((a, b) => a.time - b.time || a.order - b.order);
  sortEvents();

  let cash = 0;
  let invested = 0;
  const open = new Map<Followed, OpenPosition>();
  const trades: TradeRow[] = [];
  const equity: EquityRow[] = [];

  const trade = (
    position: OpenPosition,
    time: number,
    closing: boolean,
    price: number,
    reason: string,
  ) => {
    const long = position.followed.direction === "Long";
    trades.push({
      ai,
      traded_at: new Date(time).toISOString(),
      symbol: position.followed.symbol,
      side: closing ? (long ? "sell" : "cover") : long ? "buy" : "short",
      quantity: position.quantity,
      price,
      leverage: position.followed.leverage,
      reason,
    });
  };

  while (events.length > 0) {
    const event = events.shift()!;
    if (event.kind === "deposit") {
      const usd = DEPOSIT_KRW / market.price("KRW=X", kstDate(event.time))!;
      cash += usd;
      invested += usd;
    } else if (event.kind === "open") {
      const f = event.followed;
      const seed = cash + [...open.values()].reduce((sum, p) => sum + p.margin, 0);
      // 수수료(진입 금액 × 0.055%)까지 현금으로 낼 수 있는 만큼만
      const margin = Math.min(
        seed * HOBANHONEY_MARGIN_RATIO,
        cash / (1 + f.leverage * FUTURES_FEE),
      );
      if (margin < 1) continue;
      const position: OpenPosition = {
        followed: f,
        quantity: (margin * f.leverage) / f.entryPrice,
        margin,
        liquidationPrice: liquidationPrice(f.direction, f.entryPrice, f.leverage),
      };
      cash -= margin + margin * f.leverage * FUTURES_FEE;
      open.set(f, position);
      trade(
        position,
        event.time,
        false,
        f.entryPrice,
        `${target} ${f.traderDirection === "Long" ? "롱" : "숏"} ${mirror ? "반대" : "따라"} 진입 (증거금 $${margin.toFixed(2)}, 시드의 10%, 레버리지 ${f.leverage.toFixed(1)}배)`,
      );

      // 진입 다음 분부터 박호두가 실제로 닫았을 시각까지 1분봉 고가·저가가 강제청산가에 닿았는지 본다.
      const hit = f.candles.find(
        (c) =>
          c.time > event.time &&
          (f.liquidationCheckUntil === null || c.time < f.liquidationCheckUntil) &&
          (f.direction === "Long"
            ? c.low <= position.liquidationPrice
            : c.high >= position.liquidationPrice),
      );
      if (hit) {
        events.push({ time: hit.time, order: 1, kind: "liquidation", position });
        sortEvents();
      }
    } else if (event.kind === "liquidation") {
      const position = event.position;
      if (!open.has(position.followed)) continue;
      open.delete(position.followed);
      trade(
        position,
        event.time,
        true,
        position.liquidationPrice,
        `강제청산 (증거금 $${position.margin.toFixed(2)} 손실)`,
      );
    } else if (event.kind === "close") {
      const position = open.get(event.followed);
      if (!position) continue; // 현금이 모자라 안 땄거나, 이미 강제청산됨
      open.delete(event.followed);
      const exit = event.followed.exitPrice!;
      const pnl = profit(position, exit);
      cash += Math.max(0, position.margin + pnl) - position.quantity * exit * FUTURES_FEE;
      trade(
        position,
        event.time,
        true,
        exit,
        `${target} 종료 따라 청산 (손익 ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)})`,
      );
    } else {
      const holdingValue = [...open.values()].reduce((sum, p) => sum + valueAt(p, event.time), 0);
      // 같은 날 기록이 두 번(마지막 날) 생기지 않게 덮어쓴다.
      if (equity.at(-1)?.date === event.date) equity.pop();
      equity.push({
        ai,
        date: event.date,
        cash,
        equity: cash + holdingValue,
        invested,
      });
    }
  }

  const holdings: HoldingRow[] = [...open.values()].map((p) => ({
    ai,
    symbol: p.followed.symbol,
    quantity: p.followed.direction === "Long" ? p.quantity : -p.quantity,
    avg_price: p.followed.entryPrice,
    leverage: p.followed.leverage,
    opened_at: new Date(p.followed.openedAt).toISOString(),
    value: valueAt(p, now),
  }));
  return { trades, holdings, equity, cash, invested };
}

// 포지션 에이전트가 박호두·짭구 기록을 바꾼 뒤 부른다. 매일 도는 전체 계산을 기다리면 화면에 하루 늦게 나와서.
// 이 AI들은 입금 환율만 시세가 필요해서, 출처에서 새로 받지 않고 DB에 쌓인 환율로 계산한다.
export async function refreshHobanhoney() {
  // 없으면 1분봉을 하나도 못 받아 모든 포지션을 건너뛴 결과(거래 0건)로 덮어쓰게 된다.
  if (!process.env.SITE_URL || !process.env.CRON_SECRET)
    throw new Error("SITE_URL·CRON_SECRET 환경변수가 없어 1분봉을 받을 수 없음");
  const market = await loadStoredMarket(["KRW=X"]);
  for (const ai of Object.keys(HOBANHONEY_AIS) as HobanhoneyAiId[]) {
    await saveResult({ ai, ...(await runHobanhoney(market, ai)) });
  }
}
