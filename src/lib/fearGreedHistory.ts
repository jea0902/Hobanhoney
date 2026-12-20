import { logEvent } from "@/lib/logger";
import type { DailyPoint } from "@/lib/fearGreedAnalysis";

// 지수가 시작된 날(2018-02-01 UTC)부터 비트코인 일봉을 받는다.
const START_TIMESTAMP = 1517443200;

function utcDate(timestampSeconds: number) {
  return new Date(timestampSeconds * 1000).toISOString().slice(0, 10);
}

// 공포탐욕지수(alternative.me)와 비트코인 일봉(야후 BTC-USD, 비공식)을 날짜로 이어 붙인다. 오래된 날부터 정렬.
// 야후는 range=max를 주면 월 단위로 합쳐서 주기 때문에 기간을 직접 지정해야 일봉이 나온다.
export async function getFearGreedHistory(): Promise<DailyPoint[] | null> {
  try {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const [fngRes, yahooRes] = await Promise.all([
      fetch("https://api.alternative.me/fng/?limit=0&format=json", { next: { revalidate: 3600 } }),
      fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/BTC-USD?interval=1d&period1=${START_TIMESTAMP}&period2=${nowSeconds}`,
        { headers: { "User-Agent": "Mozilla/5.0" }, next: { revalidate: 3600 } },
      ),
    ]);
    const fngRows: { value: string; timestamp: string }[] = (await fngRes.json())?.data ?? [];
    const yahoo = (await yahooRes.json())?.chart?.result?.[0];
    const quote = yahoo?.indicators?.quote?.[0];
    if (fngRows.length === 0 || !yahoo?.timestamp || !quote) {
      logEvent("error", "fear_greed_history", "과거 데이터 조회 실패", "no data");
      return null;
    }

    const prices = new Map<string, { open: number | null; low: number | null }>();
    (yahoo.timestamp as number[]).forEach((timestamp, i) => {
      prices.set(utcDate(timestamp), { open: quote.open[i] ?? null, low: quote.low[i] ?? null });
    });

    return fngRows
      .map((row) => {
        const date = utcDate(Number(row.timestamp));
        return {
          date,
          fng: Number(row.value),
          open: prices.get(date)?.open ?? null,
          low: prices.get(date)?.low ?? null,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    logEvent("error", "fear_greed_history", "과거 데이터 조회 중 예외 발생", String(error));
    return null;
  }
}
