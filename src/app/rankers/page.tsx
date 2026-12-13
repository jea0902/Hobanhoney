import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import AutoRefresh from "@/components/AutoRefresh";
import RankerGrid from "@/components/rankers/RankerGrid";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

const title = "비트코인 고래 포지션 · 코인 랭커 실시간 포지션 | 호반꿀";
const description =
  "Hyperliquid PNL 리더보드 상위 고래 트레이더들의 비트코인·코인 실시간 포지션(롱/숏·진입가)을 모아 보여줌.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "호반꿀", locale: "ko_KR", type: "website" },
};

export default function RankersPage() {
  return (
    <div className="min-h-screen pb-14 lg:pb-0 lg:pl-56">
      <AutoRefresh intervalMs={60000} />
      <Navbar active="rankers" />

      <section className="px-6 py-10">
        <div className="mx-auto max-w-6xl">
          <h1 className="glow-gold mb-1 text-lg font-bold text-brand-gold">
            비트코인 고래 실시간 포지션
          </h1>
          <p className="mb-4 text-sm text-gray-400">
            Hyperliquid에서 활동 중인 PNL 리더보드 TOP 20 안에 드는 고래 트레이더들의 실시간 포지션
            (2026.09.19 기준, 리더보드 PNL순)
          </p>
          <p className="mb-4 text-xs leading-5 text-gray-500 dark:text-gray-400 sm:text-sm">
            Hyperliquid는 모든 포지션이 블록체인에 공개되어 실시간으로 확인 가능.{" "}
            <Link href="/guides/liquidation-price" className="underline">
              강제청산가 보는 법
            </Link>
          </p>
          <RankerGrid />
        </div>
      </section>

      <Footer />
    </div>
  );
}
