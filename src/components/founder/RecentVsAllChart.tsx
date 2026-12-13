"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";

interface Summary {
  trades: number;
  winRate: number | null;
  profitFactor: number | null;
}

// 사이트가 다크 모드 전용이라 색을 직접 지정한다 (useIsDark 분기 없음).
const RECENT_COLOR = "#36D9D0";
const ALL_COLOR = "#64748B";
const TICK_COLOR = "#94A3B8";
const GRID_COLOR = "#1B2E49";
const TARGET_COLOR = "#D9B66F";

function MiniBarChart({
  title,
  recentLabel,
  recent,
  all,
  max,
  ticks,
  format,
  target,
}: {
  title: string;
  recentLabel: string;
  recent: number | null;
  all: number | null;
  max: number;
  ticks?: number[];
  format: (value: number) => string;
  target?: number;
}) {
  const data = [
    { name: recentLabel, value: recent, color: RECENT_COLOR },
    { name: "전체", value: all, color: ALL_COLOR },
  ];

  if (recent === null && all === null) {
    return (
      <div>
        <p className="mb-2 text-xs text-gray-400">{title}</p>
        <p className="flex h-[180px] items-center justify-center text-sm text-gray-500">
          계산할 수 없음 (손실 거래가 없음)
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-xs text-gray-400">{title}</p>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} />
          <XAxis
            dataKey="name"
            tick={{ fill: TICK_COLOR, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, max]}
            ticks={ticks}
            tick={{ fill: TICK_COLOR, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={40}
            tickFormatter={format}
          />
          {target !== undefined && (
            <ReferenceLine
              y={target}
              stroke={TARGET_COLOR}
              strokeDasharray="4 4"
              label={{
                value: `목표 ${target}`,
                fill: TARGET_COLOR,
                fontSize: 11,
                position: "insideTopRight",
              }}
            />
          )}
          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={72} isAnimationActive={false}>
            {data.map((item) => (
              <Cell key={item.name} fill={item.color} />
            ))}
            <LabelList
              dataKey="value"
              position="top"
              fill="#F1F5FC"
              fontSize={13}
              fontWeight={700}
              formatter={(value: unknown) => (typeof value === "number" ? format(value) : "—")}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// 최근 20거래와 전체의 승률·손익비를 나란히 비교한다. 값이 없으면(거래가 없거나 손실이 없음) 그 막대는 비어 있다.
export default function RecentVsAllChart({ recent, all }: { recent: Summary; all: Summary }) {
  if (all.trades === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-400 dark:border-gray-700 dark:bg-gray-900">
        종료된 거래 기록 없음
      </div>
    );
  }

  // 눈금이 0, 1, 2, 3 …처럼 정수로 떨어지게 위쪽 끝을 올림한다.
  const profitFactorMax = Math.ceil(
    Math.max(2.5, (recent.profitFactor ?? 0) * 1.1, (all.profitFactor ?? 0) * 1.1),
  );
  const profitFactorTicks = Array.from({ length: profitFactorMax + 1 }, (_, index) => index);

  return (
    <section className="panel rounded-2xl p-4 sm:p-5">
      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
        최근 {recent.trades}거래 vs 전체 ({all.trades}거래)
      </h3>
      <div className="mt-3 grid gap-6 sm:grid-cols-2">
        <MiniBarChart
          title="승률 (무승부 제외)"
          recentLabel={`최근 ${recent.trades}거래`}
          recent={recent.winRate}
          all={all.winRate}
          max={100}
          format={(value) => `${value.toFixed(0)}%`}
        />
        <MiniBarChart
          title="누적 손익비 (총이익 ÷ 총손실)"
          recentLabel={`최근 ${recent.trades}거래`}
          recent={recent.profitFactor}
          all={all.profitFactor}
          max={profitFactorMax}
          ticks={profitFactorTicks}
          format={(value) => value.toFixed(2)}
          target={2}
        />
      </div>
    </section>
  );
}
