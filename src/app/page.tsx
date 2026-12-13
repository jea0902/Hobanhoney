import Navbar from "@/components/home/Navbar";
import MarketOverview from "@/components/home/MarketOverview";
import MarketMood from "@/components/home/MarketMood";
import UpcomingEvents from "@/components/home/UpcomingEvents";
import PositionsSection from "@/components/home/PositionsSection";
import AiTradersSection from "@/components/home/AiTradersSection";
import HobanhoneyIntro from "@/components/home/HobanhoneyIntro";
import type { Metadata } from "next";
import Footer from "@/components/home/Footer";
import AutoRefresh from "@/components/AutoRefresh";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

// 대표 주소는 홈에만 지정한다. 레이아웃에 두면 모든 페이지의 대표 주소가 홈이 된다.
export const metadata: Metadata = { alternates: { canonical: "/" } };

// 검색엔진에 이 사이트의 이름이 "호반꿀"임을 알려주는 구조화 데이터
const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "호반꿀",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};

// 위에서 아래로: 자산 가격 → 시장 분위기·이벤트 전(한 줄씩) → 실시간 포지션 → AI 트레이더.
// 증시 캘린더·경제 지표는 이벤트 메뉴로, 역발상 신호등은 커뮤니티 메뉴로, BTC 실시간 가격은 실시간 포지션 제목 오른쪽으로 옮김.
export default function Home() {
  return (
    <div className="min-h-screen pb-14 lg:pb-0 lg:pl-56">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }}
      />
      <AutoRefresh intervalMs={60000} />
      <Navbar active="home" />
      <main className="min-w-0">
        <MarketOverview />
        <MarketMood />
        <UpcomingEvents />
        <PositionsSection />
        <HobanhoneyIntro />
        <AiTradersSection />
      </main>
      <Footer />
    </div>
  );
}
