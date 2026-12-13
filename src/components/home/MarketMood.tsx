import { getYahooQuote } from "@/lib/yahooFinance";
import { getCryptoFearGreed } from "@/lib/alternativeMe";
import { getBtcDominance } from "@/lib/coingecko";

// 공포(왼쪽, 파랑)에서 탐욕(오른쪽, 빨강)까지 5구간 반원 게이지. 바늘이 0~100 값을 가리킨다.
const GAUGE_COLORS = ["#3B82F6", "#36D9D0", "#D9B66F", "#F59E0B", "#EF4444"];

function gaugePoint(ratio: number, radius: number) {
  const angle = Math.PI * (1 - ratio);
  return { x: 30 + radius * Math.cos(angle), y: 30 - radius * Math.sin(angle) };
}

function FearGreedGauge({ value }: { value: number }) {
  const needle = gaugePoint(value / 100, 18);
  return (
    <svg viewBox="0 0 60 36" className="h-8 w-14 shrink-0" aria-hidden="true">
      {GAUGE_COLORS.map((color, index) => {
        const from = gaugePoint(index / GAUGE_COLORS.length, 24);
        const to = gaugePoint((index + 1) / GAUGE_COLORS.length, 24);
        return (
          <path
            key={color}
            d={`M ${from.x} ${from.y} A 24 24 0 0 1 ${to.x} ${to.y}`}
            stroke={color}
            strokeWidth="5"
            fill="none"
          />
        );
      })}
      <line
        x1="30"
        y1="30"
        x2={needle.x}
        y2={needle.y}
        stroke="#F1F5FC"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="30" cy="30" r="3" fill="#F1F5FC" />
    </svg>
  );
}

// 홈에서는 매일 바뀌는 시장 분위기 지표 세 개만 한 줄로 보여준다. 나머지 경제 지표는 이벤트 메뉴에 있다.
export default async function MarketMood() {
  const [vix, fearGreed, dominance] = await Promise.all([
    getYahooQuote("^VIX"),
    getCryptoFearGreed(),
    getBtcDominance(),
  ]);

  return (
    <section className="px-6 pt-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 panel panel-flat rounded-2xl px-4 py-2 text-xs">
        <span className="font-bold text-gray-900 dark:text-gray-100">시장 분위기</span>
        {vix && (
          <span className="text-gray-700 dark:text-gray-300" title="높을수록 주식 시장 불안">
            <span className="text-gray-400">VIX</span> {vix.price.toFixed(2)}{" "}
            <span className={vix.changePercent >= 0 ? "text-red-500" : "text-blue-500"}>
              {vix.changePercent >= 0 ? "▲" : "▼"}
              {Math.abs(vix.changePercent).toFixed(2)}%
            </span>
          </span>
        )}
        {fearGreed && (
          <span className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
            <FearGreedGauge value={fearGreed.value} />
            <span>
              <span className="text-gray-400">코인 공포탐욕</span> {fearGreed.value} ·{" "}
              {fearGreed.classification}
            </span>
          </span>
        )}
        {dominance !== null && (
          <span
            className="text-gray-700 dark:text-gray-300"
            title="내려가면 알트코인으로 돈이 옮겨가는 신호"
          >
            <span className="text-gray-400">비트코인 도미넌스</span> {dominance.toFixed(2)}%
          </span>
        )}
      </div>
    </section>
  );
}
