import { kstDate } from "@/lib/balanceSnapshots";
import type { BalanceSnapshot } from "@/lib/balanceSnapshots";
import type { ClosedTradeRecord, OwnerPosition } from "@/lib/bybitPrivate";
import type { StoredCashFlow } from "@/lib/cashFlows";
import { groupIntoTrades } from "@/lib/closedTrades";
import type { ClosedTradeRow, GroupedTrade } from "@/lib/closedTrades";
import {
  isDollarCoin,
  isStopLossHit,
  judgeStopLoss,
  judgeWeight,
  STOP_LOSS_TARGET,
} from "@/lib/principleCompliance";

// 운영자 매매 철칙 집계 (2026-12-01 진입분부터). 판정 기준은 운영자가 정한 것이라 바꿀 때 먼저 확인할 것.
export const RULES_START = "2026-12-01T00:00:00+09:00";
const RULES_START_MS = Date.parse(RULES_START);
// 철칙 위반 횟수와 2027년 목표(150회)는 이날 진입분부터 센다.
const GOAL_START_MS = Date.parse("2027-01-01T00:00:00+09:00");
const MAX_OPEN_POSITIONS = 3;
// 하루에 SL 2번, 한 주에 SL 6번이면 한도 도달. 금액으로는 SL 1번 = 시드의 1.5%.
const DAY_STOP_LOSSES = 2;
const WEEK_STOP_LOSSES = 6;
// 익절 +22.5%(증거금 대비). 허용 폭 3%p는 시드 기준 0.3%p를 비중 10%로 환산한 값으로, 손절 허용 폭과 같은 크기.
const TAKE_PROFIT_TARGET = 22.5;
const TAKE_PROFIT_TOLERANCE = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export const VIOLATIONS = [
  "비중 10% 초과",
  "동시 보유 3개 초과",
  "손실한도 도달 후 진입",
  "손절 기준 이탈",
  "조기 익절",
] as const;
export type Violation = (typeof VIOLATIONS)[number];

export interface JudgedTrade extends GroupedTrade {
  pnlPercent: number | null;
  violations: Violation[];
}

export interface LossLimit {
  maxStopLosses: number;
  stopLosses: number;
  limitPercent: number;
  realizedPercent: number;
  remainingPercent: number;
  remainingUsd: number;
  reached: boolean;
}

function dayStart(ms: number) {
  return Date.parse(`${kstDate(new Date(ms).toISOString())}T00:00:00+09:00`);
}

function weekStart(ms: number) {
  const start = dayStart(ms);
  // 한국시간 요일. 월요일이 0이 되게 맞춘다.
  const weekday = (new Date(start + 9 * 60 * 60 * 1000).getUTCDay() + 6) % 7;
  return start - weekday * DAY_MS;
}

function netFlow(cashFlows: StoredCashFlow[], fromMs: number, toMs: number) {
  return cashFlows
    .filter((flow) => {
      const at = Date.parse(flow.occurredAt);
      return isDollarCoin(flow) && at > fromMs && at <= toMs;
    })
    .reduce((sum, flow) => sum + (flow.type === "deposit" ? flow.amount : -flow.amount), 0);
}

// 그 시각 직전 스냅샷의 총자산 + 그 뒤 입출금. 입금 직후 진입한 거래가 입금 전 자산으로 계산돼
// 비중 초과로 잘못 잡히지 않게 하려고 입출금을 더한다. snapshots는 오래된 순이어야 한다.
function equityAt(snapshots: BalanceSnapshot[], cashFlows: StoredCashFlow[], ms: number) {
  const before = snapshots.filter((snapshot) => Date.parse(snapshot.recordedAt) <= ms);
  const last = before[before.length - 1];
  const next = snapshots[before.length];
  // 수집이 멈췄던 기간(2026-11 사이트 정지)처럼 직전 기록이 하루 넘게 오래됐으면 바로 다음 기록에서 거꾸로 계산한다.
  const isLastFresh = last && ms - Date.parse(last.recordedAt) <= DAY_MS;
  const base = isLastFresh ? last : (next ?? last);
  if (!base) return null;
  const baseMs = Date.parse(base.recordedAt);
  const equity =
    baseMs <= ms
      ? base.totalEquity + netFlow(cashFlows, baseMs, ms)
      : base.totalEquity - netFlow(cashFlows, ms, baseMs);
  return equity > 0 ? equity : null;
}

// 6시간마다 쌓이는 DB 기록에 방금 끝난 거래(Bybit 실시간)를 합친다. 겹치면 진입 시각이 있는 DB 쪽을 쓴다.
export function mergeLiveTrades(rows: ClosedTradeRow[], live: ClosedTradeRecord[]) {
  const saved = new Set(rows.map((row) => row.order_id));
  const added: ClosedTradeRow[] = live
    .filter((record) => !saved.has(record.orderId))
    .map((record) => ({
      order_id: record.orderId,
      symbol: record.symbol,
      closed_pnl: record.closedPnl,
      direction: record.direction,
      avg_entry_price: record.avgEntryPrice,
      entry_value: record.entryValue,
      leverage: record.leverage,
      closed_at: record.closedAt,
    }));
  return [...rows, ...added];
}

