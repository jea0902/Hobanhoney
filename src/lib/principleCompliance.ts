import { findDayStartEquity, kstDate } from "@/lib/balanceSnapshots";
import type { BalanceSnapshot } from "@/lib/balanceSnapshots";
import type { StoredCashFlow } from "@/lib/cashFlows";
import type { JournalEntry } from "@/lib/tradeJournal";

// 매매원칙 준수 판정 (TODO 47 C1). 수치는 전부 총자산 대비 %.
const WEIGHT_LIMIT = 10;
export const STOP_LOSS_TARGET = 1.5;
// 수수료·슬리피지·레버리지 반올림 때문에 원칙 수치와 조금씩 어긋나므로 허용하는 폭 (%p)
const TOLERANCE = 0.3;
// 1.8 - 1.5 같은 소수 뺄셈이 0.30000000000000004로 나와 경계값이 틀어지는 것을 막는다.
const FLOAT_EPSILON = 1e-9;

const WITHDRAW_MULTIPLE = 10;
const WITHDRAW_RATIO = 0.8;
const WITHDRAW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// 기준금액 계산에 쓰는 달러 가치 코인. 그 밖의 코인 입출금은 달러 환산 값이 없어서 뺀다.
const DOLLAR_COINS = ["USDT", "USDC", "USD1"];
const BASELINE_MONTH = "2026-12";

// "10% 이내": 10%에 허용 폭을 더한 값까지는 준수. 작게 들어간 건 위반이 아님.
export function judgeWeight(weightPercent: number) {
  return weightPercent <= WEIGHT_LIMIT + TOLERANCE + FLOAT_EPSILON;
}

// 손실로 끝난 포지션만 판정한다. 손실이 총자산의 -1.5% ± 허용 폭 안이면 준수 (-1.2% ~ -1.8%).
export function judgeStopLoss(lossPercentOfEquity: number) {
  return Math.abs(Math.abs(lossPercentOfEquity) - STOP_LOSS_TARGET) <= TOLERANCE + FLOAT_EPSILON;
}

// SL이 터진 것으로 볼 만큼 잃었는지 (허용 폭을 뺀 -1.2% 이상 손실). 손실한도의 SL 횟수를 셀 때 쓴다.
export function isStopLossHit(pnlPercentOfEquity: number) {
  return pnlPercentOfEquity <= -(STOP_LOSS_TARGET - TOLERANCE) + FLOAT_EPSILON;
}

export interface WithdrawalEvent {
  reachedAt: string;
  equity: number;
  expected: number;
  withdrawn: number;
  done: boolean;
}

export function isDollarCoin(flow: StoredCashFlow) {
  return DOLLAR_COINS.includes(flow.coin);
}

// 기준금액 = 2026년 12월(한국시간)에 입금한 금액 합계. 12월 입금이 아직 없으면 null.
export function getWithdrawalBaseline(cashFlows: StoredCashFlow[]) {
  const total = cashFlows
    .filter(
      (flow) =>
        flow.type === "deposit" &&
        isDollarCoin(flow) &&
        kstDate(flow.occurredAt).startsWith(BASELINE_MONTH),
    )
    .reduce((sum, flow) => sum + flow.amount, 0);
  return total > 0 ? total : null;
}

// 총자산이 기준의 10배가 되면 80% 출금, 출금 직후 남은 20%가 새 기준. 도달한 시점마다 7일 안에 80% 이상 뺐는지 본다.
// snapshots는 오래된 순이어야 한다.
export function findWithdrawalEvents(
  snapshots: BalanceSnapshot[],
  cashFlows: StoredCashFlow[],
): WithdrawalEvent[] {
  let baseline = getWithdrawalBaseline(cashFlows);
  if (baseline === null) return [];

  const events: WithdrawalEvent[] = [];
  for (const snapshot of snapshots) {
    // 기준금액이 정해지기 전(12월 이전)의 자산은 판정 대상이 아니다.
    if (kstDate(snapshot.recordedAt) < `${BASELINE_MONTH}-01`) continue;
    if (snapshot.totalEquity < baseline * WITHDRAW_MULTIPLE) continue;

    const reachedMs = Date.parse(snapshot.recordedAt);
    const expected = snapshot.totalEquity * WITHDRAW_RATIO;
    const withdrawn = cashFlows
      .filter(
        (flow) =>
          flow.type === "withdraw" &&
          isDollarCoin(flow) &&
          Date.parse(flow.occurredAt) >= reachedMs &&
          Date.parse(flow.occurredAt) <= reachedMs + WITHDRAW_WINDOW_MS,
      )
      .reduce((sum, flow) => sum + flow.amount, 0);
    events.push({
      reachedAt: snapshot.recordedAt,
      equity: snapshot.totalEquity,
      expected,
      withdrawn,
      done: withdrawn >= expected,
    });
    baseline = snapshot.totalEquity * (1 - WITHDRAW_RATIO);
  }
  return events;
}

export interface MonthCompliance {
  month: string;
  // 판정한 거래 수(checked)와 그중 준수한 수(passed)
  weight: { checked: number; passed: number };
  stopLoss: { checked: number; passed: number };
  withdrawal: { reached: number; done: number };
}

function emptyMonth(month: string): MonthCompliance {
  return {
    month,
    weight: { checked: 0, passed: 0 },
    stopLoss: { checked: 0, passed: 0 },
    withdrawal: { reached: 0, done: 0 },
  };
}

// 종료된 일지 항목을 끝난 달(한국시간)에 묶어 월별로 센다.
// 그날 총자산 스냅샷이 없거나 증거금을 모르면 그 항목은 해당 원칙 판정에서 뺀다 (모르는 걸 위반으로 세지 않으려고).
export function computeCompliance(
  entries: JournalEntry[],
  snapshots: BalanceSnapshot[],
  cashFlows: StoredCashFlow[],
): MonthCompliance[] {
  const months = new Map<string, MonthCompliance>();
  const getMonth = (month: string) => {
    if (!months.has(month)) months.set(month, emptyMonth(month));
    return months.get(month)!;
  };

  for (const entry of entries) {
    if (!entry.closed_at || entry.realized_pnl === null) continue;
    const dayEquity = findDayStartEquity(snapshots, entry.opened_at);
    if (!dayEquity) continue;
    const month = getMonth(kstDate(entry.closed_at).slice(0, 7));

    if (entry.margin !== null) {
      month.weight.checked += 1;
      if (judgeWeight((entry.margin / dayEquity) * 100)) month.weight.passed += 1;
    }
    if (entry.realized_pnl < 0) {
      month.stopLoss.checked += 1;
      if (judgeStopLoss((entry.realized_pnl / dayEquity) * 100)) month.stopLoss.passed += 1;
    }
  }

  for (const event of findWithdrawalEvents(snapshots, cashFlows)) {
    const month = getMonth(kstDate(event.reachedAt).slice(0, 7));
    month.withdrawal.reached += 1;
    if (event.done) month.withdrawal.done += 1;
  }

  return Array.from(months.values()).sort((a, b) => a.month.localeCompare(b.month));
}
