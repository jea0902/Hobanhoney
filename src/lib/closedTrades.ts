import { getSupabase } from "@/lib/supabase";
import type { ClosedTradeRecord } from "@/lib/bybitPrivate";
import { getWinRate } from "@/lib/positionMath";
import { logEvent } from "@/lib/logger";
import { findOpenedAt } from "@/lib/positionEpisodes";
import type { PositionEpisode } from "@/lib/positionEpisodes";

export async function upsertClosedTrades(records: ClosedTradeRecord[]) {
  if (records.length === 0) return;
  const supabase = getSupabase();
  await supabase.from("closed_trades").upsert(
    records.map((record) => ({
      order_id: record.orderId,
      symbol: record.symbol,
      closed_pnl: record.closedPnl,
      direction: record.direction,
      avg_entry_price: record.avgEntryPrice,
      entry_value: record.entryValue,
      leverage: record.leverage,
      closed_at: record.closedAt,
    })),
    { onConflict: "order_id" },
  );
}

// 체결 내역으로 찾은 포지션 구간에서 각 청산 기록의 진입 시각을 구해 채운다.
// upsert와 따로 하는 이유: opened_at 열이 아직 없는 DB에서도 청산 기록 저장 자체는 계속 되게 하려고.
export async function saveOpenedAt(records: ClosedTradeRecord[], episodes: PositionEpisode[]) {
  const supabase = getSupabase();
  for (const record of records) {
    const openedAt = findOpenedAt(episodes, record.symbol, Date.parse(record.closedAt));
    if (openedAt === null) continue;
    const { error } = await supabase
      .from("closed_trades")
      .update({ opened_at: new Date(openedAt).toISOString() })
      .eq("order_id", record.orderId);
    if (error) {
      logEvent("error", "closed_trades", "진입 시각 저장 실패", error.message);
      return;
    }
  }
}

interface DirectionStats {
  wins: number;
  draws: number;
  losses: number;
  total: number;
  winRate: number | null;
}

export interface WinRateStats extends DirectionStats {
  long: DirectionStats;
  short: DirectionStats;
}

export interface ClosedTradeRow {
  // 그 열을 안 불러온 조회에서는 없음
  order_id?: string;
  closed_pnl: number;
  direction: "Long" | "Short" | null;
  symbol: string;
  avg_entry_price: number | null;
  entry_value: number | null;
  leverage: number | null;
  closed_at: string;
  // 진입 시각. 체결 내역으로 나중에 채워서 비어 있을 수 있다(그 열을 안 불러온 조회에서는 없음).
  opened_at?: string | null;
}

// 이 시각 이후 청산된 기록 (매매 철칙 집계용).
export async function getClosedTradeRows(sinceIso: string): Promise<ClosedTradeRow[]> {
  const { data } = await getSupabase()
    .from("closed_trades")
    .select(
      "order_id, closed_pnl, direction, symbol, avg_entry_price, entry_value, leverage, closed_at, opened_at",
    )
    .gte("closed_at", new Date(sinceIso).toISOString());
  return (data ?? []) as ClosedTradeRow[];
}

export interface GroupedTrade {
  symbol: string;
  entryPrice: number | null;
  leverage: number | null;
  pnl: number;
  // 그 포지션에 들어간 증거금 = 진입 금액 ÷ 레버리지. 부분청산 조각들의 증거금을 합친 값.
  margin: number;
  direction: "Long" | "Short" | null;
  lastClosedAt: string;
  // 부분청산 조각들 중 가장 이른 진입 시각 (모르면 null)
  openedAt: string | null;
  // 진입 금액(USDT) 합계
  entryValue: number;
}

function marginOf(row: ClosedTradeRow) {
  return row.entry_value && row.leverage ? Number(row.entry_value) / Number(row.leverage) : 0;
}

// 포지션 하나가 여러 번 부분청산되면 orderId가 다른 별도 행으로 쌓이는데, 같은 진입가(avgEntryPrice)를
// 공유하는 행들은 사실 같은 포지션의 조각들이라 합산 손익 기준으로 1승/1패만 세야 한다.
export function groupIntoTrades(rows: ClosedTradeRow[]): GroupedTrade[] {
  const groups = new Map<string, GroupedTrade>();
  for (const row of rows) {
    const key = `${row.symbol}:${row.avg_entry_price}`;
    const existing = groups.get(key);
    if (existing) {
      existing.pnl += Number(row.closed_pnl);
      existing.margin += marginOf(row);
      existing.entryValue += Number(row.entry_value ?? 0);
      if (row.closed_at > existing.lastClosedAt) existing.lastClosedAt = row.closed_at;
      if (row.opened_at && (!existing.openedAt || row.opened_at < existing.openedAt)) {
        existing.openedAt = row.opened_at;
      }
    } else {
      groups.set(key, {
        symbol: row.symbol,
        entryPrice: row.avg_entry_price,
        leverage: row.leverage,
        pnl: Number(row.closed_pnl),
        margin: marginOf(row),
        direction: row.direction,
        lastClosedAt: row.closed_at,
        openedAt: row.opened_at ?? null,
        entryValue: Number(row.entry_value ?? 0),
      });
    }
  }
  return Array.from(groups.values());
}

type TradeResult = "win" | "draw" | "loss";

// 포지션 손익 ÷ 그 포지션 증거금이 -0.5% 이상 +0.5% 이하면 무승부.
function getTradeResult(trade: GroupedTrade): TradeResult {
  // 증거금 정보가 없는 행(진입 금액·레버리지 저장 전 기록)은 비율을 낼 수 없어서 손익 부호로만 가른다.
  if (trade.margin <= 0) return trade.pnl > 0 ? "win" : "loss";
  const returnPercent = (trade.pnl / trade.margin) * 100;
  if (returnPercent > 0.5) return "win";
  if (returnPercent < -0.5) return "loss";
  return "draw";
}

