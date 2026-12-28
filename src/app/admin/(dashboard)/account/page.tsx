import AutoRefresh from "@/components/AutoRefresh";
import BalanceChart from "@/components/founder/BalanceChart";
import MonthlyPerformance from "@/components/founder/MonthlyPerformance";
import RecentVsAllChart from "@/components/founder/RecentVsAllChart";
import { getClosedPnl, getOwnerBalance, getOwnerPositions } from "@/lib/bybitPrivate";
import type { OwnerPosition } from "@/lib/bybitPrivate";
import { getBalanceSnapshots } from "@/lib/balanceSnapshots";
import { getCashFlows } from "@/lib/cashFlows";
import {
  getClosedTradeRows,
  getMonthlyPnl,
  getPerformanceStats,
  getWinRateStats,
} from "@/lib/closedTrades";
import type { PerformanceSummary } from "@/lib/closedTrades";
import { getJournalEntries } from "@/lib/tradeJournal";
import { getUsdtKrwRate } from "@/lib/bithumb";
import { displaySymbol } from "@/lib/symbol";
import { getSupabase } from "@/lib/supabase";
import { computeTradingRules, mergeLiveTrades, RULES_START } from "@/lib/tradingRules";
import NoteSection from "./NoteSection";
import type { NoteRow } from "./NoteSection";
import RulesSection from "./RulesSection";

export const dynamic = "force-dynamic";

