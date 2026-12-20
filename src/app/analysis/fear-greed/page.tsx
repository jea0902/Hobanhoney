import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/home/Navbar";
import Footer from "@/components/home/Footer";
import FearGreedChart from "@/components/analysis/FearGreedChart";
import EpisodesTable, { type EpisodeView } from "@/components/analysis/EpisodesTable";
import {
  findEpisodes,
  zoneStats,
  ZONES,
  type DailyPoint,
  type Episode,
} from "@/lib/fearGreedAnalysis";
import { getFearGreedHistory } from "@/lib/fearGreedHistory";

const title = "비트코인 공포탐욕지수 차트 · 극단적 공포 이후 가격은 어땠나 | 호반꿀";
const description =
  "비트코인 공포탐욕지수 차트와 그래프. 2018년부터 쌓인 코인 공포탐욕지수와 비트코인 가격을 이어, 지수가 극단적 공포(10 이하)까지 내려간 뒤 7일·30일·90일 뒤 가격이 어땠는지 과거 기록으로 정리함.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "호반꿀", locale: "ko_KR", type: "article" },
};

// 외부 API 두 곳을 부르는 페이지라 방문자마다 부르지 않고 1시간마다 다시 만든다 (Vercel 무료 한도)
export const dynamic = "force-static";
export const revalidate = 3600;

const EXTREME_THRESHOLD = 10;

function formatReturn(value: number | null) {
  if (value === null) return "—";
  const percent = Math.round(value * 100);
  if (percent === 0) return "0%";
  return `${percent > 0 ? "+" : ""}${percent}%`;
}

// 오르면 빨강, 내리면 파랑 (한국 관례)
function tone(value: number | null) {
  if (value === null) return "text-gray-400";
  return Math.round(value * 100) === 0
    ? "text-gray-300"
    : value > 0
      ? "text-red-500"
      : "text-blue-400";
}

function formatPrice(value: number | null) {
  return value === null ? "—" : `$${Math.round(value).toLocaleString("en-US")}`;
}

function toView(episode: Episode): EpisodeView {
  return {
    startDate: episode.startDate,
    extremeValue: episode.extremeValue,
    price: formatPrice(episode.startPrice),
    r7: formatReturn(episode.r7),
    r30: formatReturn(episode.r30),
    r90: formatReturn(episode.r90),
    drop30: formatReturn(episode.drop30),
    tone7: tone(episode.r7),
    tone30: tone(episode.r30),
    tone90: tone(episode.r90),
  };
}

