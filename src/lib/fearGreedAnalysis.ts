// 공포탐욕지수 구간에 들어선 뒤 비트코인이 어땠는지 과거 데이터로만 센다. 예측은 하지 않는다.
// 가격은 지수가 발표되는 UTC 0시 시각의 시가를 쓴다 (그날 종가를 쓰면 지수보다 나중 가격이 섞임).

export interface DailyPoint {
  date: string; // UTC 날짜 "2026-12-15"
  fng: number;
  open: number | null;
  low: number | null;
}

export interface Zone {
  key: string;
  label: string;
  min: number;
  max: number;
}

// alternative.me가 쓰는 5단계 구분
export const ZONES: Zone[] = [
  { key: "extreme-fear", label: "극단적 공포", min: 0, max: 24 },
  { key: "fear", label: "공포", min: 25, max: 46 },
  { key: "neutral", label: "중립", min: 47, max: 54 },
  { key: "greed", label: "탐욕", min: 55, max: 75 },
  { key: "extreme-greed", label: "극단적 탐욕", min: 76, max: 100 },
];

// 같은 구간에 이 기간 안에 다시 들어오면 한 사례로 묶는다 (겹친 표본을 여러 번 세지 않으려고)
const MERGE_DAYS = 30;
const DAY_MS = 86_400_000;

export interface Episode {
  startDate: string;
  // 사례 안에서 가장 낮았던(탐욕 구간이면 가장 높았던) 지수
  extremeValue: number;
  extremeDate: string;
  startPrice: number | null;
  // 시작일 대비 7·30·90일 뒤 시가 수익률. 아직 안 지났거나 가격이 없으면 null
  r7: number | null;
  r30: number | null;
  r90: number | null;
  // 시작 후 30일 안 일 저가가 시작가보다 얼마나 낮았나 (0 이하)
  drop30: number | null;
}

export interface ZoneStats {
  episodes: number;
  // 30일·90일 뒤 값이 있는 사례만 센 통계
  r30: { n: number; up: number; median: number | null };
  r90: { n: number; up: number; median: number | null };
}

function dayIndex(date: string) {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// value 조건에 맞는 날을 찾아 MERGE_DAYS 안에 다시 나오면 한 사례로 묶는다.
export function findEpisodes(
  points: DailyPoint[],
  inZone: (fng: number) => boolean,
  pickExtreme: "min" | "max",
): Episode[] {
  const byDay = new Map<number, DailyPoint>();
  for (const point of points) byDay.set(dayIndex(point.date), point);

  const episodes: Episode[] = [];
  let lastInZone = -Infinity;
  let current: Episode | null = null;

  for (const point of points) {
    if (!inZone(point.fng)) continue;
    const day = dayIndex(point.date);

    if (current === null || day - lastInZone > MERGE_DAYS) {
      const forward = (days: number) => {
        const start = point.open;
        const later = byDay.get(day + days)?.open ?? null;
        return start && later ? later / start - 1 : null;
      };
      let drop30: number | null = null;
      if (point.open && byDay.has(day + 30)) {
        const lows: number[] = [];
        for (let d = day; d <= day + 30; d++) {
          const low = byDay.get(d)?.low;
          if (low) lows.push(low);
        }
        if (lows.length > 0) drop30 = Math.min(0, Math.min(...lows) / point.open - 1);
      }
      current = {
        startDate: point.date,
        extremeValue: point.fng,
        extremeDate: point.date,
        startPrice: point.open,
        r7: forward(7),
        r30: forward(30),
        r90: forward(90),
        drop30,
      };
      episodes.push(current);
    } else {
      const more =
        pickExtreme === "min" ? point.fng < current.extremeValue : point.fng > current.extremeValue;
      if (more) {
        current.extremeValue = point.fng;
        current.extremeDate = point.date;
      }
    }
    lastInZone = day;
  }
  return episodes;
}

function summarize(values: (number | null)[]) {
  const known = values.filter((v): v is number => v !== null);
  return {
    n: known.length,
    up: known.filter((v) => v > 0).length,
    median: median(known),
  };
}

export function zoneStats(episodes: Episode[]): ZoneStats {
  return {
    episodes: episodes.length,
    r30: summarize(episodes.map((e) => e.r30)),
    r90: summarize(episodes.map((e) => e.r90)),
  };
}
