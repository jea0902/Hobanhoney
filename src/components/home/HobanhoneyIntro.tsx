import Link from "next/link";
import { getTraderStats } from "@/lib/traderGroups";
import { getTraderRows } from "@/lib/traderSnapshot";

const TRADER_NAME = "박호두";

// "호반꿀 뜻", "호반꿀 승률"로 검색해 들어온 사람이 홈에서 바로 답을 보게 하는 칸.
export default async function HobanhoneyIntro() {
  const rows = await getTraderRows(TRADER_NAME);
  const stats = getTraderStats(rows, TRADER_NAME);
  // rows는 최신순이라 마지막이 첫 기록. 날짜는 한국시간 기준.
  const since = rows.at(-1)
    ? new Date(rows.at(-1)!.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })
    : null;
  // 반대로 잡았다면 상대의 패가 승이 되고, 무승부는 승률에서 빠진다.
  const oppositeWinRate = stats.winRate === null ? null : 100 - stats.winRate;

  return (
    <section className="px-6 py-6">
      <div className="panel mx-auto max-w-6xl rounded-2xl p-5 text-sm leading-6 text-gray-300 xl:max-w-none">
        <h2 className="glow-gold mb-2 text-base font-bold text-brand-gold">호반꿀 뜻과 승률</h2>
        <p>
          호반꿀은 &quot;호두 반대로 하면 꿀&quot;의 줄임말로, {TRADER_NAME}와 반대로 매매하면
          이득을 본다는 코인 커뮤니티의 유행어임.
        </p>
        {oppositeWinRate !== null && (
          <p className="mt-2">
            호반꿀 승률: <strong className="text-brand-gold">{oppositeWinRate.toFixed(0)}%</strong>{" "}
            ({TRADER_NAME} 기록 {stats.wins}승 {stats.draws}무 {stats.losses}패를 반대로 계산,
            {since} 기록부터, 무승부 제외). 수수료·체결 차이는 반영하지 않았고 투자 권유가 아님.
          </p>
        )}
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <Link href={`/traders/${encodeURIComponent(TRADER_NAME)}`} className="underline">
            {TRADER_NAME} 실시간 포지션
          </Link>
          <Link href="/ai/hobanhoney" className="underline">
            AI 호반꿀 수익률
          </Link>
        </p>
      </div>
    </section>
  );
}
