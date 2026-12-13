import { getSupabase } from "@/lib/supabase";

export interface BalanceSnapshot {
  totalEquity: number;
  recordedAt: string;
}

export async function recordBalanceSnapshot(totalEquity: number) {
  const supabase = getSupabase();
  await supabase.from("balance_snapshots").insert({ total_equity: totalEquity });
}

export async function getBalanceSnapshots(): Promise<BalanceSnapshot[]> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("balance_snapshots")
    .select("total_equity, recorded_at")
    .order("recorded_at", { ascending: true });

  return (data ?? []).map((row) => ({
    totalEquity: Number(row.total_equity),
    recordedAt: row.recorded_at,
  }));
}

export async function getLastSnapshotAt(): Promise<number | null> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from("balance_snapshots")
    .select("recorded_at")
    .order("recorded_at", { ascending: false })
    .limit(1);
  return data?.[0] ? Date.parse(data[0].recorded_at) : null;
}

export function kstDate(iso: string) {
  return new Date(Date.parse(iso) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 그날(한국시간) 첫 스냅샷의 총자산. 진입 비중의 분모로 쓴다. 그날 스냅샷이 없으면 null.
// snapshots는 오래된 순으로 정렬돼 있어야 한다.
export function findDayStartEquity(snapshots: BalanceSnapshot[], iso: string): number | null {
  const day = kstDate(iso);
  return snapshots.find((snapshot) => kstDate(snapshot.recordedAt) === day)?.totalEquity ?? null;
}
