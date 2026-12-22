import type { Metadata } from "next";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import AiTradersSection from "@/components/home/AiTradersSection";
import AiBalanceChart from "@/components/ai/AiBalanceChart";
import AiMonthlyTable from "@/components/ai/AiMonthlyTable";
import {
  AI_TRADERS,
  getEquityTimeline,
  getMonthlyReturnsByAi,
  NASDAQ_BASELINE,
} from "@/lib/aiInvestors";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

export const metadata: Metadata = {
  title: "AI 트레이더 | 호반꿀",
  description: "정해진 전략대로만 매매하는 AI 트레이더들의 월별 성과 비교, 보유 종목과 수익률.",
};

export default async function AiPage() {
  const [timeline, rows] = await Promise.all([getEquityTimeline(), getMonthlyReturnsByAi()]);
  const ais = AI_TRADERS.map((ai) => ({ id: ai.id, name: ai.name }));

  return (
    <div className="min-h-screen pb-14 lg:pb-0 lg:pl-56">
      <Navbar active="ai" />
      <main className="mx-auto max-w-6xl">
        <section className="px-6 pt-6">
          <h1 className="glow-gold mb-1 text-base font-bold text-brand-gold sm:text-lg">
            AI 잔액 추이
          </h1>
          <p className="mb-4 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
            모두 2026-03-06부터 매월 10일 100만원씩 똑같이 입금. 잔액은 회색 점선(누적 입금), 누적
            손익·수익률은 0 기준선보다 위면 번 것, 아래면 잃은 것. 회색 긴 점선은 같은 돈으로
            나스닥100(QQQ)만 매월 사 모았을 때로, 이보다 위면 지수 적립보다 나은 것.
          </p>
          <div className="panel rounded-2xl p-4">
            <AiBalanceChart ais={ais} baseline={NASDAQ_BASELINE} rows={timeline} />
          </div>

          <h2 className="glow-gold mb-1 mt-8 text-base font-bold text-brand-gold sm:text-lg">
            AI 월별 성과
          </h2>
          <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
            달마다 시드(월초 자산 + 그 달 입금) 대비 수익률.
          </p>

          <AiMonthlyTable ais={ais} rows={rows} />
        </section>

        <AiTradersSection />
      </main>
      <Footer />
    </div>
  );
}
