import { displaySymbol } from "@/lib/symbol";
import type { computeTradingRules, LossLimit } from "@/lib/tradingRules";

const TRADE_GOAL = 150;
const RECENT_VIOLATIONS = 10;

function signed(n: number, digits: number) {
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}`;
}

function pnlColor(n: number | null) {
  if (n === null || n === 0) return "text-gray-100";
  return n > 0 ? "text-red-500" : "text-blue-500";
}

function kstMonthDay(iso: string) {
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
  });
}

export default function RulesSection({
  rules,
  limitsAvailable,
}: {
  rules: ReturnType<typeof computeTradingRules>;
  // Bybit 조회에 실패하면 false. 한도가 남은 것처럼 보이지 않게 숫자를 숨긴다.
  limitsAvailable: boolean;
}) {
  return (
    <section className="mb-6">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h2 className="glow-gold text-base font-bold text-brand-gold">매매 철칙 현황</h2>
        <p className="text-xs text-gray-400">2026.12.01 진입분부터 집계</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <LimitCard
          title="오늘 남은 손실한도"
          reachedText="오늘 매매 종료"
          limit={limitsAvailable ? rules.today : null}
        />
        <LimitCard
          title="이번 주 남은 손실한도"
          reachedText="이번 주 휴식"
          limit={limitsAvailable ? rules.week : null}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Tile
          label="누적 매매"
          value={`${rules.tradeCount}회`}
          sub={`2027년 ${rules.tradeCount2027} / ${TRADE_GOAL}회`}
        />
        <Tile
          label="연속 준수"
          value={`${rules.streak}회`}
          sub="위반 시 0부터 다시"
          color="text-brand-cyan"
        />
        <Tile
          label="철칙 위반"
          value={`${rules.violated.length}회`}
          sub="2027.01.01부터 집계"
          color={rules.violated.length > 0 ? "text-amber-400" : undefined}
        />
        <Tile
          label="매매당 평균 손익"
          value={rules.averagePnl === null ? "—" : `${signed(rules.averagePnl, 2)} USDT`}
          sub={
            rules.averagePercent === null
              ? undefined
              : `시드 대비 ${signed(rules.averagePercent, 2)}%`
          }
          color={pnlColor(rules.averagePnl)}
        />
        <Tile
          label="최대 낙폭"
          value={rules.drawdown ? `${rules.drawdown.maxPercent.toFixed(1)}%` : "—"}
          sub={
            rules.drawdown
              ? `현재 고점 대비 ${rules.drawdown.currentPercent.toFixed(1)}%`
              : undefined
          }
          color="text-blue-500"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <details className="panel mt-4 rounded-2xl p-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-100">
          위반 내역 · 집계 기준
        </summary>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {rules.violationCounts.map(({ name, count }) => (
            <div key={name} className="flex justify-between gap-3">
              <dt className="text-gray-400">{name}</dt>
              <dd className="font-semibold text-gray-100">{count}건</dd>
            </div>
          ))}
        </dl>

        {rules.violated.length > 0 && (
          <>
            <h3 className="mt-4 text-xs font-semibold text-gray-400">최근 위반 거래</h3>
            <ul className="mt-2 divide-y divide-gray-700 text-sm">
              {rules.violated.slice(0, RECENT_VIOLATIONS).map((trade) => (
                <li
                  key={`${trade.symbol}-${trade.entryPrice}-${trade.lastClosedAt}`}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 py-2"
                >
                  <span className="font-semibold text-gray-100">
                    {kstMonthDay(trade.lastClosedAt)} {displaySymbol(trade.symbol)}{" "}
                    <span className={pnlColor(trade.pnl)}>{signed(trade.pnl, 2)} USDT</span>
                  </span>
                  <span className="text-amber-400">{trade.violations.join(" · ")}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <ul className="mt-4 list-disc space-y-1 pl-4 text-xs text-gray-400">
          <li>
            종료된 포지션 1개 = 매매 1회. 한 매매가 철칙을 여러 개 어겨도 위반 1회로 세므로, 항목별
            합계는 위반 횟수보다 클 수 있음.
          </li>
          <li>철칙 위반은 2027.01.01 진입분부터 집계함. 연속 준수는 그 전 매매도 포함함.</li>
          <li>비중은 진입 직전 총자산 대비 증거금 10.3%까지 준수로 봄.</li>
          <li>손절은 시드의 -1.2% ~ -1.8%, 익절은 증거금 대비 +19.5% 이상을 준수로 봄.</li>
          <li>
            손실한도는 실현손익 기준. SL(시드의 -1.2% 이상 손실) 하루 2회·한 주 6회, 또는 손실 합계
            -3%·-9% 중 먼저 닿는 쪽에서 도달. 하루는 한국시간 0시, 한 주는 월요일에 시작함.
          </li>
          <li>최대 낙폭은 입출금을 뺀 총자산 기준이며, 6시간 간격 기록이라 그 사이 저점은 빠짐.</li>
          <li>매월 입금은 위반 집계에 넣지 않음.</li>
        </ul>
      </details>
    </section>
  );
}

function LimitCard({
  title,
  reachedText,
  limit,
}: {
  title: string;
  reachedText: string;
  limit: LossLimit | null;
}) {
  if (!limit) {
    return (
      <div className="panel rounded-2xl p-4 sm:p-5">
        <p className="text-sm text-gray-400">{title}</p>
        <p className="mt-2 text-xl font-extrabold text-amber-400">조회 실패</p>
        <p className="mt-1 text-xs text-gray-400">한도가 남은 것이 아님 (로그 확인)</p>
      </div>
    );
  }

  const remainingStopLosses = Math.max(0, limit.maxStopLosses - limit.stopLosses);
  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 ${
        limit.reached ? "border-2 border-red-500 bg-red-950/40" : "panel"
      }`}
    >
      <p className="text-sm text-gray-400">{title}</p>
      <p
        className={`mt-1 text-3xl font-extrabold ${limit.reached ? "text-red-400" : "text-gray-100"}`}
      >
        {limit.reached ? `🚨 ${reachedText}` : `SL ${remainingStopLosses}회`}
      </p>
      {/* 한 칸 = SL 1회. 쓴 칸은 어둡게, 남은 칸은 밝게. */}
      <div className="mt-3 flex gap-1" aria-hidden>
        {Array.from({ length: limit.maxStopLosses }, (_, index) => (
          <div
            key={index}
            className={`h-2.5 flex-1 rounded ${
              !limit.reached && index < remainingStopLosses ? "bg-brand-cyan" : "bg-gray-700"
            }`}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold text-gray-100">
          {limit.remainingPercent.toFixed(1)}% (${limit.remainingUsd.toFixed(2)}) 남음
        </span>
        <span className="text-gray-400">
          실현{" "}
          <span className={pnlColor(limit.realizedPercent)}>
            {signed(limit.realizedPercent, 1)}%
          </span>{" "}
          / 한도 -{limit.limitPercent}%
        </span>
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
  color,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  className?: string;
}) {
  return (
    <div className={`panel rounded-2xl p-4 ${className ?? ""}`}>
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`mt-2 text-xl font-extrabold ${color ?? "text-gray-100"}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-400">{sub}</p>}
    </div>
  );
}