export function computeTradingRules({
  rows,
  positions,
  snapshots,
  cashFlows,
  now,
}: {
  rows: ClosedTradeRow[];
  positions: OwnerPosition[];
  snapshots: BalanceSnapshot[];
  cashFlows: StoredCashFlow[];
  now: number;
}) {
  // 부분청산만 되고 아직 열려 있는 포지션은 끝난 매매로 세지 않는다.
  const closed = groupIntoTrades(rows)
    .filter(
      (trade) =>
        !positions.some(
          (position) =>
            position.symbol === trade.symbol &&
            position.direction === trade.direction &&
            Date.parse(trade.lastClosedAt) >= Date.parse(position.openedAt),
        ),
    )
    .map((trade) => {
      const enteredMs = Date.parse(trade.openedAt ?? trade.lastClosedAt);
      const equity = equityAt(snapshots, cashFlows, enteredMs);
      return {
        ...trade,
        enteredMs,
        closedMs: Date.parse(trade.lastClosedAt),
        equity,
        pnlPercent: equity === null ? null : (trade.pnl / equity) * 100,
      };
    })
    .sort((a, b) => a.closedMs - b.closedMs);

  // start부터 until까지 끝난 거래로 손실한도를 얼마나 썼는지. 실현손익만 본다.
  function lossLimit(start: number, until: number, maxStopLosses: number): LossLimit | null {
    const seed = equityAt(snapshots, cashFlows, start);
    if (seed === null) return null;
    const realized = rows
      .filter((row) => {
        const at = Date.parse(row.closed_at);
        return at >= start && at < until;
      })
      .reduce((sum, row) => sum + Number(row.closed_pnl), 0);
    const stopLosses = closed.filter(
      (trade) =>
        trade.closedMs >= start &&
        trade.closedMs < until &&
        trade.pnlPercent !== null &&
        isStopLossHit(trade.pnlPercent),
    ).length;
    const limitPercent = maxStopLosses * STOP_LOSS_TARGET;
    const realizedPercent = (realized / seed) * 100;
    const reached = stopLosses >= maxStopLosses || realizedPercent <= -limitPercent;
    // 번 날에도 한도가 원래보다 늘어나지는 않게 한다.
    const remainingPercent = reached ? 0 : Math.min(limitPercent, limitPercent + realizedPercent);
    return {
      maxStopLosses,
      stopLosses,
      limitPercent,
      realizedPercent,
      remainingPercent,
      remainingUsd: (remainingPercent / 100) * seed,
      reached,
    };
  }

  const dayLimit = (ms: number) => lossLimit(dayStart(ms), ms, DAY_STOP_LOSSES);
  const weekLimit = (ms: number) => lossLimit(weekStart(ms), ms, WEEK_STOP_LOSSES);

  const trades: JudgedTrade[] = closed
    .filter((trade) => trade.enteredMs >= RULES_START_MS)
    .map((trade) => {
      const violations: Violation[] = [];
      const openAtEntry =
        closed.filter(
          (other) => other.enteredMs < trade.enteredMs && other.closedMs > trade.enteredMs,
        ).length +
        positions.filter((position) => Date.parse(position.openedAt) < trade.enteredMs).length;

      if (trade.equity !== null && !judgeWeight((trade.margin / trade.equity) * 100)) {
        violations.push("비중 10% 초과");
      }
      if (openAtEntry >= MAX_OPEN_POSITIONS) violations.push("동시 보유 3개 초과");
      if (dayLimit(trade.enteredMs)?.reached || weekLimit(trade.enteredMs)?.reached) {
        violations.push("손실한도 도달 후 진입");
      }
      if (trade.pnl < 0 && trade.pnlPercent !== null && !judgeStopLoss(trade.pnlPercent)) {
        violations.push("손절 기준 이탈");
      }
      if (
        trade.pnl > 0 &&
        trade.margin > 0 &&
        (trade.pnl / trade.margin) * 100 < TAKE_PROFIT_TARGET - TAKE_PROFIT_TOLERANCE
      ) {
        violations.push("조기 익절");
      }
      return { ...trade, violations };
    });

  const goalTrades = trades.filter(
    (trade) => Date.parse(trade.openedAt ?? trade.lastClosedAt) >= GOAL_START_MS,
  );
  const violated = goalTrades.filter((trade) => trade.violations.length > 0);
  const lastViolation = trades.map((trade) => trade.violations.length > 0).lastIndexOf(true);
  const percents = trades.flatMap((trade) => (trade.pnlPercent === null ? [] : trade.pnlPercent));
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

  return {
    tradeCount: trades.length,
    tradeCount2027: goalTrades.length,
    streak: trades.length - 1 - lastViolation,
    violated: violated.reverse(),
    violationCounts: VIOLATIONS.map((name) => ({
      name,
      count: violated.filter((trade) => trade.violations.includes(name)).length,
    })),
    averagePnl: trades.length > 0 ? sum(trades.map((trade) => trade.pnl)) / trades.length : null,
    averagePercent: percents.length > 0 ? sum(percents) / percents.length : null,
    drawdown: computeDrawdown(snapshots, cashFlows),
    today: dayLimit(now),
    week: weekLimit(now),
  };
}

// 집계 시작 뒤 고점 대비 최대 하락률(%)과 지금 하락률. 입출금은 수익·손실이 아니므로 구간마다 빼고 이어 붙인다.
function computeDrawdown(snapshots: BalanceSnapshot[], cashFlows: StoredCashFlow[]) {
  const [first, ...points] = snapshots.filter((s) => Date.parse(s.recordedAt) >= RULES_START_MS);
  if (!first) return null;

  let previous = first.totalEquity;
  let previousMs = Date.parse(first.recordedAt);
  let index = 1;
  let peak = 1;
  let max = 0;
  for (const point of points) {
    const at = Date.parse(point.recordedAt);
    index *= (point.totalEquity - netFlow(cashFlows, previousMs, at)) / previous;
    peak = Math.max(peak, index);
    max = Math.min(max, index / peak - 1);
    previous = point.totalEquity;
    previousMs = at;
  }
  return { maxPercent: max * 100, currentPercent: (index / peak - 1) * 100 };
}
