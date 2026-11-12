import type { Metadata } from "next";
import Navbar from "@/components/home/Navbar";
import ContrarianSignal from "@/components/home/ContrarianSignal";
import Footer from "@/components/home/Footer";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

export const metadata: Metadata = {
  title: "커뮤니티 | 호반꿀",
  description: "비트코인 역발상 신호등과, 준비 중인 커뮤니티 글쓰기 공간.",
};

export default function CommunityPage() {
  return (
    <div className="min-h-screen bg-white pb-14 dark:bg-gray-950 lg:pb-0 lg:pl-56">
      <Navbar active="community" />
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-6 xl:max-w-none">
        <ContrarianSignal />

        <section className="rounded-2xl border border-dashed border-gray-300 p-8 text-center dark:border-gray-700">
          <h2 className="text-base font-bold text-gray-900 dark:text-gray-100">커뮤니티</h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            글을 쓰고 서로 의견을 나누는 공간을 준비 중임.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
