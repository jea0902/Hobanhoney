import { getJournalPage, syncClosedTradesToJournal, syncTradeJournal } from "@/lib/tradeJournal";
import { findDayStartEquity, getBalanceSnapshots } from "@/lib/balanceSnapshots";
import { JOURNAL_EMOTIONS } from "@/lib/journalEmotions";
import type { EmotionScore } from "@/lib/journalEmotions";
import { getSupabase } from "@/lib/supabase";
import { displaySymbol } from "@/lib/symbol";
import { saveJournalReasons } from "./actions";
import Pagination, { pageFromParam } from "../Pagination";

// 항목마다 사진·글 입력칸이 있는 카드라서 한 페이지에 10개만.
const PAGE_SIZE = 10;

export const dynamic = "force-dynamic";

const INPUT_CLASS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-cyan dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:focus:border-brand-cyan";

function formatKst(iso: string) {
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

// 진입용·종료용 감정 칸과 사진 칸이 같은 모양이라 한 덩어리로 둔다.
function EmotionAndImage({
  prefix,
  emotions,
  imageUrl,
}: {
  prefix: "entry" | "exit";
  emotions: EmotionScore[] | null;
  imageUrl: string | null;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {prefix === "entry" ? "진입" : "종료"} 시 감정 (해당하는 것만 체크하고 강도 %)
        </span>
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          {JOURNAL_EMOTIONS.map((name, index) => {
            const saved = emotions?.find((emotion) => emotion.name === name);
            return (
              <label key={name} className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  name={`${prefix}_emo_${index}`}
                  defaultChecked={Boolean(saved)}
                  className="accent-[#36D9D0]"
                />
                <span className="flex-1">{name}</span>
                <input
                  type="number"
                  name={`${prefix}_emo_pct_${index}`}
                  defaultValue={saved?.percent ?? 50}
                  min={0}
                  max={100}
                  className="w-16 rounded border border-gray-700 bg-gray-800 px-2 py-0.5 text-right text-xs text-gray-100 outline-none focus:border-brand-cyan"
                />
                <span className="text-xs text-gray-400">%</span>
              </label>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {prefix === "entry" ? "진입" : "종료"} 사진 (2MB 이하)
        </span>
        {imageUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage 공개 URL, 관리자만 보는 화면 */}
            <img
              src={imageUrl}
              alt=""
              className="max-h-64 self-start rounded-lg border border-gray-700"
            />
            <label className="flex items-center gap-2 text-xs text-gray-400">
              <input type="checkbox" name={`${prefix}_image_remove`} className="accent-[#36D9D0]" />
              사진 삭제
            </label>
          </>
        )}
        <input
          type="file"
          name={`${prefix}_image`}
          accept="image/*"
          className="text-xs text-gray-400"
        />
      </div>
    </div>
  );
}

export default async function JournalAdminPage({
  searchParams,
}: {
  searchParams: { page?: string };
}) {
  // 페이지를 열 때마다 Bybit 열린 포지션과 맞춰서, 새로 진입한 포지션이 바로 항목으로 생긴다.
  await syncTradeJournal();
  await syncClosedTradesToJournal();
  const storage = getSupabase().storage.from("founder_journal");
  const [{ entries, total, page, totalPages }, snapshots] = await Promise.all([
    getJournalPage(pageFromParam(searchParams.page), PAGE_SIZE),
    getBalanceSnapshots(),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">매매일지</h1>
        <p className="mt-1 text-xs text-gray-400">
          진입하면 날짜·종목·포지션·진입 비중(증거금 ÷ 그날 첫 총자산 스냅샷)이 자동 기록됨 (이
          페이지를 열 때와 6시간마다 Bybit와 동기화). 그 사이에 열었다 닫은 짧은 포지션은 Bybit 청산
          기록·체결 내역으로 나중에 채워지고, 종료된 항목에는 실현손익(USDT)이 붙음.
        </p>
      </div>

      {total === 0 && (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-400 dark:border-gray-700 dark:bg-gray-900">
          아직 기록된 매매 없음.
        </p>
      )}

      {entries.map((entry) => {
        const isLong = entry.direction === "Long";
        const dayEquity = findDayStartEquity(snapshots, entry.opened_at);
        const weightPercent =
          entry.margin !== null && dayEquity ? (entry.margin / dayEquity) * 100 : null;
        const needsExitReason = entry.closed_at !== null && !entry.exit_reason;
        return (
          <form
            key={entry.id}
            action={saveJournalReasons.bind(null, entry.id)}
            className="panel flex flex-col gap-3 rounded-2xl p-5"
          >
            <input type="hidden" name="page" value={page} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-base font-bold text-gray-900 dark:text-gray-100">
                  {displaySymbol(entry.symbol)}
                </span>
                <span className={`text-sm font-bold ${isLong ? "text-red-500" : "text-blue-500"}`}>
                  {entry.direction}
                </span>
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  {entry.position_value.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT
                </span>
                {entry.realized_pnl !== null && (
                  <span
                    className={`text-sm font-bold ${entry.realized_pnl >= 0 ? "text-red-500" : "text-blue-500"}`}
                  >
                    {entry.realized_pnl > 0 ? "+" : ""}
                    {entry.realized_pnl.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDT
                  </span>
                )}
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  entry.closed_at
                    ? "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                    : "bg-green-50 text-green-600 dark:bg-green-950/40 dark:text-green-400"
                }`}
              >
                {entry.closed_at ? "종료" : "진행 중"}
              </span>
            </div>
            <p className="-mt-2 text-xs text-gray-400">
              진입 {formatKst(entry.opened_at)} · 비중{" "}
              {weightPercent === null ? "—" : `${weightPercent.toFixed(1)}%`}
              {entry.closed_at &&
                ` · ${entry.realized_pnl === null ? "종료 확인" : "종료"} ${formatKst(entry.closed_at)}`}
            </p>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                진입 근거
              </span>
              <textarea
                name="entry_reason"
                defaultValue={entry.entry_reason ?? ""}
                rows={3}
                className={`${INPUT_CLASS} [field-sizing:content]`}
              />
            </label>
            <EmotionAndImage
              prefix="entry"
              emotions={entry.entry_emotions}
              imageUrl={
                entry.entry_image ? storage.getPublicUrl(entry.entry_image).data.publicUrl : null
              }
            />
            <label className="flex flex-col gap-1">
              <span
                className={`text-xs font-medium ${needsExitReason ? "text-red-500" : "text-gray-500 dark:text-gray-400"}`}
              >
                종료 근거{needsExitReason && " (종료됨 — 작성 필요)"}
              </span>
              <textarea
                name="exit_reason"
                defaultValue={entry.exit_reason ?? ""}
                rows={3}
                className={`${INPUT_CLASS} [field-sizing:content]`}
              />
            </label>

            <EmotionAndImage
              prefix="exit"
              emotions={entry.exit_emotions}
              imageUrl={
                entry.exit_image ? storage.getPublicUrl(entry.exit_image).data.publicUrl : null
              }
            />

            <button
              type="submit"
              className="self-end rounded-lg bg-brand-cyan px-4 py-2 text-sm font-semibold text-gray-950 hover:brightness-110"
            >
              저장
            </button>
          </form>
        );
      })}

      <Pagination basePath="/admin/journal" page={page} totalPages={totalPages} />
    </div>
  );
}
