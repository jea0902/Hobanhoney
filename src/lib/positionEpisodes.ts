import type { ExecutionRecord } from "@/lib/bybitPrivate";

export interface PositionEpisode {
  symbol: string;
  // 포지션을 처음 연 체결의 시각(ms)
  openedAt: number;
  // 포지션이 0으로 돌아온 마지막 체결의 시각(ms)
  closedAt: number;
}

// 체결을 시간순으로 따라가며, 한 종목의 포지션이 0에서 시작해 0으로 돌아올 때까지를 하나의 포지션으로 묶는다.
// 부분청산·분할 매수가 있어도 "처음 연 체결"이 진입 시각이 된다.
// 조회 구간 시작 전에 이미 열려 있던 포지션은 시작을 알 수 없어서 건너뛴다(그런 포지션은 보통 오래 열려 있어
// 6시간 동기화가 직접 잡는다).
export function findPositionEpisodes(executions: ExecutionRecord[]): PositionEpisode[] {
  const open = new Map<string, { openedAt: number; remaining: number }>();
  const episodes: PositionEpisode[] = [];
  const EPSILON = 1e-6; // 소수 수량 덧셈·뺄셈 오차

  for (const fill of [...executions].sort((a, b) => a.time - b.time)) {
    const current = open.get(fill.symbol);

    // 청산 쪽을 먼저 처리해야 한 번의 체결로 방향이 뒤집히는 경우(청산 후 반대 진입)도 맞는다.
    if (current && fill.closedSize > 0) {
      current.remaining -= fill.closedSize;
      if (current.remaining <= EPSILON) {
        episodes.push({ symbol: fill.symbol, openedAt: current.openedAt, closedAt: fill.time });
        open.delete(fill.symbol);
      }
    }

    const openedSize = fill.qty - fill.closedSize;
    if (openedSize > EPSILON) {
      const tracked = open.get(fill.symbol);
      if (tracked) tracked.remaining += openedSize;
      else open.set(fill.symbol, { openedAt: fill.time, remaining: openedSize });
    }
  }
  return episodes;
}

// 청산 기록 시각(closedAtMs)이 속한 포지션의 진입 시각. 청산 기록 시각과 체결 시각이 몇 초 어긋날 수 있어 여유를 둔다.
const MATCH_SLACK_MS = 60_000;

export function findOpenedAt(
  episodes: PositionEpisode[],
  symbol: string,
  closedAtMs: number,
): number | null {
  const episode = episodes.find(
    (e) =>
      e.symbol === symbol && e.openedAt <= closedAtMs && closedAtMs <= e.closedAt + MATCH_SLACK_MS,
  );
  return episode ? episode.openedAt : null;
}
