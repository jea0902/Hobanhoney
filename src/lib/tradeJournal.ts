import { getSupabase } from "@/lib/supabase";
import { getOwnerPositions } from "@/lib/bybitPrivate";
import { logEvent } from "@/lib/logger";
import { groupIntoTrades } from "@/lib/closedTrades";
import type { GroupedTrade } from "@/lib/closedTrades";
import type { EmotionScore } from "@/lib/journalEmotions";
import type { Direction } from "@/types/position";

export interface JournalEntry {
  id: string;
  symbol: string;
  direction: Direction;
  position_value: number;
  // 증거금(USDT). 진입 비중 = 증거금 ÷ 그날 총자산. 청산 기록과 맞춰지기 전의 옛 항목은 null.
  margin: number | null;
  opened_at: string;
  closed_at: string | null;
  entry_reason: string | null;
  exit_reason: string | null;
  entry_emotions: EmotionScore[] | null;
  exit_emotions: EmotionScore[] | null;
  // Storage 버킷 founder_journal 안의 파일 경로
  entry_image: string | null;
  exit_image: string | null;
  // 종료된 포지션의 실현손익(USDT). 청산 기록(closed_trades)과 맞춰지기 전에는 null.
  realized_pnl: number | null;
}

// Bybit 열린 포지션과 매매일지를 맞춘다. 관리자 매매일지 페이지를 열 때와 6시간 자동 수집 때 부른다.
// 새 포지션 → 항목 생성, 이미 있는 포지션 → 비중 갱신, 사라진 포지션 → 종료 표시.
export async function syncTradeJournal() {
  const positions = await getOwnerPositions();
  // 조회에 실패했을 때 진행 중 항목을 전부 종료로 잘못 표시하지 않게 아무것도 하지 않는다.
  if (!positions) return;

  const supabase = getSupabase();
  const { data } = await supabase
    .from("trade_journal")
    .select("id, symbol, direction")
    .is("closed_at", null);
  const openEntries = (data ?? []) as Pick<JournalEntry, "id" | "symbol" | "direction">[];

  for (const position of positions) {
    const entry = openEntries.find(
      (e) => e.symbol === position.symbol && e.direction === position.direction,
    );
    if (entry) {
      await supabase
        .from("trade_journal")
        .update({ position_value: position.positionValue, margin: position.margin })
        .eq("id", entry.id);
    } else {
      const { error } = await supabase.from("trade_journal").insert({
        symbol: position.symbol,
        direction: position.direction,
        position_value: position.positionValue,
        margin: position.margin,
        opened_at: position.openedAt,
      });
      if (error) logEvent("error", "trade_journal", "매매일지 항목 생성 실패", error.message);
    }
  }

  const closedIds = openEntries
    .filter((e) => !positions.some((p) => p.symbol === e.symbol && p.direction === e.direction))
    .map((e) => e.id);
  if (closedIds.length > 0) {
    await supabase
      .from("trade_journal")
      .update({ closed_at: new Date().toISOString() })
      .in("id", closedIds);
  }
}

// 진입 시각이 이 정도 안쪽으로 같으면 같은 포지션으로 본다 (실시간 동기화가 만든 항목과 청산 기록을 잇는 용도).
const SAME_POSITION_MS = 10 * 60 * 1000;

