import { logEvent } from "@/lib/logger";
import type { Direction } from "@/types/position";

// 주인장 개인 계정 전용 (읽기 전용 API 키). 다른 트레이더 추적에 쓰는 bybit.ts의 공개 시세 API와는 별개.
const BASE_URL = "https://api.bybit.com";
const RECV_WINDOW = "5000";

// Node 전용 crypto 대신 Web Crypto를 쓴다. 트레이더 페이지의 공유 이미지(opengraph-image)가 edge 런타임이라
// 이 파일을 불러오는데, edge에는 Node의 crypto 모듈이 없어서 배포 빌드가 실패했다 (2026-10-31).
async function sign(timestamp: string, queryString: string) {
  const payload = timestamp + process.env.BYBIT_API_KEY + RECV_WINDOW + queryString;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(process.env.BYBIT_API_SECRET!),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

async function signedGet(path: string, params: Record<string, string>) {
  const timestamp = Date.now().toString();
  const queryString = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE_URL}${path}?${queryString}`, {
    headers: {
      "X-BAPI-API-KEY": process.env.BYBIT_API_KEY!,
      "X-BAPI-SIGN": await sign(timestamp, queryString),
      "X-BAPI-TIMESTAMP": timestamp,
      "X-BAPI-RECV-WINDOW": RECV_WINDOW,
    },
    cache: "no-store",
  });
  return res.json();
}

// "rows" 배열 + nextPageCursor 형태로 페이지네이션하는 엔드포인트(입출금 내역 등) 공용 헬퍼.
async function signedGetAllRows<T>(path: string, baseParams: Record<string, string>): Promise<T[]> {
  const rows: T[] = [];
  let cursor = "";
  for (let i = 0; i < 20; i++) {
    const params = cursor ? { ...baseParams, cursor } : baseParams;
    const json = await signedGet(path, params);
    if (json?.retCode !== 0) break;
    const page = (json?.result?.rows ?? []) as T[];
    rows.push(...page);
    cursor = json?.result?.nextPageCursor ?? "";
    if (!cursor || page.length === 0) break;
  }
  return rows;
}

export interface OwnerBalance {
  totalEquity: number;
  totalWalletBalance: number;
  totalUnrealizedPnl: number;
}

// 캐시 없이 매번 조회한다. unstable_cache(10초)를 썼더니 기간이 지난 뒤 첫 요청엔 마지막 방문 시점의
// 오래된 값을 돌려줘서 새로고침을 한두 번 해야 최신이 보였다. 트래픽이 늘면 TODO 7번에서 다시 설계.
export async function getOwnerBalance(): Promise<OwnerBalance | null> {
  try {
    const json = await signedGet("/v5/account/wallet-balance", { accountType: "UNIFIED" });
    const account = json?.result?.list?.[0];
    if (json?.retCode !== 0 || !account) {
      logEvent(
        "error",
        "bybit_private",
        "주인장 잔액 조회 실패",
        JSON.stringify(json).slice(0, 300),
      );
      return null;
    }
    return {
      totalEquity: Number(account.totalEquity),
      totalWalletBalance: Number(account.totalWalletBalance),
      totalUnrealizedPnl: Number(account.totalPerpUPL),
    };
  } catch (error) {
    logEvent("error", "bybit_private", "주인장 잔액 조회 중 예외 발생", String(error));
    return null;
  }
}

export interface OwnerPosition {
  symbol: string;
  direction: Direction;
  quantity: number;
  entryPrice: number;
  currentPrice: number;
  leverage: number;
  liquidationPrice: number | null;
  positionValue: number;
  // 포지션 증거금 (나중에 추가한 증거금 포함). 수량 × 진입가 ÷ 레버리지와 다를 수 있다.
  margin: number;
  unrealizedPnl: number;
  returnOnEquityPercent: number;
  openedAt: string;
  // 손절(SL) 설정 여부. 조건부 주문 조회에 실패하면 알 수 없어서 null (잘못된 경고를 띄우지 않으려고).
  hasStopLoss: boolean | null;
}

interface RawStopOrder {
  symbol: string;
  stopOrderType: string;
  reduceOnly: boolean;
}

// 포지션 전체 손절(tpslMode Full)은 포지션의 stopLoss 값에 나오지만, 부분 손절(PartialStopLoss)이나
// 직접 건 손절 주문(reduceOnly Stop)은 조건부 주문 목록에만 있다. 손절이 걸린 종목 목록을 돌려준다.
async function getStopLossSymbols(): Promise<Set<string> | null> {
  const symbols = new Set<string>();
  let cursor = "";
  for (let i = 0; i < 5; i++) {
    const params: Record<string, string> = {
      category: "linear",
      settleCoin: "USDT",
      orderFilter: "StopOrder",
      limit: "50",
    };
    if (cursor) params.cursor = cursor;
    const json = await signedGet("/v5/order/realtime", params);
    if (json?.retCode !== 0) return null;
    for (const order of (json?.result?.list ?? []) as RawStopOrder[]) {
      const isStopLoss =
        order.stopOrderType === "StopLoss" ||
        order.stopOrderType === "PartialStopLoss" ||
        (order.stopOrderType === "Stop" && order.reduceOnly);
      if (isStopLoss) symbols.add(order.symbol);
    }
    cursor = json?.result?.nextPageCursor ?? "";
    if (!cursor) break;
  }
  return symbols;
}

interface RawOwnerPosition {
  symbol: string;
  side: "Buy" | "Sell";
  size: string;
  avgPrice: string;
  markPrice: string;
  leverage: string;
  liqPrice: string;
  positionValue: string;
  positionIM: string;
  unrealisedPnl: string;
  stopLoss: string;
  openTime: number;
}

// USDT 무기한 선물(linear)만 다룬다 — 주인장 계정이 실제로 쓰는 카테고리.
// getOwnerBalance와 같은 이유로 캐시 없이 매번 조회한다.
export async function getOwnerPositions(): Promise<OwnerPosition[] | null> {
  try {
    const [json, stopLossSymbols] = await Promise.all([
      signedGet("/v5/position/list", { category: "linear", settleCoin: "USDT" }),
      getStopLossSymbols().catch(() => null),
    ]);
    const list = json?.result?.list as RawOwnerPosition[] | undefined;
    if (json?.retCode !== 0 || !Array.isArray(list)) {
      logEvent(
        "error",
        "bybit_private",
        "주인장 포지션 조회 실패",
        JSON.stringify(json).slice(0, 300),
      );
      return null;
    }

    return list.map((position) => {
      const positionIM = Number(position.positionIM || 0);
      const unrealizedPnl = Number(position.unrealisedPnl);
      return {
        symbol: position.symbol,
        direction: position.side === "Buy" ? "Long" : ("Short" as Direction),
        quantity: Number(position.size),
        entryPrice: Number(position.avgPrice),
        currentPrice: Number(position.markPrice),
        leverage: Number(position.leverage),
        liquidationPrice: position.liqPrice ? Number(position.liqPrice) : null,
        positionValue: Number(position.positionValue),
        margin: positionIM,
        unrealizedPnl,
        returnOnEquityPercent: positionIM > 0 ? (unrealizedPnl / positionIM) * 100 : 0,
        openedAt: new Date(position.openTime).toISOString(),
        hasStopLoss:
          Number(position.stopLoss || 0) > 0
            ? true
            : stopLossSymbols === null
              ? null
              : stopLossSymbols.has(position.symbol),
      };
    });
  } catch (error) {
    logEvent("error", "bybit_private", "주인장 포지션 조회 중 예외 발생", String(error));
    return null;
  }
}

export interface CashFlowRecord {
  txId: string;
  type: "deposit" | "withdraw";
  coin: string;
  amount: number;
  occurredAt: string;
}

interface RawDepositRecord {
  coin: string;
  amount: string;
  txID: string;
  successAt: string;
  status: number;
}

// startTime~endTime은 최대 30일 구간만 허용됨(Bybit 제약).
export async function getDeposits(
  startTime: number,
  endTime: number,
): Promise<CashFlowRecord[] | null> {
  try {
    const rows = await signedGetAllRows<RawDepositRecord>("/v5/asset/deposit/query-record", {
      startTime: String(startTime),
      endTime: String(endTime),
      limit: "50",
    });
    return rows
      .filter((row) => row.status === 3) // 3 = 입금 성공
      .map((row) => ({
        txId: row.txID,
        type: "deposit" as const,
        coin: row.coin,
        amount: Number(row.amount),
        occurredAt: new Date(Number(row.successAt)).toISOString(),
      }));
  } catch (error) {
    logEvent("error", "bybit_private", "입금 내역 조회 중 예외 발생", String(error));
    return null;
  }
}

interface RawWithdrawRecord {
  coin: string;
  amount: string;
  txID: string;
  updateTime: string;
  status: string;
}

// startTime~endTime은 최대 30일 구간만 허용됨(Bybit 제약).
export async function getWithdrawals(
  startTime: number,
  endTime: number,
): Promise<CashFlowRecord[] | null> {
  try {
    const rows = await signedGetAllRows<RawWithdrawRecord>("/v5/asset/withdraw/query-record", {
      startTime: String(startTime),
      endTime: String(endTime),
      limit: "50",
    });
    return rows
      .filter((row) => row.status === "success")
      .map((row) => ({
        txId: row.txID,
        type: "withdraw" as const,
        coin: row.coin,
        amount: Number(row.amount),
        occurredAt: new Date(Number(row.updateTime)).toISOString(),
      }));
  } catch (error) {
    logEvent("error", "bybit_private", "출금 내역 조회 중 예외 발생", String(error));
    return null;
  }
}

export interface ClosedTradeRecord {
  orderId: string;
  symbol: string;
  closedPnl: number;
  direction: Direction;
  avgEntryPrice: number;
  // 진입 금액(USDT)과 레버리지. 둘을 나누면 그 포지션에 들어간 증거금이 된다 (승/무/패 판정용).
  entryValue: number;
  leverage: number;
  closedAt: string;
}

interface RawClosedPnl {
  orderId: string;
  symbol: string;
  closedPnl: string;
  // side는 "원래 포지션 방향"이 아니라 "청산 주문 방향"이다 (Buy로 청산 = 원래 Short였던 포지션).
  // 실제 데이터로 검증: side=Sell, 청산가>진입가인데 손익이 플러스였음 → 그 경우는 롱이어야 맞는 계산.
  side: "Buy" | "Sell";
  avgEntryPrice: string;
  cumEntryValue: string;
  leverage: string;
  updatedTime: string;
}

// startTime~endTime은 최대 7일 구간만 허용됨(Bybit 제약). USDT 무기한 선물만 다룬다.
export async function getClosedPnl(
  startTime: number,
  endTime: number,
): Promise<ClosedTradeRecord[] | null> {
  try {
    const rows: RawClosedPnl[] = [];
    let cursor = "";
    for (let i = 0; i < 20; i++) {
      const params: Record<string, string> = {
        category: "linear",
        startTime: String(startTime),
        endTime: String(endTime),
        limit: "100",
      };
      if (cursor) params.cursor = cursor;
      const json = await signedGet("/v5/position/closed-pnl", params);
      // 실패를 "청산 없음"으로 돌려주면 손실한도가 남은 것처럼 보이므로 전체를 실패로 본다.
      if (json?.retCode !== 0) {
        logEvent(
          "error",
          "bybit_private",
          "청산 거래 내역 조회 실패",
          JSON.stringify(json).slice(0, 300),
        );
        return null;
      }
      const page = (json?.result?.list ?? []) as RawClosedPnl[];
      rows.push(...page);
      cursor = json?.result?.nextPageCursor ?? "";
      if (!cursor || page.length === 0) break;
    }
    return rows.map((row) => ({
      orderId: row.orderId,
      symbol: row.symbol,
      closedPnl: Number(row.closedPnl),
      direction: row.side === "Buy" ? ("Short" as Direction) : ("Long" as Direction),
      avgEntryPrice: Number(row.avgEntryPrice),
      entryValue: Number(row.cumEntryValue),
      leverage: Number(row.leverage),
      closedAt: new Date(Number(row.updatedTime)).toISOString(),
    }));
  } catch (error) {
    logEvent("error", "bybit_private", "청산 거래 내역 조회 중 예외 발생", String(error));
    return null;
  }
}

export interface ExecutionRecord {
  symbol: string;
  side: "Buy" | "Sell";
  qty: number;
  // 이 체결 중 기존 포지션을 줄이는 데 쓰인 수량. 0이면 순수하게 포지션을 여는(늘리는) 체결.
  closedSize: number;
  time: number;
}

interface RawExecution {
  symbol: string;
  side: "Buy" | "Sell";
  execQty: string;
  closedSize: string;
  execTime: string;
  execType: string;
}

// 체결 내역. closed-pnl 응답에는 진입 시각이 없어서(createdTime은 청산 주문이 만들어진 시각이라 진입 시각과 다를 수 있음,
// TODO 47 B1a) 여기서 "포지션을 여는 체결"의 시각을 찾는다. 조회 구간은 최대 7일(Bybit 제약).
// 강제청산(BustTrade)·ADL도 포지션을 줄이므로 펀딩만 빼고 모두 가져온다.
export async function getExecutions(
  startTime: number,
  endTime: number,
): Promise<ExecutionRecord[] | null> {
  try {
    const rows: RawExecution[] = [];
    let cursor = "";
    for (let i = 0; i < 50; i++) {
      const params: Record<string, string> = {
        category: "linear",
        startTime: String(startTime),
        endTime: String(endTime),
        limit: "100",
      };
      if (cursor) params.cursor = cursor;
      const json = await signedGet("/v5/execution/list", params);
      // 일부만 받은 채로 진행하면 포지션 구간이 틀어지므로, 한 번이라도 실패하면 전체를 실패로 본다.
      if (json?.retCode !== 0) return null;
      const page = (json?.result?.list ?? []) as RawExecution[];
      rows.push(...page);
      cursor = json?.result?.nextPageCursor ?? "";
      if (!cursor || page.length === 0) break;
    }
    return rows
      .filter((row) => row.execType !== "Funding" && Number(row.execQty) > 0)
      .map((row) => ({
        symbol: row.symbol,
        side: row.side,
        qty: Number(row.execQty),
        closedSize: Number(row.closedSize),
        time: Number(row.execTime),
      }));
  } catch (error) {
    logEvent("error", "bybit_private", "체결 내역 조회 중 예외 발생", String(error));
    return null;
  }
}