function toStats(results: TradeResult[]): DirectionStats {
  const wins = results.filter((result) => result === "win").length;
  const draws = results.filter((result) => result === "draw").length;
  const losses = results.filter((result) => result === "loss").length;
  return { wins, draws, losses, total: results.length, winRate: getWinRate(wins, losses) };
}

export async function getWinRateStats(): Promise<WinRateStats> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("closed_trades")
    .select("closed_pnl, direction, symbol, avg_entry_price, entry_value, leverage, closed_at");
  const trades = groupIntoTrades((data ?? []) as ClosedTradeRow[]).map((trade) => ({
    direction: trade.direction,
    result: getTradeResult(trade),
  }));
  const resultsOf = (direction?: "Long" | "Short") =>
    trades
      .filter((trade) => direction === undefined || trade.direction === direction)
      .map((trade) => trade.result);

  return {
    ...toStats(resultsOf()),
    long: toStats(resultsOf("Long")),
    short: toStats(resultsOf("Short")),
  };
}

export interface ClosedPosition {
  symbol: string;
  direction: "Long" | "Short" | null;
  entryPrice: number | null;
  leverage: number | null;
  result: TradeResult;
  // 포지션 손익 ÷ 증거금(%). 증거금을 모르는 옛 기록은 null.
  returnPercent: number | null;
  closedAt: string;
}

// 트레이더 페이지에 보여줄 종료된 포지션 (최신순). 승패는 getWinRateStats와 같은 기준.
export async function getClosedPositions(): Promise<ClosedPosition[]> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("closed_trades")
    .select("closed_pnl, direction, symbol, avg_entry_price, entry_value, leverage, closed_at");
  return groupIntoTrades((data ?? []) as ClosedTradeRow[])
    .map((trade) => ({
      symbol: trade.symbol,
      direction: trade.direction,
      entryPrice: trade.entryPrice === null ? null : Number(trade.entryPrice),
      leverage: trade.leverage === null ? null : Number(trade.leverage),
      result: getTradeResult(trade),
      returnPercent: trade.margin > 0 ? (trade.pnl / trade.margin) * 100 : null,
      closedAt: trade.lastClosedAt,
    }))
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt));
}

export interface PerformanceSummary {
  trades: number;
  // 손익이 0보다 큰 거래 수 (이익/손실 구분은 아래 summarize와 같이 손익 부호 기준).
  profitTrades: number;
  winRate: number | null;
  totalProfit: number;
  // 음수 합계.
  totalLoss: number;
  totalPnl: number;
  // 이익 거래가 없으면 null.
  avgProfit: number | null;
  // 손실 거래가 없으면 null. 음수.
  avgLoss: number | null;
  // 총이익 ÷ |총손실|. 손실이 없으면 null.
  profitFactor: number | null;
}

// 이익/손실 구분은 월별 성과(getMonthlyPnl)와 같이 손익 부호 기준 (승/무/패와는 별개).
function summarize(trades: GroupedTrade[]): PerformanceSummary {
  const profits = trades.filter((trade) => trade.pnl > 0).map((trade) => trade.pnl);
  const losses = trades.filter((trade) => trade.pnl <= 0).map((trade) => trade.pnl);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const totalProfit = sum(profits);
  const totalLoss = sum(losses);
  const results = trades.map(getTradeResult);

  return {
    trades: trades.length,
    profitTrades: profits.length,
    winRate: toStats(results).winRate,
    totalProfit,
    totalLoss,
    totalPnl: totalProfit + totalLoss,
    avgProfit: profits.length > 0 ? totalProfit / profits.length : null,
    avgLoss: losses.length > 0 ? totalLoss / losses.length : null,
    profitFactor: totalLoss < 0 ? totalProfit / -totalLoss : null,
  };
}

const RECENT_TRADE_COUNT = 20;

// 전체와 최근 20거래(마지막 청산 시각 기준)의 성과 요약.
export async function getPerformanceStats() {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("closed_trades")
    .select("closed_pnl, direction, symbol, avg_entry_price, entry_value, leverage, closed_at");
  const trades = groupIntoTrades((data ?? []) as ClosedTradeRow[]).sort((a, b) =>
    a.lastClosedAt.localeCompare(b.lastClosedAt),
  );
  return {
    all: summarize(trades),
    recent: summarize(trades.slice(-RECENT_TRADE_COUNT)),
  };
}

// 월 구분은 한국시간 기준. "2026-04" 형태.
export function toKstMonth(iso: string) {
  return new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export interface MonthlyPnl {
  month: string;
  profit: number;
  loss: number;
  total: number;
}

// 부분청산이 여러 달에 걸치면 포지션이 최종적으로 끝난 달(마지막 청산 시각)에 합산한다.
export async function getMonthlyPnl(): Promise<MonthlyPnl[]> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("closed_trades")
    .select("closed_pnl, direction, symbol, avg_entry_price, closed_at");
  const trades = groupIntoTrades((data ?? []) as ClosedTradeRow[]);

  const months = new Map<string, MonthlyPnl>();
  for (const trade of trades) {
    const month = toKstMonth(trade.lastClosedAt);
    const entry = months.get(month) ?? { month, profit: 0, loss: 0, total: 0 };
    if (trade.pnl > 0) entry.profit += trade.pnl;
    else entry.loss += trade.pnl;
    entry.total += trade.pnl;
    months.set(month, entry);
  }
  return Array.from(months.values());
}