export default async function FearGreedAnalysisPage() {
  const points = await getFearGreedHistory();

  return (
    <div className="min-h-screen pb-14 lg:pb-0 lg:pl-56">
      <Navbar active="analysis" />
      <main className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6">
        <h1 className="glow-gold mb-1 text-base font-bold text-brand-gold sm:text-lg">
          비트코인 공포탐욕지수 차트 · 극단적 공포 이후 어땠나
        </h1>
        <p className="mb-2 text-xs text-gray-400 sm:text-sm">
          2018년 2월부터 매일 쌓인 코인 공포탐욕지수와 같은 날 비트코인 가격을 이어서, 지수가 특정
          구간에 들어선 뒤 가격이 어땠는지 과거 기록만 정리함. 앞날을 예측하거나 매매를 권하는 글이
          아님.
        </p>

        {points === null ? (
          <p className="panel mt-6 rounded-2xl p-6 text-center text-sm text-gray-400">
            데이터를 불러오지 못함. 잠시 뒤 다시 확인해 주세요.
          </p>
        ) : (
          <Report points={points} />
        )}

        <p className="mt-8 text-xs text-gray-500">
          관련 글:{" "}
          <Link href="/guides/fear-greed-index" className="text-brand-cyan underline">
            공포탐욕지수 읽는 법
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}

function Report({ points }: { points: DailyPoint[] }) {
  const latest = points[points.length - 1];
  const latestPrice = [...points].reverse().find((p) => p.open !== null)?.open ?? null;
  const currentZone = ZONES.find((z) => latest.fng >= z.min && latest.fng <= z.max);

  const extreme = findEpisodes(points, (v) => v <= EXTREME_THRESHOLD, "min");
  const extremeStats = zoneStats(extreme);
  const lowestValue = Math.min(...points.map((p) => p.fng));
  const lowestDays = points.filter((p) => p.fng === lowestValue);

  const chartPoints = points.map((p) => ({ d: p.date, p: p.open, f: p.fng }));

  return (
    <>
      <div className="mb-4 mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="panel rounded-2xl p-4">
          <p className="text-xs text-gray-400">오늘 지수 ({latest.date} UTC)</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-gold">
            {latest.fng} <span className="text-base">{currentZone?.label}</span>
          </p>
        </div>
        <div className="panel rounded-2xl p-4">
          <p className="text-xs text-gray-400">비트코인 (오늘 시가)</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-gold">{formatPrice(latestPrice)}</p>
        </div>
        <div className="panel rounded-2xl p-4">
          <p className="text-xs text-gray-400">지수 역대 최저</p>
          <p className="mt-1 text-2xl font-extrabold text-brand-gold">{lowestValue}</p>
          <p className="mt-1 text-xs text-gray-400">
            {lowestDays.length}일 기록 (가장 최근 {lowestDays[lowestDays.length - 1].date})
          </p>
        </div>
      </div>

      <p className="mb-3 text-sm text-gray-300">
        지수가 {EXTREME_THRESHOLD} 이하로 내려간 사례는 {extremeStats.episodes}번이었고, 시작일
        가격과 견주면 30일 뒤에 올라 있던 경우는 {extremeStats.r30.up}/{extremeStats.r30.n}번, 90일
        뒤에는 {extremeStats.r90.up}/{extremeStats.r90.n}번이었음. 사례가 적어서 결론을 낼 숫자는
        아님.
      </p>

      <FearGreedChart points={chartPoints} markDates={extreme.map((e) => e.startDate)} />

      <h2 className="glow-gold mb-1 mt-8 text-base font-bold text-brand-gold sm:text-lg">
        지수 {EXTREME_THRESHOLD} 이하로 내려간 사례
      </h2>
      <p className="mb-3 text-xs text-gray-400 sm:text-sm">
        사례마다 시작일 가격과 견준 7일·30일·90일 뒤 가격 변화와, 30일 안에 가장 크게 내려간 폭. —
        는 아직 그만큼 시간이 지나지 않은 경우.
      </p>
      <EpisodesTable rows={[...extreme].reverse().map(toView)} />

      <h2 className="glow-gold mb-1 mt-8 text-base font-bold text-brand-gold sm:text-lg">
        구간별로 보면
      </h2>
      <p className="mb-3 text-xs text-gray-400 sm:text-sm">
        지수가 그 구간에 처음 들어선 날부터 센 결과. 상승 = 그날보다 가격이 올라 있던 사례 수.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ZONES.map((zone) => {
          const high = zone.key === "greed" || zone.key === "extreme-greed";
          const stats = zoneStats(
            findEpisodes(points, (v) => v >= zone.min && v <= zone.max, high ? "max" : "min"),
          );
          return (
            <div key={zone.key} className="panel rounded-2xl p-4">
              <p className="text-sm font-bold text-gray-100">
                {zone.label}{" "}
                <span className="text-xs font-normal text-gray-400">
                  {zone.min}~{zone.max}
                </span>
              </p>
              <p className="mt-1 text-xs text-gray-400">{stats.episodes}번 들어섬</p>
              {[
                { label: "30일 뒤", s: stats.r30 },
                { label: "90일 뒤", s: stats.r90 },
              ].map(({ label, s }) => (
                <p key={label} className="mt-2 text-sm text-gray-300">
                  {label} 상승 {s.up}/{s.n}번 · 중앙값{" "}
                  <span className={tone(s.median)}>{formatReturn(s.median)}</span>
                </p>
              ))}
            </div>
          );
        })}
      </div>

      <details className="mt-8 text-xs text-gray-400 sm:text-sm">
        <summary className="cursor-pointer text-brand-cyan">계산 기준과 한계 보기</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            지수는 alternative.me가 매일 UTC 0시에 발표하는 값, 가격은 그 시각의 비트코인 시가(야후
            BTC-USD)를 씀. 같은 날 종가를 쓰면 지수보다 나중 가격이 섞여서 시가로 맞춤.
          </li>
          <li>
            같은 구간에 30일 안에 다시 들어서면 한 사례로 묶음. 연속된 날짜를 여러 번 세서 표본이
            부풀지 않게 하려는 것임.
          </li>
          <li>
            7일·30일·90일 뒤 변화는 시작일 시가 대비 그 날짜 시가의 변화율. 30일 안 최대 하락은
            시작일부터 30일 동안의 일 저가 중 가장 낮은 값 기준.
          </li>
          <li>
            표본이 적고 대부분 같은 시장 흐름 속에 있어서 같은 결과가 다시 나온다는 근거가 되지
            않음. 과거 기록을 정리한 것이고 투자 권유가 아님.
          </li>
          <li>
            다른 곳(CNN 등)의 공포탐욕지수는 계산 방식이 달라 값이 다름. 이 페이지는
            alternative.me의 코인 지수만 씀.
          </li>
        </ul>
      </details>
    </>
  );
}
