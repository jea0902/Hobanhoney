import type { Metadata } from "next";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import { ALERT_TYPES, alertType, getOiAlerts, summarize } from "@/lib/oiAlerts";
import { getLatestWatchlist, getWatchlistHitRate, getWatchlistResults } from "@/lib/mmWatchlist";
import { getHolderStatusResults, getLatestHolderCoins } from "@/lib/holderCoinDaily";

// 요청마다 서버에서 새로 만들면 Vercel 무료 한도를 넘겨서(2026-11 사이트 정지) 1분에 한 번만 새로 만든다.
// force-static이어야 Supabase 등의 no-store fetch가 있어도 요청마다 렌더링하는 방식으로 바뀌지 않는다.
export const dynamic = "force-static";
export const revalidate = 60;

export const metadata: Metadata = {
  title: "MM 펌핑 추적 | 호반꿀",
  description:
    "대형 마켓메이커(MM)가 붙은 코인의 펌핑 타이밍을 데이터로 추적하는 프로젝트. 바이낸스 선물 미결제약정 급증 신호와 검증 결과.",
};

const HOUR = 3_600_000;

function formatKst(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function formatPercent(ratio: number | null, digits = 1) {
  if (ratio === null) return "—";
  return `${ratio > 0 ? "+" : ""}${(ratio * 100).toFixed(digits)}%`;
}

// 종목 중 몇 %인지 (가격 변화율이 아니라 비율이라 + 부호를 붙이지 않음)
function formatShare(share: number | null) {
  if (share === null) return "—";
  return `${Math.round(share * 100)}%`;
}

// 유통량 대비 변화 (%p)
function formatPoint(ratio: number | null) {
  if (ratio === null) return "—";
  return `${ratio > 0 ? "+" : ""}${(ratio * 100).toFixed(2)}%p`;
}

// 상태마다 트레이더가 읽을 한 줄 (숫자는 7일 전 대비)
function holderReason(row: {
  status: string;
  net100_change_7d: number | null;
  holder100_change_7d: number | null;
  price_change_7d: number | null;
}) {
  const net = formatPoint(row.net100_change_7d);
  const holder = formatPoint(row.holder100_change_7d);
  const price = formatPercent(row.price_change_7d, 0);
  if (row.status === "조용한 매집")
    return `가격은 ${price}로 거의 그대로인데 큰 지갑 100개가 유통량의 ${net}를 더 모음 → 가격이 움직이기 전 매집 흔적`;
  if (row.status === "분산")
    return `가격이 ${price} 오르는 동안 큰 지갑 100개 보유가 ${holder} 줄어듦 → 오른 가격에 물량을 넘기는 중`;
  if (row.status === "중립") return `큰 변화 없음 (순매집 ${net}, 보유 ${holder}, 가격 ${price})`;
  return "7일치가 쌓이면 판단함";
}

const CHAIN_NAMES: Record<string, string> = {
  bsc: "BSC",
  eth: "이더리움",
  base: "Base",
  arbitrum: "Arbitrum",
  polygon: "Polygon",
  avalanche: "Avalanche",
  optimism: "Optimism",
  sol: "솔라나",
};

function upDownColor(ratio: number) {
  return ratio >= 0 ? "text-red-500" : "text-blue-500";
}

export default async function MmPage() {
  const rows = await getOiAlerts();
  const alerts = rows.filter((r) => r.kind === "alert");
  const alertStats = summarize(rows, "alert");
  const typeStats = ALERT_TYPES.map((type) => ({
    label: `└ ${type}`,
    stats: summarize(
      rows.filter((r) => r.kind === "alert" && alertType(r) === type),
      "alert",
    ),
  }));
  const controlStats = summarize(rows, "control");
  const now = Date.now();
  const watchlist = await getLatestWatchlist();
  const watchlistHit = await getWatchlistHitRate();
  const watchlistResults = await getWatchlistResults();
  // 관찰 후보이면서 최근 7일 안에 OI 급증 알림도 뜬 종목. 두 표에 같은 배지를 붙인다.
  const watchSymbols = new Set(watchlist.map((r) => r.symbol));
  const overlap = new Set(
    alerts
      .filter((r) => now - new Date(r.alerted_at).getTime() <= 7 * 24 * HOUR)
      .map((r) => r.symbol)
      .filter((symbol) => watchSymbols.has(symbol)),
  );
  const holderCoins = await getLatestHolderCoins();
  const holderResults = await getHolderStatusResults();

  return (
    <div className="min-h-screen bg-white pb-14 dark:bg-gray-950 lg:pb-0 lg:pl-56">
      <Navbar active="mm" />
      <main className="mx-auto max-w-6xl px-6 pb-10 pt-6">
        <h1 className="mb-1 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          MM 펌핑 추적
        </h1>
        <p className="mb-6 text-xs leading-relaxed text-gray-500 dark:text-gray-400 sm:text-sm">
          Wintermute·GSR·DWF 같은 대형 마켓메이커(MM)가 붙은 코인의 펌핑 타이밍을 데이터로 추적하는
          프로젝트. 바이낸스 선물 데이터(미결제약정·롱숏 비율)로 펌핑 전 흔적을 찾는 중이고, 다음
          단계로 체인 보유자 쏠림, 마지막으로 의심 날짜만 지갑 이동(Arkham 등)을 확인할 예정.
        </p>

        <h2 className="mb-1 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          검증 현황
        </h2>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          알림이 뜬 뒤 72시간 안에 최고가가 알림 시점보다 30% 이상, 2배(100%) 이상 오른 종목이 전체
          중 몇 %인지 보여줌. 같은 시각 OI 급증이 없던 무작위 비교 종목보다 꾸준히 높아야 의미 있는
          신호임. 알림은 알림 전 4시간 동안 가장 크게 움직인 폭으로 유형을 나눠 따로 집계함 (조용함
          ±5% 이내, 중간 ±5~20%, 급등·급락 20% 초과).
        </p>
        <div className="mb-2 overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
                <th className="px-4 py-2.5 text-left font-medium">구분</th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                  건수
                </th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                  30% 이상 오른 비율
                </th>
                <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                  2배 이상 오른 비율
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "알림 종목", stats: alertStats },
                ...typeStats,
                { label: "비교 종목", stats: controlStats },
              ].map(({ label, stats }) => (
                <tr
                  key={label}
                  className="border-b border-gray-50 last:border-0 dark:border-gray-800"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-700 dark:text-gray-300 sm:px-4">
                    {label}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                    {stats.count}건
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                    {formatShare(stats.hit30)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                    {formatShare(stats.hit100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-8 text-xs text-gray-400 dark:text-gray-500">
          2026-10-24 기록 시작. 시작 전 사전 점검(최근 30일, 바이낸스 USDT 무기한 522종목): 아무
          시점의 72시간 안 +100% 비율 0.5% vs 알림 시점 5.9%(34회 중 2회). 표본이 작아 결론 내리지
          않음. 2026-10-25 가격 조건(±5%)을 없앰 — 최근 30일 다시 계산하니 ±5%는 펌핑(72시간 안 고가
          2배) 39번 중 3번만 잡았고 조건이 없으면 31번 (72시간 안 +100% 비율 6.1% → 7.4%, 대신 알림
          5배·72시간 안 최저 중간값 -10.7% → -14.8%).
        </p>

        <h2 className="mb-1 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          최근 OI 급증 알림
        </h2>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          조건: 4시간 동안 OI(달러 기준) +30% 이상, OI 100만 달러 이상. 같은 종목은 24시간에 한 번만
          기록함. 2026-10-25 전에는 ‘4시간 가격 변화 ±5% 이내’ 조건이 있었음 (첫 알림 3건은 그 사이
          급등했다가 되돌아온 경우). 지금은 가격 변화를 조건이 아니라 유형으로 기록하고, 4시간 안
          최고·최저가도 같이 남김.
        </p>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          OI는 롱과 숏이 항상 같은 양이라 방향을 알 수 없어서 단서를 같이 기록함. 개인 롱/숏 = 롱
          계정 수 ÷ 숏 계정 수, 큰손 롱/숏 = 증거금 상위 20%의 롱 포지션 ÷ 숏 포지션, 테이커 = 직전
          4시간 시장가 매수량 ÷ 매도량 (1보다 크면 사는 쪽이 먼저 들어옴). 2026-10-24 이후 기록부터
          있음.
        </p>
        {alerts.length === 0 ? (
          <p className="rounded-2xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
            아직 조건에 맞는 종목 없음. 매시 5분마다 확인함.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full min-w-[1260px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
                  <th className="px-4 py-2.5 text-left font-medium">시각</th>
                  <th className="px-3 py-2.5 text-left font-medium">종목</th>
                  <th className="px-2 py-2.5 text-left font-medium sm:px-3">유형</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    OI
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    OI 4시간
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    가격 4시간
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    4시간 안 최고·최저
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    펀딩비
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    개인 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    큰손 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    테이커
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    알림 가격
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    72시간 안 최고
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    72시간 안 최저
                  </th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((row) => {
                  const up = row.max_high_72h === null ? null : row.max_high_72h / row.price - 1;
                  const down = row.min_low_72h === null ? null : row.min_low_72h / row.price - 1;
                  const hoursLeft = Math.ceil(
                    (new Date(row.alerted_at).getTime() + 73 * HOUR - now) / HOUR,
                  );
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-gray-50 last:border-0 dark:border-gray-800"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-700 dark:text-gray-300 sm:px-4">
                        {formatKst(row.alerted_at)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 font-medium text-gray-900 dark:text-gray-100 sm:px-3">
                        {row.symbol.replace(/USDT$/, "")}
                        {overlap.has(row.symbol) && (
                          <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                            관찰 후보
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-gray-700 dark:text-gray-300 sm:px-3">
                        {alertType(row)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        ${(row.oi_usd / 1e6).toFixed(1)}M
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${upDownColor(row.oi_change_4h)}`}
                      >
                        {formatPercent(row.oi_change_4h, 0)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${upDownColor(row.price_change_4h)}`}
                      >
                        {formatPercent(row.price_change_4h)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {row.high_4h === null || row.low_4h === null
                          ? "—"
                          : `${formatPercent(row.high_4h / row.price - 1, 0)} / ${formatPercent(row.low_4h / row.price - 1, 0)}`}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {row.funding_rate === null ? "—" : formatPercent(row.funding_rate, 4)}
                      </td>
                      {[row.account_ratio, row.top_position_ratio, row.taker_ratio_4h].map(
                        (ratio, i) => (
                          <td
                            key={i}
                            className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3"
                          >
                            {ratio === null ? "—" : ratio.toFixed(2)}
                          </td>
                        ),
                      )}
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {Number(row.price.toPrecision(5))}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${up === null ? "text-gray-400" : upDownColor(up)}`}
                      >
                        {up === null
                          ? `집계 중 (${Math.max(hoursLeft, 1)}시간 뒤)`
                          : formatPercent(up)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${down === null ? "text-gray-400" : upDownColor(down)}`}
                      >
                        {down === null ? "—" : formatPercent(down)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <h2 className="mb-1 mt-8 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          관찰 후보
        </h2>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          조건: 직전 60일 개인 롱/숏 평균 2.5 이상, 큰손 롱/숏 평균 1.5 이상, 30일 하루 거래대금
          중간값 100만~2000만 달러. 바이낸스 USDT 무기한 519종목의 400일치 분석에서 이 조합은 30일
          안 펌핑(7일 안 종가 2배) 시작 비율이 약 11%였음 (아무 날 평균 4.9%). 10번 중 1번꼴이라
          매매 신호가 아니라 지켜볼 코인을 좁히는 용도임. 매일 한 번 갱신함.
        </p>
        {watchlist.length === 0 ? (
          <p className="rounded-2xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
            아직 기록 없음.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
                  <th className="px-4 py-2.5 text-left font-medium">종목</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    개인 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    큰손 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    거래대금
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    종가
                  </th>
                </tr>
              </thead>
              <tbody>
                {watchlist.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-gray-50 last:border-0 dark:border-gray-800"
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-gray-900 dark:text-gray-100 sm:px-4">
                      {row.symbol.replace(/USDT$/, "")}
                      {overlap.has(row.symbol) && (
                        <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                          OI 알림
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {row.account_ratio_60d.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {row.top_ratio_60d.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      ${(row.volume_30d / 1e6).toFixed(1)}M
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {Number(row.price.toPrecision(5))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {watchlist.length > 0 && (
          <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">
            {watchlist[0].date} (UTC) 일봉까지 계산, {watchlist.length}종목.
          </p>
        )}

        <h3 className="mb-1 mt-6 text-sm font-bold text-gray-900 dark:text-gray-100 sm:text-base">
          지난 후보 결과
        </h3>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          후보로 기록된 날로부터 38일이 지나면 결과를 채움 (펌핑한 것과 안 한 것 모두). 펌핑 = 다음
          날부터 30일 안의 어느 날, 그날 종가 대비 이후 7일 안 종가 2배. 최고 종가 = 다음 날부터
          37일 안 가장 높은 종가. 같은 종목이 매일 다시 기록되므로 건수는 날짜 기준임.
          {watchlistHit.done > 0 &&
            ` 지금까지 ${watchlistHit.done}건 중 ${watchlistHit.pumped}건 펌핑 (${((watchlistHit.pumped / watchlistHit.done) * 100).toFixed(1)}%, 분석 때 약 11%·전체 평균 4.9%).`}
        </p>
        {watchlistResults.length === 0 ? (
          <p className="rounded-2xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
            첫 결과는 2026-12-01 무렵부터 나옴 (2026-10-23 후보 + 38일).
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
                  <th className="px-4 py-2.5 text-left font-medium">기준일</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3">
                    종목
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    개인 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    큰손 롱/숏
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    종가
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    37일 안 최고 종가
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    30일 안 펌핑
                  </th>
                </tr>
              </thead>
              <tbody>
                {watchlistResults.map((row) => {
                  const best =
                    row.max_close_37d === null ? null : row.max_close_37d / row.price - 1;
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-gray-50 last:border-0 dark:border-gray-800"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-700 dark:text-gray-300 sm:px-4">
                        {row.date}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 font-medium text-gray-900 dark:text-gray-100 sm:px-3">
                        {row.symbol.replace(/USDT$/, "")}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {row.account_ratio_60d.toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {row.top_ratio_60d.toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                        {Number(row.price.toPrecision(5))}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${best === null ? "text-gray-400" : upDownColor(best)}`}
                      >
                        {formatPercent(best)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3 ${row.pumped_30d ? "text-red-500" : "text-gray-400"}`}
                      >
                        {row.pumped_30d ? "펌핑" : "아님"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <h2 className="mb-1 mt-8 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          체인 보유자 쏠림
        </h2>
        <p className="mb-3 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          관찰 후보와 OI 급증 알림 코인의 토큰을
          BSC·이더리움·Base·Arbitrum·Polygon·Avalanche·Optimism·솔라나에서 추적해, 종목마다 &quot;큰
          지갑 100개가 7일 동안 모았나, 내보냈나&quot;를 가격 움직임과 같이 봄. 모든 %는 CoinGecko
          유통량 대비이고, 컨트랙트(DEX 풀·브리지 등)는 빼고 셈.
        </p>
        <ul className="mb-3 list-disc space-y-1 pl-5 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
          <li>
            <span className="font-medium text-gray-700 dark:text-gray-300">조용한 매집</span> — 7일
            동안 순매집 상위 100개 지갑이 유통량의 +0.5%p 이상 더 모았는데 가격은 ±10% 안.
          </li>
          <li>
            <span className="font-medium text-gray-700 dark:text-gray-300">분산</span> — 7일 동안
            잔고 상위 100개 지갑 보유가 유통량의 0.5%p 이상 줄었는데 가격은 오름.
          </li>
          <li>
            검증 전 규칙임. 상태마다 이후 30일 안 펌핑 여부를 기록해 맞는지 확인 중. 솔라나 외
            체인은 추적 시작 뒤 움직인 지갑만 보이고, 거래소 지갑이 섞여 있을 수 있음 (확인해서 빼는
            중).
          </li>
        </ul>
        {holderCoins.length === 0 ? (
          <p className="rounded-2xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">
            2026-10-26 첫 기록 예정. 상태 판단은 7일치가 쌓인 2026-11-01부터.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <table className="w-full min-w-[1100px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
                  <th className="px-4 py-2.5 text-left font-medium">종목</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3">
                    상태
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3">
                    읽는 법
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    순매집 7일
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    보유 7일
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    가격 7일
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    상위 100 보유
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3">
                    새 지갑
                  </th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3">
                    체인
                  </th>
                </tr>
              </thead>
              <tbody>
                {holderCoins.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-gray-50 last:border-0 dark:border-gray-800"
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-gray-900 dark:text-gray-100 sm:px-4">
                      {row.symbol.replace(/USDT$/, "")}
                    </td>
                    <td
                      className={`whitespace-nowrap px-2 py-2.5 font-medium sm:px-3 ${row.status === "조용한 매집" ? "text-red-500" : row.status === "분산" ? "text-blue-500" : "text-gray-400"}`}
                    >
                      {row.status}
                    </td>
                    <td className="px-2 py-2.5 text-gray-700 dark:text-gray-300 sm:px-3">
                      {holderReason(row)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {formatPoint(row.net100_change_7d)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {formatPoint(row.holder100_change_7d)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {formatPercent(row.price_change_7d, 0)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {row.circulating_supply
                        ? `${((row.holder100_amount / row.circulating_supply) * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3">
                      {row.new_wallets.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-gray-700 dark:text-gray-300 sm:px-3">
                      {row.chains
                        .split(",")
                        .map((chain) => CHAIN_NAMES[chain] ?? chain)
                        .join("·")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">
          {holderCoins.length > 0 &&
            `${holderCoins[0].date} (UTC) 기준 ${holderCoins.length}종목. `}
          상태별 실제 결과 (30일 안 펌핑, 38일 지난 기록만):{" "}
          {holderResults.every((r) => r.done === 0)
            ? "아직 없음 (첫 결과 2026-12-03 무렵)."
            : holderResults
                .map(
                  (r) =>
                    `${r.status} ${r.done === 0 ? "—" : `${r.pumped}/${r.done} (${((r.pumped / r.done) * 100).toFixed(1)}%)`}`,
                )
                .join(", ")}
        </p>

        <h2 className="mb-1 mt-8 text-base font-bold text-gray-900 dark:text-gray-100 sm:text-lg">
          진행 계획
        </h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm">
          <li>
            <span className="font-medium text-gray-900 dark:text-gray-100">
              선물 데이터 (진행 중)
            </span>{" "}
            — OI 급증 알림과 관찰 후보를 쌓아서, 비교 종목·전체 평균보다 실제로 더 자주 펌핑하는지
            확인.
          </li>
          <li>
            <span className="font-medium text-gray-900 dark:text-gray-100">체인 보유자 쏠림</span> —
            펌핑 전 상위 지갑 보유 비중, 거래소로 들어가는 물량 변화 확인.
          </li>
          <li>
            <span className="font-medium text-gray-900 dark:text-gray-100">지갑 이동 확인</span> —
            앞 단계에서 의심스러운 날짜만 Arkham·Bubblemaps로 MM 지갑 이동 확인.
          </li>
        </ol>
        <p className="mt-6 text-xs text-gray-400 dark:text-gray-500">
          검증 중인 신호이며 투자 권유가 아님. 펌핑 코인은 급등만큼 급락도 빠름.
        </p>
      </main>
      <Footer />
    </div>
  );
}
