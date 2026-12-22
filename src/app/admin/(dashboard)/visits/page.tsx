import { getVisitStats } from "@/lib/pageViews";
import Pagination, { pageFromParam } from "../Pagination";

export const dynamic = "force-dynamic";

const DAYS = 30;
const DAILY_PAGE_SIZE = 15;

export default async function VisitsPage({ searchParams }: { searchParams: { page?: string } }) {
  const stats = await getVisitStats(DAYS);

  if (stats === null) {
    return (
      <div>
        <h1 className="mb-4 text-xl font-bold text-gray-100">방문 통계</h1>
        <p className="panel rounded-2xl p-6 text-sm text-gray-400">
          방문 기록 테이블(page_views)을 읽지 못함. supabase/schema.sql 맨 아래 “방문 집계” SQL을
          Supabase에서 실행해야 함.
        </p>
      </div>
    );
  }

  const { daily, pages, firstRecorded } = stats;
  const today = daily[daily.length - 1];
  const yesterday = daily[daily.length - 2];
  const week = daily.slice(-7);
  const weekViews = week.reduce((sum, day) => sum + day.views, 0);
  const weekVisitorDays = week.reduce((sum, day) => sum + day.visitors, 0);
  const maxVisitors = Math.max(1, ...daily.map((day) => day.visitors));
  const dailyNewestFirst = [...daily].reverse();
  const dailyTotalPages = Math.ceil(dailyNewestFirst.length / DAILY_PAGE_SIZE);
  const dailyPage = Math.min(pageFromParam(searchParams.page), dailyTotalPages);
  const dailyOnPage = dailyNewestFirst.slice(
    (dailyPage - 1) * DAILY_PAGE_SIZE,
    dailyPage * DAILY_PAGE_SIZE,
  );

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-gray-100">방문 통계</h1>
      <p className="mb-4 text-xs text-gray-400">
        한국시간 기준 최근 {DAYS}일.{" "}
        {firstRecorded
          ? `집계는 ${firstRecorded}부터 있음 (그 전 날짜는 0이 아니라 기록이 없음).`
          : "아직 기록이 없음."}
      </p>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "오늘", visitors: today.visitors, views: today.views },
          { label: "어제", visitors: yesterday.visitors, views: yesterday.views },
          {
            label: "최근 7일 하루 평균",
            visitors: Math.round(weekVisitorDays / 7),
            views: Math.round(weekViews / 7),
          },
        ].map((card) => (
          <div key={card.label} className="panel rounded-2xl p-4">
            <p className="text-xs text-gray-400">{card.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-brand-gold">
              {card.visitors.toLocaleString()}명
            </p>
            <p className="mt-1 text-xs text-gray-400">페이지뷰 {card.views.toLocaleString()}회</p>
          </div>
        ))}
      </div>

      <h2 className="mb-2 text-base font-bold text-gray-100">날짜별</h2>
      <div className="panel mb-6 rounded-2xl">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-brand-cyan/20 text-xs text-gray-400">
              <th className="px-3 py-2.5 text-left font-medium">날짜</th>
              <th className="px-3 py-2.5 text-right font-medium">방문자</th>
              <th className="px-3 py-2.5 text-right font-medium">페이지뷰</th>
              <th className="hidden w-1/3 px-3 py-2.5 sm:table-cell" />
            </tr>
          </thead>
          <tbody>
            {dailyOnPage.map((day) => (
              <tr key={day.date} className="border-b border-brand-cyan/10 last:border-0">
                <td className="whitespace-nowrap px-3 py-2 text-gray-300">{day.date}</td>
                <td className="px-3 py-2 text-right font-medium text-gray-100">{day.visitors}</td>
                <td className="px-3 py-2 text-right text-gray-300">{day.views}</td>
                <td className="hidden px-3 py-2 sm:table-cell">
                  <div
                    className="h-2 rounded bg-brand-cyan/60"
                    style={{ width: `${(day.visitors / maxVisitors) * 100}%` }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="-mt-3 mb-6">
        <Pagination basePath="/admin/visits" page={dailyPage} totalPages={dailyTotalPages} />
      </div>

      <h2 className="mb-2 text-base font-bold text-gray-100">많이 본 페이지 (최근 7일)</h2>
      {pages.length === 0 ? (
        <p className="panel rounded-2xl p-6 text-sm text-gray-400">아직 기록이 없음.</p>
      ) : (
        <div className="panel rounded-2xl">
          <table className="w-full table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-brand-cyan/20 text-xs text-gray-400">
                <th className="px-3 py-2.5 text-left font-medium">페이지</th>
                <th className="w-16 px-3 py-2.5 text-right font-medium">방문자</th>
                <th className="w-20 px-3 py-2.5 text-right font-medium">페이지뷰</th>
              </tr>
            </thead>
            <tbody>
              {pages.slice(0, 15).map((page) => (
                <tr key={page.path} className="border-b border-brand-cyan/10 last:border-0">
                  <td className="break-all px-3 py-2 text-gray-300">{page.path}</td>
                  <td className="px-3 py-2 text-right text-gray-100">{page.visitors}</td>
                  <td className="px-3 py-2 text-right text-gray-300">{page.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="mt-6 text-xs text-gray-400">
        <summary className="cursor-pointer text-brand-cyan">세는 방식과 한계 보기</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            방문자 = 하루 안에 같은 IP·브라우저는 1명. 같은 사람이 폰과 PC로 들어오면 2명, 같은
            와이파이를 쓰는 서로 다른 사람이 같은 브라우저면 1명으로 셈.
          </li>
          <li>
            페이지뷰 = 페이지가 열린 횟수. 메뉴를 눌러 옮길 때마다 1회이고, 같은 페이지를 새로
            고치면 또 셈.
          </li>
          <li>
            광고 차단 프로그램을 쓰면 빠질 수 있음. 검색엔진·자동 접속(봇), 개발 서버, 관리자 로그인
            상태의 방문은 세지 않음.
          </li>
        </ul>
      </details>
    </div>
  );
}
