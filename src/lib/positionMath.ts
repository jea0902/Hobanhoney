import type { Direction, Result } from "@/types/position";

export function getUnrealizedPnl(
  direction: Direction,
  quantity: number,
  entryPrice: number,
  markPrice: number,
) {
  const priceDiff = direction === "Long" ? markPrice - entryPrice : entryPrice - markPrice;
  return quantity * priceDiff;
}

export function getReturnRatePercent(
  pnl: number,
  quantity: number,
  entryPrice: number,
  leverage: number,
) {
  const margin = (quantity * entryPrice) / leverage;
  if (margin === 0) return 0;
  return (pnl / margin) * 100;
}

// 무승부는 이기지도 지지도 않은 결과라, 분모에 넣으면 승률만 깎이므로 승률 계산에서 뺀다.
export function getWinRate(wins: number, losses: number) {
  return wins + losses > 0 ? (wins / (wins + losses)) * 100 : null;
}

// 승리 포지션 평균 수익률과 패배 포지션 평균 손실률(%). 무승부와 수익률을 모르는 기록(null)은 뺀다.
export function getAverageReturns(trades: { result: Result; percent: number | null }[]) {
  const average = (result: Result) => {
    const percents = trades
      .filter((trade) => trade.result === result && trade.percent !== null)
      .map((trade) => trade.percent!);
    return percents.length > 0
      ? percents.reduce((sum, value) => sum + value, 0) / percents.length
      : null;
  };
  return { avgWinPercent: average("win"), avgLossPercent: average("loss") };
}

// 손익비 = 평균 수익 ÷ |평균 손실|. 패배가 없으면(0으로 나누기) 계산하지 않는다.
export function getPayoffRatio(avgWinPercent: number | null, avgLossPercent: number | null) {
  if (avgWinPercent === null || avgLossPercent === null || avgLossPercent === 0) return null;
  return avgWinPercent / Math.abs(avgLossPercent);
}

export function getResult(returnRatePercent: number): Result {
  if (returnRatePercent >= 3) return "win";
  if (returnRatePercent <= -3) return "loss";
  return "draw";
}