// 청산 기록(closed_trades)으로 매매일지의 종료 항목을 맞춘다 (TODO 47 B1b).
// 6시간 동기화는 "열려 있는 포지션"만 봐서, 그 사이에 열었다 닫은 짧은 포지션은 한 번도 못 봤다. 청산 기록에는 있으니
// 거기서 항목을 만들고, 실시간 동기화가 이미 만든 항목은 정확한 종료 시각과 실현손익으로 고친다.
// 진행 중인 항목(closed_at이 null)은 건드리지 않는다: 부분청산만 된 열린 포지션도 청산 기록이 생기기 때문에,
// 실제로 사라진 걸 확인하는 쪽(syncTradeJournal)에 맡긴다.
export async function syncClosedTradesToJournal() {
  const supabase = getSupabase();
  const { data: closedRows } = await supabase
    .from("closed_trades")
    .select(
      "closed_pnl, direction, symbol, avg_entry_price, entry_value, leverage, closed_at, opened_at",
    );
  // 진입 시각을 모르는 포지션(체결 내역 보존 범위 밖)은 일지 항목을 만들 수 없어 건너뛴다.
  const positions = groupIntoTrades(
    (closedRows ?? []) as Parameters<typeof groupIntoTrades>[0],
  ).filter((trade): trade is GroupedTrade & { openedAt: string; direction: "Long" | "Short" } =>
    Boolean(trade.openedAt && trade.direction),
  );

  const { data: entryRows } = await supabase
    .from("trade_journal")
    .select("id, symbol, direction, opened_at, closed_at, realized_pnl, margin");
  const entries = (entryRows ?? []) as Pick<
    JournalEntry,
    "id" | "symbol" | "direction" | "opened_at" | "closed_at" | "realized_pnl" | "margin"
  >[];

  for (const position of positions) {
    const entry = entries.find(
      (e) =>
        e.symbol === position.symbol &&
        e.direction === position.direction &&
        Math.abs(Date.parse(e.opened_at) - Date.parse(position.openedAt)) <= SAME_POSITION_MS,
    );

    if (!entry) {
      const { error } = await supabase.from("trade_journal").insert({
        symbol: position.symbol,
        direction: position.direction,
        position_value: position.entryValue,
        margin: position.margin > 0 ? position.margin : null,
        opened_at: position.openedAt,
        closed_at: position.lastClosedAt,
        realized_pnl: position.pnl,
      });
      if (error)
        logEvent("error", "trade_journal", "청산 기록으로 일지 항목 생성 실패", error.message);
      continue;
    }
    if (!entry.closed_at) continue;

    const pnlChanged =
      entry.realized_pnl === null || Math.abs(Number(entry.realized_pnl) - position.pnl) > 1e-9;
    const closedChanged = Date.parse(entry.closed_at) !== Date.parse(position.lastClosedAt);
    const marginChanged =
      position.margin > 0 &&
      (entry.margin === null || Math.abs(Number(entry.margin) - position.margin) > 1e-9);
    if (pnlChanged || closedChanged || marginChanged) {
      await supabase
        .from("trade_journal")
        .update({
          closed_at: position.lastClosedAt,
          realized_pnl: position.pnl,
          ...(position.margin > 0 && { margin: position.margin }),
        })
        .eq("id", entry.id);
    }
  }
}

const JOURNAL_COLUMNS =
  "id, symbol, direction, position_value, margin, opened_at, closed_at, entry_reason, exit_reason, realized_pnl, entry_emotions, exit_emotions, entry_image, exit_image";

function toJournalEntry(row: JournalEntry): JournalEntry {
  return {
    ...row,
    position_value: Number(row.position_value),
    margin: row.margin === null ? null : Number(row.margin),
    realized_pnl: row.realized_pnl === null ? null : Number(row.realized_pnl),
  };
}

export async function getJournalEntries(): Promise<JournalEntry[]> {
  const { data } = await getSupabase()
    .from("trade_journal")
    .select(JOURNAL_COLUMNS)
    .order("opened_at", { ascending: false });
  return ((data ?? []) as JournalEntry[]).map(toJournalEntry);
}

// 관리자 매매일지 화면용. 범위를 넘는 페이지를 달라고 해도 마지막 페이지를 돌려준다.
export async function getJournalPage(page: number, pageSize: number) {
  const supabase = getSupabase();
  const { count } = await supabase
    .from("trade_journal")
    .select("id", { count: "exact", head: true });
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const currentPage = Math.min(page, totalPages);
  const from = (currentPage - 1) * pageSize;
  const { data } = await supabase
    .from("trade_journal")
    .select(JOURNAL_COLUMNS)
    .order("opened_at", { ascending: false })
    .range(from, from + pageSize - 1);
  return {
    entries: ((data ?? []) as JournalEntry[]).map(toJournalEntry),
    total: count ?? 0,
    page: currentPage,
    totalPages,
  };
}
