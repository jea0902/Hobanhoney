"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// 3천여 점이라 키를 한 글자로 줄여 서버에서 클라이언트로 보내는 양을 줄인다.
export interface ChartPoint {
  d: string; // UTC 날짜
  p: number | null; // 비트코인 시가
  f: number; // 공포탐욕지수
}

const GRID = "#1F2937";
const TICK = "#9CA3AF";
const TOOLTIP_STYLE = { backgroundColor: "#1F2937", border: "1px solid #374151", color: "#F3F4F6" };

function yearTicks(points: ChartPoint[]) {
  const seen = new Set<string>();
  const ticks: string[] = [];
  for (const point of points) {
    const year = point.d.slice(0, 4);
    if (!seen.has(year)) {
      seen.add(year);
      ticks.push(point.d);
    }
  }
  return ticks;
}

export default function FearGreedChart({
  points,
  markDates,
}: {
  points: ChartPoint[];
  // 지수가 10 이하로 내려간 사례의 시작일. 두 그래프에 세로선으로 표시
  markDates: string[];
}) {
  const ticks = yearTicks(points);
  const prices = points.map((p) => p.p).filter((v): v is number => v !== null);
  // 눈금은 1·3 단위(1만, 3만, 10만…)로 두고, 범위는 실제 가격에 맞춰 위아래 빈 공간을 줄인다.
  const lowest = Math.min(...prices) * 0.9;
  const highest = Math.max(...prices) * 1.1;
  const priceTicks = [1000, 3000, 10000, 30000, 100000, 300000].filter(
    (v) => v >= lowest && v <= highest,
  );

  const xAxis = (
    <XAxis
      dataKey="d"
      ticks={ticks}
      tickFormatter={(d: string) => d.slice(0, 4)}
      tick={{ fontSize: 12, fill: TICK }}
      axisLine={false}
      tickLine={false}
      minTickGap={16}
    />
  );
  const marks = markDates.map((date) => (
    <ReferenceLine key={date} x={date} stroke="#EF4444" strokeOpacity={0.45} />
  ));

  return (
    <div className="panel rounded-2xl p-3 sm:p-4">
      <p className="mb-1 text-xs text-gray-400">비트코인 가격 (로그 눈금, 달러)</p>
      <div className="h-56 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} syncId="fear-greed" margin={{ left: 0, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            {xAxis}
            <YAxis
              scale="log"
              domain={[lowest, highest]}
              ticks={priceTicks}
              tickFormatter={(v: number) => `$${v.toLocaleString("en-US")}`}
              tick={{ fontSize: 12, fill: TICK }}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(value) => [
                `$${Number(value).toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
                "비트코인",
              ]}
            />
            {marks}
            <Line
              dataKey="p"
              stroke="#FBBF24"
              strokeWidth={1.5}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="mb-1 mt-3 text-xs text-gray-400">
        공포탐욕지수 (0 극단적 공포 ~ 100 극단적 탐욕) · 붉은 세로선 = 지수 10 이하로 내려간 사례의
        시작일
      </p>
      <div className="h-40 sm:h-44">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} syncId="fear-greed" margin={{ left: 0, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            {xAxis}
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tick={{ fontSize: 12, fill: TICK }}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [value, "공포탐욕지수"]} />
            <ReferenceLine y={25} stroke="#60A5FA" strokeDasharray="4 4" strokeOpacity={0.5} />
            <ReferenceLine y={75} stroke="#F87171" strokeDasharray="4 4" strokeOpacity={0.5} />
            {marks}
            <Line
              dataKey="f"
              stroke="#36D9D0"
              strokeWidth={1.2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
