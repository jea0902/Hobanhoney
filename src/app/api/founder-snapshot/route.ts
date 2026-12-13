import { NextResponse } from "next/server";
import {
  getOwnerBalance,
  getDeposits,
  getWithdrawals,
  getClosedPnl,
  getExecutions,
} from "@/lib/bybitPrivate";
import type { CashFlowRecord, ClosedTradeRecord, ExecutionRecord } from "@/lib/bybitPrivate";
import { getLastSnapshotAt, recordBalanceSnapshot } from "@/lib/balanceSnapshots";
import { upsertCashFlows } from "@/lib/cashFlows";
import { saveOpenedAt, upsertClosedTrades } from "@/lib/closedTrades";
import { findPositionEpisodes } from "@/lib/positionEpisodes";
import { syncClosedTradesToJournal, syncTradeJournal } from "@/lib/tradeJournal";

const DAY = 24 * 60 * 60 * 1000;
// 청산 조회 시작 전에 연 포지션의 진입 시각도 찾으려고 체결 내역은 그만큼 더 거슬러 올라가 본다.
const EXECUTION_LOOKBACK = 14 * DAY;

// 외부 스케줄러(GitHub Actions)가 6시간마다 호출해서 잔액 스냅샷 + 입출금 + 청산 거래 내역을 쌓고,
// 관리자 매매일지 페이지를 안 열어도 매매일지가 Bybit 포지션을 따라가게 동기화한다.
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // 마지막으로 성공한 실행(잔액 스냅샷) 이후를 전부 다시 본다. 예전엔 최근 7일만 봐서, 사이트가 정지돼
  // 이 호출까지 실패한 동안(2026-10-31~11-30 Vercel 한도 초과) 청산·입출금이 영영 빠졌다.
  // ?from=YYYY-MM-DD로 시작일을 직접 줄 수도 있다(이미 빠진 기간 채우기용). 고유 id로 upsert하니 중복 걱정 없음.
  const now = Date.now();
  const from = new URL(request.url).searchParams.get("from");
  const lastRun = (await getLastSnapshotAt()) ?? now;
  const since = Math.max(
    now - 180 * DAY,
    from ? Date.parse(from) : Math.min(now - 7 * DAY, lastRun - DAY),
  );

  const balance = await getOwnerBalance();
  if (!balance) {
    return NextResponse.json({ error: "잔액 조회 실패" }, { status: 502 });
  }
  await recordBalanceSnapshot(balance.totalEquity);

  // Bybit 제약: 청산 내역은 한 번에 7일, 입출금은 30일 구간까지만 조회된다.
  const closedTrades: ClosedTradeRecord[] = [];
  for (let start = since; start < now; start += 7 * DAY) {
    closedTrades.push(...((await getClosedPnl(start, Math.min(start + 7 * DAY, now))) ?? []));
  }
  const cashFlows: CashFlowRecord[] = [];
  for (let start = since; start < now; start += 30 * DAY) {
    const end = Math.min(start + 30 * DAY, now);
    const [deposits, withdrawals] = await Promise.all([
      getDeposits(start, end),
      getWithdrawals(start, end),
    ]);
    cashFlows.push(...(deposits ?? []), ...(withdrawals ?? []));
  }
  await Promise.all([upsertCashFlows(cashFlows), upsertClosedTrades(closedTrades)]);

  // 청산 기록 → 진입 시각(체결 내역) → 매매일지 순서로 이어서 한다 (앞 단계 결과를 뒤 단계가 읽는다).
  // 체결 내역을 일부라도 못 받으면 포지션 구간이 틀어지므로 진입 시각 채우기는 건너뛴다.
  const executions: ExecutionRecord[] = [];
  let executionsComplete = true;
  for (let start = since - EXECUTION_LOOKBACK; start < now; start += 7 * DAY) {
    const part = await getExecutions(start, Math.min(start + 7 * DAY, now));
    if (!part) {
      executionsComplete = false;
      break;
    }
    executions.push(...part);
  }
  if (executionsComplete) await saveOpenedAt(closedTrades, findPositionEpisodes(executions));
  await syncTradeJournal();
  await syncClosedTradesToJournal();

  return NextResponse.json({
    ok: true,
    totalEquity: balance.totalEquity,
    since: new Date(since).toISOString(),
    closedTrades: closedTrades.length,
    cashFlows: cashFlows.length,
  });
}