function formatUsd(n: number) {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function formatPercent(n: number) {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

function formatKrw(usd: number, rate: number) {
  const sign = usd > 0 ? "+" : "";
  return `${sign}${Math.round(usd * rate).toLocaleString("ko-KR")}원`;
}

// 운영자 매매 대시보드(매매원칙·계좌·열린 포지션·잔액 추이·성과 분석). 예전 /founder 페이지를 관리자 전용으로 옮긴 것 (2026-10-31),
// 이름을 "운영자 계좌"에서 바꾸고 순서를 재배치함 (2026-12, TODO 47 A3). 주소는 /admin/account 그대로.
// 누구나 보는 운영자 기록(승률·종료 포지션)은 /traders/다크페페.
export default async function AdminAccountPage() {
  const now = Date.now();
  const [
    balance,
    positions,
    snapshots,
    cashFlows,
    winRateStats,
    monthlyPnl,
    performance,
    journalEntries,
    krwRate,
    notesResult,
    closedRows,
    liveTrades,
  ] = await Promise.all([
    getOwnerBalance(),
    getOwnerPositions(),
    getBalanceSnapshots(),
    getCashFlows(),
    getWinRateStats(),
    getMonthlyPnl(),
    getPerformanceStats(),
    getJournalEntries(),
    getUsdtKrwRate(),
    getSupabase().from("founder_notes").select("id, kind, content").order("created_at"),
    getClosedTradeRows(RULES_START),
    // DB는 6시간마다 쌓이므로, 손실한도에 방금 끝난 거래가 들어가게 이번 주(최대 7일) 청산은 직접 조회한다.
    getClosedPnl(now - 7 * 24 * 60 * 60 * 1000, now),
  ]);
  const rules = computeTradingRules({
    rows: mergeLiveTrades(closedRows, liveTrades ?? []),
    positions: positions ?? [],
    snapshots,
    cashFlows,
    now,
  });
  const notes = (notesResult.data ?? []) as NoteRow[];
  // null(SL 여부를 알 수 없음)은 경고하지 않는다.
  const positionsWithoutStopLoss = (positions ?? []).filter(
    (position) => position.hasStopLoss === false,
  );

  return (
    <div className="mx-auto max-w-6xl">
      <AutoRefresh intervalMs={10000} />
      <h1 className="glow-gold mb-4 text-lg font-bold text-brand-gold">운영자 매매 대시보드</h1>

      {positions === null && (
        // Bybit 조회가 실패하면 열린 포지션이 없는 것처럼 보이지 않게 따로 알린다.
        <p className="mb-4 rounded-2xl border border-amber-500 bg-amber-50 p-4 text-sm font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          Bybit 포지션 조회 실패 — 열린 포지션이 없는 것이 아님 (로그 확인)
        </p>
      )}

      {positionsWithoutStopLoss.length > 0 && (
        // "SL은 절대 건드리지 말 것" 원칙 위반을 놓치지 않게 맨 위에서 깜빡인다 (동작 줄이기 설정이면 깜빡임 없음).
        <div className="mb-4 rounded-2xl border-2 border-red-500 bg-red-50 p-4 motion-safe:animate-pulse dark:bg-red-950/40">
          <p className="text-sm font-extrabold text-red-600 dark:text-red-400 sm:text-base">
            🚨 SL 없는 포지션 {positionsWithoutStopLoss.length}개
          </p>
          <p className="mt-1 text-xs text-red-600 dark:text-red-300 sm:text-sm">
            {positionsWithoutStopLoss.map((position) => displaySymbol(position.symbol)).join(", ")}
          </p>
        </div>
      )}

      <RulesSection rules={rules} limitsAvailable={liveTrades !== null && positions !== null} />

      <NoteSection
        kind="principle"
        title="매매원칙"
        subtitle="리스크 관리는 의지가 아니라 구조적으로 설계"
        notes={notes.filter((note) => note.kind === "principle")}
      />
      <NoteSection
        kind="strategy"
        title="전략"
        notes={notes.filter((note) => note.kind === "strategy")}
      />

      <h2 className="glow-gold mb-3 text-base font-bold text-brand-gold">운영자 계좌</h2>
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard
          label="총자산"
          value={
            balance
              ? `$${balance.totalEquity.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
              : "—"
          }
          sub={
            balance && krwRate
              ? `(${Math.round(balance.totalEquity * krwRate).toLocaleString("ko-KR")}원)`
              : undefined
          }
        />
        <StatCard
          label="미실현손익"
          value={balance ? `${formatUsd(balance.totalUnrealizedPnl)} USDT` : "—"}
          sub={
            balance && krwRate ? `(${formatKrw(balance.totalUnrealizedPnl, krwRate)})` : undefined
          }
          color={
            balance
              ? balance.totalUnrealizedPnl >= 0
                ? "text-red-500"
                : "text-blue-500"
              : undefined
          }
        />
        <StatCard label="열린 포지션" value={String(positions?.length ?? 0)} />
      </div>

      <div className="mb-6 flex flex-col gap-3">
        <h2 className="glow-gold text-base font-bold text-brand-gold">실시간 포지션</h2>
        {!positions || positions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-400 dark:border-gray-700 dark:bg-gray-900">
            지금 열린 포지션 없음
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {positions.map((position) => (
              <PositionCard key={position.symbol} position={position} krwRate={krwRate} />
            ))}
          </div>
        )}
      </div>
      <div className="mb-6 flex flex-col gap-3">
        <h2 className="glow-gold text-base font-bold text-brand-gold">잔액 추이</h2>
        <BalanceChart snapshots={snapshots} cashFlows={cashFlows} />
      </div>

      <h2 className="glow-gold mb-3 text-base font-bold text-brand-gold">성과 분석</h2>
      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard
          label="롱 승률"
          value={winRateText(winRateStats.long.winRate)}
          sub={recordText(winRateStats.long)}
          color={winRateColor(winRateStats.long.winRate)}
        />
        <StatCard
          label="숏 승률"
          value={winRateText(winRateStats.short.winRate)}
          sub={recordText(winRateStats.short)}
          color={winRateColor(winRateStats.short.winRate)}
        />
        <StatCard
          label="총 실현손익"
          value={`${formatUsd(performance.all.totalPnl)} USDT`}
          sub={krwRate ? `(${formatKrw(performance.all.totalPnl, krwRate)})` : undefined}
          color={performance.all.totalPnl >= 0 ? "text-red-500" : "text-blue-500"}
        />
        <StatCard
          label="평균 이익"
          value={
            performance.all.avgProfit === null
              ? "—"
              : `${formatUsd(performance.all.avgProfit)} USDT`
          }
          color="text-red-500"
        />
        <StatCard
          label="평균 손실"
          value={
            performance.all.avgLoss === null ? "—" : `${formatUsd(performance.all.avgLoss)} USDT`
          }
          color="text-blue-500"
        />
        <StatCard
          label="누적 손익비"
          value={
            performance.all.profitFactor === null ? "—" : performance.all.profitFactor.toFixed(2)
          }
          footnote={`총이익 ${formatUsd(performance.all.totalProfit)} / 총손실 ${formatUsd(performance.all.totalLoss)}`}
        />
      </div>
      <TargetPanel summary={performance.all} />
      <div className="mb-6">
        <RecentVsAllChart recent={performance.recent} all={performance.all} />
      </div>

      <div className="mb-6 flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">월별 성과</h2>
          <p className="mt-1 text-xs text-gray-400">
            실현손익 기준 · 시드 = 월초 자산 + 그 달 입금 (USDT)
          </p>
        </div>
        <MonthlyPerformance
          monthlyPnl={monthlyPnl}
          cashFlows={cashFlows}
          snapshots={snapshots}
          journalEntries={journalEntries}
        />
      </div>
    </div>
  );
}

function winRateText(winRate: number | null) {
  return winRate === null ? "—" : `${winRate.toFixed(0)}%`;
}

function winRateColor(winRate: number | null) {
  if (winRate === null) return undefined;
  return winRate >= 50 ? "text-red-500" : "text-blue-500";
}

function recordText(stats: { total: number; wins: number; draws: number; losses: number }) {
  return stats.total > 0 ? `(${stats.wins}승 ${stats.draws}무 ${stats.losses}패)` : undefined;
}

const TARGET_PROFIT_FACTOR = 2;

// 지금 평균 이익·손실 크기가 그대로라고 가정하고, 누적 손익비가 목표(2)가 되려면 무엇이 더 필요한지 보여준다.
// 이익/손실 구분은 손익 부호 기준이라 위쪽 승/무/패 승률과 기준이 다르다.
function TargetPanel({ summary }: { summary: PerformanceSummary }) {
  const { avgProfit, avgLoss, profitFactor, totalProfit, totalLoss, profitTrades, trades } =
    summary;
  const lossSize = avgLoss === null ? null : -avgLoss;
  // 필요 승률 = 2 × 평균손실 ÷ (평균이익 + 2 × 평균손실)
  const requiredWinRate =
    avgProfit === null || lossSize === null
      ? null
      : ((TARGET_PROFIT_FACTOR * lossSize) / (avgProfit + TARGET_PROFIT_FACTOR * lossSize)) * 100;
  const currentWinRate = trades > 0 ? (profitTrades / trades) * 100 : null;
  // 필요 추가 이익 = 2 × 총손실 − 총이익
  const extraProfit = TARGET_PROFIT_FACTOR * -totalLoss - totalProfit;
  const progress = profitFactor === null ? 0 : Math.min(profitFactor / TARGET_PROFIT_FACTOR, 1);

  return (
    <section className="panel mb-6 rounded-2xl p-4 sm:p-5">
      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
        목표 손익비 {TARGET_PROFIT_FACTOR}
      </h3>

      <div className="mt-3">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-gray-400">현재 누적 손익비</span>
          <span className="font-bold text-gray-900 dark:text-gray-100">
            {profitFactor === null ? "—" : profitFactor.toFixed(2)} /{" "}
            {TARGET_PROFIT_FACTOR.toFixed(2)}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-800">
          <div className="h-full bg-brand-cyan" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-gray-400">필요 승률 (이익 거래 비율)</dt>
          <dd className="mt-1 font-bold text-gray-900 dark:text-gray-100">
            {requiredWinRate === null ? "—" : `${requiredWinRate.toFixed(0)}%`}
            <span className="ml-2 font-normal text-gray-400">
              현재 {currentWinRate === null ? "—" : `${currentWinRate.toFixed(0)}%`}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-gray-400">필요 추가 이익</dt>
          <dd className="mt-1 font-bold text-gray-900 dark:text-gray-100">
            {trades === 0 ? "—" : extraProfit <= 0 ? "달성" : `${formatUsd(extraProfit)} USDT`}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-gray-500">
        지금 평균 이익·손실 크기가 유지된다고 가정한 값. 이익/손실은 손익 부호 기준이라 승/무/패
        승률과 다름.
      </p>
    </section>
  );
}

function StatCard({
  label,
  value,
  sub,
  color,
  footnote,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  footnote?: string;
}) {
  return (
    <div className="panel rounded-2xl p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`mt-2 text-xl font-extrabold ${color ?? "text-gray-900 dark:text-gray-100"}`}>
        {value}
      </p>
      {sub && <p className="mt-1 text-base font-bold text-gray-500 dark:text-gray-400">{sub}</p>}
      {footnote && <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">{footnote}</p>}
    </div>
  );
}

function PositionCard({ position, krwRate }: { position: OwnerPosition; krwRate: number | null }) {
  const directionColor = position.direction === "Long" ? "text-red-500" : "text-blue-500";
  const pnlColor = position.unrealizedPnl >= 0 ? "text-red-500" : "text-blue-500";
  const noStopLoss = position.hasStopLoss === false;

  return (
    <div
      className={`rounded-2xl p-4 ${
        noStopLoss ? "border-2 border-red-500 bg-red-950/40" : "panel"
      }`}
    >
      <span className="text-base font-semibold text-gray-900 dark:text-gray-100 sm:text-lg">
        {displaySymbol(position.symbol)}{" "}
        <span className={`font-bold ${directionColor}`}>{position.direction}</span>
        {noStopLoss && (
          <span className="ml-2 rounded-full bg-red-500 px-2 py-0.5 align-middle text-xs font-bold text-white motion-safe:animate-pulse">
            SL 없음
          </span>
        )}
      </span>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className={`shrink-0 text-lg font-extrabold sm:text-xl ${pnlColor}`}>
          {formatPercent(position.returnOnEquityPercent)}
        </p>
        <p className={`text-right text-base font-semibold ${pnlColor}`}>
          {formatUsd(position.unrealizedPnl)} USDT
          {krwRate && (
            <>
              {" "}
              <span className="whitespace-nowrap">
                ({formatKrw(position.unrealizedPnl, krwRate)})
              </span>
            </>
          )}
        </p>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400 sm:grid-cols-4 sm:text-base">
        <span>진입 {position.entryPrice.toLocaleString("en-US")}</span>
        <span>현재 {position.currentPrice.toLocaleString("en-US")}</span>
        <span>레버리지 {position.leverage}x</span>
        <span>
          청산가{" "}
          {position.liquidationPrice ? position.liquidationPrice.toLocaleString("en-US") : "—"}
        </span>
      </div>
    </div>
  );
}
