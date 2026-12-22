import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import { getTraderStats, HIDDEN_TRADERS } from "@/lib/traderGroups";
import { getWinRate } from "@/lib/positionMath";
import { displaySymbol } from "@/lib/symbol";
import { getTraderRows, mainOpenPosition, positionSentence } from "@/lib/traderSnapshot";
import { isWalletTrader } from "@/lib/walletTraders";
import { FOUNDER_TRADER_NAME } from "@/lib/founderTrader";
import type { PositionRow, Direction } from "@/types/position";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

const RESULT_LABEL = { win: "승", draw: "무", loss: "패" } as const;

// 진입 시각을 모르는 포지션(지갑 추적 트레이더의 수집 전 포지션)은 "—"
function formatKstDate(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function directionStats(rows: PositionRow[], direction: Direction) {
  const decided = rows.filter((row) => row.direction === direction && row.result);
  const wins = decided.filter((row) => row.result === "win").length;
  const losses = decided.filter((row) => row.result === "loss").length;
  return {
    count: rows.filter((row) => row.direction === direction).length,
    decided: decided.length,
    winRate: getWinRate(wins, losses),
  };
}

function topSymbols(rows: PositionRow[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.symbol) continue;
    const symbol = displaySymbol(row.symbol);
    counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
}

export async function generateMetadata({
  params,
}: {
  params: { name: string };
}): Promise<Metadata> {
  const name = decodeURIComponent(params.name);
  // 사람들은 사이트 이름이 아니라 트레이더 이름으로 검색하므로 "이름 + 포지션" 검색어를 제목 앞에 둔다.
  // 설명에는 지금 포지션을 넣어 검색 결과·공유 미리보기에서 바로 보이게 한다.
  const open = mainOpenPosition(await getTraderRows(name));
  const now = open ? `현재 ${positionSentence(open)}. ` : "";
  const title = `${name} 실시간 포지션 · 롱/숏 · 진입가 · 청산가 | 호반꿀`;
  const source = isWalletTrader(name)
    ? `코인 트레이더 ${name}의 하이퍼리퀴드 지갑 포지션을 실시간으로 추적함. 누적 승률`
    : name === FOUNDER_TRADER_NAME
      ? `호반꿀 운영자 ${name}의 Bybit 실계좌 포지션을 실시간으로 공개함. 누적 승률`
      : `코인 유튜버 ${name}의 방송 속 실제 포지션을 실시간으로 추적함. 누적 승률`;
  const description = `${now}${source}, 롱·숏 성향, 포지션 기록.`;
  // openGraph를 따로 안 주면 카톡·SNS 미리보기에 레이아웃의 사이트 제목이 그대로 나온다.
  return {
    title,
    description,
    openGraph: { title, description, siteName: "호반꿀", locale: "ko_KR", type: "website" },
  };
}

export default async function TraderPage({ params }: { params: { name: string } }) {
  const name = decodeURIComponent(params.name);
  const rows = await getTraderRows(name);
  if (rows.length === 0 || HIDDEN_TRADERS.includes(name)) notFound();

  const stats = getTraderStats(rows, name);
  const long = directionStats(rows, "Long");
  const short = directionStats(rows, "Short");
  const symbols = topSymbols(rows);

  const openRows = rows.filter((row) => !row.result);
  const decidedRows = rows.filter((row) => row.result);
  const pnlValues = decidedRows
    .filter((row) => row.result_pnl_percent !== null)
    .map((row) => Number(row.result_pnl_percent));
  const avgPnl =
    pnlValues.length > 0
      ? pnlValues.reduce((sum, value) => sum + value, 0) / pnlValues.length
      : null;
  const firstRecordedAt = rows[rows.length - 1].created_at;
  const isWallet = isWalletTrader(name);
  const isFounder = name === FOUNDER_TRADER_NAME;
  const image = rows.find((row) => row.trader_image)?.trader_image ?? null;
  const mainDirection = long.count >= short.count ? "롱" : "숏";
  const open = mainOpenPosition(rows);

  return (
    <div className="min-h-screen pb-14 lg:pb-0 lg:pl-56">
      <Navbar />

      <section className="px-6 py-10">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center gap-4">
            {image && (
              // eslint-disable-next-line @next/next/no-img-element -- 관리자가 임의 외부 URL을 입력하므로 next/image 도메인 화이트리스트 없이 처리
              <img src={image} alt={name} className="h-16 w-16 rounded-full object-cover" />
            )}
            <div>
              <h1 className="glow-gold text-2xl font-extrabold text-brand-gold">
                {name} 실시간 포지션
              </h1>
              <p className="mt-1 text-sm text-gray-400">
                {isWallet
                  ? "하이퍼리퀴드 지갑 실시간 추적 · 9월 말 이후 완료 포지션 50건부터 누적 기록"
                  : isFounder
                    ? "호반꿀 운영자 · Bybit 실계좌 실시간 연동 · 종료 포지션은 Bybit 청산 기록 기준"
                    : `${formatKstDate(firstRecordedAt)}부터 추적 중`}
              </p>
            </div>
          </div>

          {/* 트레이더마다 다른 요약 문장 — 숫자 표만 있는 페이지보다 읽을 거리를 준다 */}
          <div className="panel mt-6 rounded-2xl p-5 text-[15px] leading-7 text-gray-700 dark:text-gray-300">
            {/* 검색엔진은 표보다 문장을 잘 읽고, 이 문장이 자주 바뀌어 "갱신되는 페이지"로 보인다 */}
            <p className="mb-2">
              {open ? (
                <>
                  {name} 현재 포지션: <strong>{positionSentence(open)}</strong> (
                  {formatKstDate(open.created_at)} 진입 기록).
                </>
              ) : (
                <>{name} 현재 열린 포지션 없음.</>
              )}
            </p>
            <p>
              총 <strong>{rows.length}건</strong>.
              {stats.total > 0 ? (
                <>
                  {" "}
                  {stats.wins}승 {stats.draws}무 {stats.losses}패, 승률{" "}
                  <strong>{stats.winRate === null ? "—" : `${stats.winRate.toFixed(0)}%`}</strong>.
                </>
              ) : (
                " 아직 결과 나온 포지션 없음."
              )}{" "}
              롱 {long.count}건 · 숏 {short.count}건
              {long.count === short.count ? "." : `으로 ${mainDirection} 위주.`}
              {symbols.length > 0 && (
                <>
                  {" "}
                  많이 거래한 종목은{" "}
                  {symbols.map(([symbol, count]) => `${symbol}(${count}건)`).join(", ")}.
                </>
              )}
            </p>
            {stats.total > 0 && stats.total < 10 && (
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                아직 10건 미만이므로 승률은 참고용임.
              </p>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatCard
              label="누적 승률"
              value={stats.winRate === null ? "—" : `${stats.winRate.toFixed(0)}%`}
              sub={`${stats.wins}승 ${stats.draws}무 ${stats.losses}패`}
            />
            <StatCard
              label="롱 승률"
              value={long.winRate === null ? "—" : `${long.winRate.toFixed(0)}%`}
              sub={`롱 ${long.count}건`}
            />
            <StatCard
              label="숏 승률"
              value={short.winRate === null ? "—" : `${short.winRate.toFixed(0)}%`}
              sub={`숏 ${short.count}건`}
            />
            <StatCard
              label="평균 결과 수익률"
              value={avgPnl === null ? "—" : `${avgPnl > 0 ? "+" : ""}${avgPnl.toFixed(1)}%`}
              sub={`수익률 기록 ${pnlValues.length}건 기준`}
            />
          </div>

          {openRows.length > 0 && (
            <div className="mt-8">
              <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                진행 중인 포지션
              </h2>
              <p className="mt-1 text-xs text-gray-400">
                실시간 수익률은{" "}
                <Link href="/" className="underline">
                  홈
                </Link>
                에서 확인 가능.
              </p>
              <HistoryTable rows={openRows} />
            </div>
          )}

          <div className="mt-8">
            <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">
              종료된 포지션 기록
            </h2>
            <p className="mt-1 text-xs text-gray-400">
              최신순 · 한국시간 기준{isFounder && " · 종료된 포지션의 시각은 종료 시각"}
            </p>
            {decidedRows.length > 0 ? (
              <HistoryTable rows={decidedRows} />
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-400 dark:border-gray-700 dark:bg-gray-900">
                아직 종료된 포지션 없음
              </p>
            )}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="panel rounded-2xl p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-2 text-xl font-extrabold text-gray-900 dark:text-gray-100">{value}</p>
      <p className="mt-1 text-xs text-gray-400">{sub}</p>
    </div>
  );
}

function HistoryTable({ rows }: { rows: PositionRow[] }) {
  return (
    <div className="panel mt-3 rounded-2xl">
      <table className="w-full border-collapse text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800 dark:text-gray-500">
            <th className="px-2 py-3 text-left font-medium sm:whitespace-nowrap sm:px-4">
              기록 시각
            </th>
            <th className="px-2 py-3 text-left font-medium sm:whitespace-nowrap sm:px-4">종목</th>
            <th className="px-2 py-3 text-left font-medium sm:whitespace-nowrap sm:px-4">방향</th>
            <th className="hidden px-2 py-3 text-right font-medium sm:whitespace-nowrap sm:px-4 md:table-cell">
              레버리지
            </th>
            <th className="hidden px-2 py-3 text-right font-medium sm:whitespace-nowrap sm:px-4 md:table-cell">
              진입가
            </th>
            <th className="px-2 py-3 text-right font-medium sm:whitespace-nowrap sm:px-4">결과</th>
            <th className="px-2 py-3 text-right font-medium sm:whitespace-nowrap sm:px-4">
              결과 수익률
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-b border-gray-50 text-gray-700 last:border-0 dark:border-gray-800/60 dark:text-gray-300"
            >
              <td className="px-2 py-3 sm:whitespace-nowrap sm:px-4">
                {formatKstDate(row.created_at)}
              </td>
              <td className="px-2 py-3 sm:whitespace-nowrap sm:px-4">
                {row.symbol ? displaySymbol(row.symbol) : "예측 발언"}
                <p className="text-xs text-gray-400 md:hidden">
                  진입 {row.entry_price?.toLocaleString("en-US") ?? "—"} ·{" "}
                  {row.leverage ? `${row.leverage}x` : "—"}
                </p>
              </td>
              <td
                className={`px-2 py-3 font-bold sm:whitespace-nowrap sm:px-4 ${row.direction === "Long" ? "text-red-500" : "text-blue-500"}`}
              >
                {row.direction}
              </td>
              <td className="hidden px-2 py-3 text-right sm:whitespace-nowrap sm:px-4 md:table-cell">
                {row.leverage ? `${row.leverage}x` : "—"}
              </td>
              <td className="hidden px-2 py-3 text-right sm:whitespace-nowrap sm:px-4 md:table-cell">
                {row.entry_price?.toLocaleString("en-US") ?? "—"}
              </td>
              <td className="px-2 py-3 text-right font-bold sm:whitespace-nowrap sm:px-4">
                {row.result ? RESULT_LABEL[row.result] : "진행 중"}
              </td>
              <td
                className={`px-2 py-3 text-right sm:whitespace-nowrap sm:px-4 ${
                  row.result_pnl_percent === null
                    ? "text-gray-300 dark:text-gray-600"
                    : row.result_pnl_percent >= 0
                      ? "text-red-500"
                      : "text-blue-500"
                }`}
              >
                {row.result_pnl_percent === null
                  ? "—"
                  : `${row.result_pnl_percent > 0 ? "+" : ""}${Number(row.result_pnl_percent).toFixed(1)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
