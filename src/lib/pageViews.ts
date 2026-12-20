import { createHash } from "crypto";
import { getSupabase } from "@/lib/supabase";

const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;
const PAGE_ROWS = 1000;

// 한국시간 날짜 "2026-12-20"
export function kstDate(time: number) {
  return new Date(time + KST_OFFSET_MS).toISOString().slice(0, 10);
}

// 검색엔진·링크 미리보기·스크립트 같은 자동 접속은 방문자로 세지 않는다
const BOT_PATTERN =
  /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|axios|node-fetch/i;

export function isBot(userAgent: string) {
  return userAgent === "" || BOT_PATTERN.test(userAgent);
}

// IP와 브라우저 정보에 날짜와 비밀 값을 섞어 해시로 바꾼다. 날짜가 섞여 있어 다음 날엔 같은 사람도 다른 값이 되고,
// 비밀 값이 없으면 해시만으로 IP를 역추적할 수 있어서 salt가 없으면 기록하지 않는다.
export function hashVisitor(ip: string, userAgent: string, salt: string, now = Date.now()) {
  return createHash("sha256")
    .update(`${salt}|${kstDate(now)}|${ip}|${userAgent}`)
    .digest("hex")
    .slice(0, 32);
}

export interface DailyVisits {
  date: string;
  visitors: number;
  views: number;
}

export interface PageVisits {
  path: string;
  visitors: number;
  views: number;
}

interface ViewRow {
  viewed_at: string;
  path: string;
  visitor: string;
}

// Supabase는 한 번에 1000행까지만 줘서 끝까지 이어서 받는다.
async function getViewsSince(sinceIso: string): Promise<ViewRow[] | null> {
  const supabase = getSupabase();
  const rows: ViewRow[] = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .from("page_views")
      .select("viewed_at, path, visitor")
      .gte("viewed_at", sinceIso)
      .order("viewed_at", { ascending: true })
      .range(from, from + PAGE_ROWS - 1);
    if (error) return null;
    rows.push(...(data as ViewRow[]));
    if (data.length < PAGE_ROWS) return rows;
  }
}

// 최근 days일(오늘 포함)의 날짜별 방문자·페이지뷰와, 최근 7일 인기 페이지. 테이블이 없으면 null.
export async function getVisitStats(days: number) {
  const now = Date.now();
  const firstDate = kstDate(now - (days - 1) * DAY_MS);
  const since = new Date(`${firstDate}T00:00:00+09:00`).toISOString();
  const rows = await getViewsSince(since);
  if (rows === null) return null;

  const byDate = new Map<string, { visitors: Set<string>; views: number }>();
  for (let i = days - 1; i >= 0; i--) {
    byDate.set(kstDate(now - i * DAY_MS), { visitors: new Set(), views: 0 });
  }
  const weekStart = kstDate(now - 6 * DAY_MS);
  const byPath = new Map<string, { visitors: Set<string>; views: number }>();

  for (const row of rows) {
    const date = kstDate(new Date(row.viewed_at).getTime());
    const day = byDate.get(date);
    if (day) {
      day.visitors.add(row.visitor);
      day.views += 1;
    }
    if (date >= weekStart) {
      const page = byPath.get(row.path) ?? { visitors: new Set<string>(), views: 0 };
      page.visitors.add(row.visitor);
      page.views += 1;
      byPath.set(row.path, page);
    }
  }

  const daily: DailyVisits[] = [...byDate].map(([date, v]) => ({
    date,
    visitors: v.visitors.size,
    views: v.views,
  }));
  const pages: PageVisits[] = [...byPath]
    .map(([path, v]) => ({ path, visitors: v.visitors.size, views: v.views }))
    .sort((a, b) => b.views - a.views);

  // 집계가 시작된 날 (그 전 날짜는 0이 아니라 기록 자체가 없음)
  const firstRecorded = rows.length > 0 ? kstDate(new Date(rows[0].viewed_at).getTime()) : null;
  return { daily, pages, firstRecorded };
}
