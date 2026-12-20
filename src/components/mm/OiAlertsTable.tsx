"use client";

import { useState } from "react";

// 서버(mm/page.tsx)에서 계산해서 넘기는 한 줄치 값. 클라이언트 번들에 DB 코드를 넣지 않으려고 숫자만 받는다.
export interface OiAlertView {
  id: string;
  time: string;
  // 한국시간 날짜 "2026-12-17" (날짜별 보기용)
  date: string;
  symbol: string;
  overlap: boolean;
  type: string;
  oiMillion: number;
  oiChange: number;
  priceChange: number;
  high4h: number | null;
  low4h: number | null;
  funding: number | null;
  account: number | null;
  top: number | null;
  taker: number | null;
  price: number;
  up: number | null;
  down: number | null;
  hoursLeft: number;
}

const PAGE_SIZE = 20;

function percent(ratio: number, digits = 1) {
  return `${ratio > 0 ? "+" : ""}${(ratio * 100).toFixed(digits)}%`;
}

function color(ratio: number | null) {
  if (ratio === null) return "text-gray-400";
  return ratio >= 0 ? "text-red-500" : "text-blue-500";
}

function ratioText(value: number | null) {
  return value === null ? "—" : value.toFixed(2);
}

const CELL = "whitespace-nowrap px-1.5 py-2.5 text-right lg:px-2";
const MUTED = "text-gray-700 dark:text-gray-300";

// 보이는 페이지 번호: 현재 페이지 앞뒤 2개 + 처음·끝
function pageNumbers(current: number, last: number) {
  const numbers = new Set([1, last]);
  for (let n = current - 2; n <= current + 2; n++) if (n >= 1 && n <= last) numbers.add(n);
  return [...numbers].sort((a, b) => a - b);
}

export default function OiAlertsTable({ rows }: { rows: OiAlertView[] }) {
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const dates = [...new Set(rows.map((row) => row.date))];
  const filtered = date ? rows.filter((row) => row.date === date) : rows;
  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, lastPage);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function changeDate(next: string) {
    setDate(next);
    setPage(1);
    setOpenId(null);
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <label className="text-gray-400" htmlFor="oi-date">
          날짜
        </label>
        <select
          id="oi-date"
          value={date}
          onChange={(e) => changeDate(e.target.value)}
          className="rounded-lg border border-gray-700 bg-gray-800 px-2 py-1 text-gray-100"
        >
          <option value="">전체 ({rows.length}건)</option>
          {dates.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <span className="text-xs text-gray-400">
          {filtered.length}건 · 행을 누르면 자세한 값이 펼쳐짐
        </span>
      </div>

      <div className="panel rounded-2xl">
        <table className="w-full table-fixed border-collapse text-xs lg:text-sm">
          <thead>
            <tr className="whitespace-nowrap border-b border-brand-cyan/20 text-xs text-gray-500 dark:text-gray-400">
              <th className="w-24 px-2 py-2.5 text-left font-medium lg:w-[104px]">시각</th>
              <th className="px-1.5 py-2.5 text-left font-medium lg:w-[116px] lg:px-2">종목</th>
              <th className="w-14 px-1.5 py-2.5 text-left font-medium lg:px-2">유형</th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">OI</th>
              <th className="px-1.5 py-2.5 text-right font-medium lg:px-2">4시간 OI</th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">
                4시간 가격
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">
                개인 롱/숏
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">
                큰손 롱/숏
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">테이커</th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">알림 가격</th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">
                72시간 최고
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium lg:table-cell">
                72시간 최저
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const open = openId === row.id;
              return [
                <tr
                  key={row.id}
                  onClick={() => setOpenId(open ? null : row.id)}
                  className="cursor-pointer border-b border-brand-cyan/10 hover:bg-brand-cyan/5"
                >
                  <td className={`whitespace-nowrap px-2 py-2.5 ${MUTED}`}>{row.time}</td>
                  <td className="whitespace-nowrap px-1.5 py-2.5 font-medium text-gray-100 lg:px-2">
                    {row.symbol}
                    {row.overlap && (
                      <span className="ml-1 rounded bg-amber-900/30 px-1 py-0.5 text-[10px] text-amber-300">
                        후보
                      </span>
                    )}
                  </td>
                  <td className={`whitespace-nowrap px-1.5 py-2.5 lg:px-2 ${MUTED}`}>{row.type}</td>
                  <td className={`hidden lg:table-cell ${CELL} ${MUTED}`}>
                    ${row.oiMillion.toFixed(1)}M
                  </td>
                  <td className={`${CELL} ${color(row.oiChange)}`}>{percent(row.oiChange, 0)}</td>
                  <td className={`hidden lg:table-cell ${CELL} ${color(row.priceChange)}`}>
                    {percent(row.priceChange)}
                  </td>
                  <td className={`hidden lg:table-cell ${CELL} ${MUTED}`}>
                    {ratioText(row.account)}
                  </td>
                  <td className={`hidden lg:table-cell ${CELL} ${MUTED}`}>{ratioText(row.top)}</td>
                  <td className={`hidden lg:table-cell ${CELL} ${MUTED}`}>
                    {ratioText(row.taker)}
                  </td>
                  <td className={`hidden lg:table-cell ${CELL} ${MUTED}`}>
                    {Number(row.price.toPrecision(5))}
                  </td>
                  <td className={`hidden lg:table-cell ${CELL} ${color(row.up)}`}>
                    {row.up === null ? "집계 중" : percent(row.up)}
                  </td>
                  <td className={`hidden lg:table-cell ${CELL} ${color(row.down)}`}>
                    {row.down === null ? "—" : percent(row.down)}
                  </td>
                </tr>,
                open && (
                  <tr
                    key={`${row.id}-detail`}
                    className="border-b border-brand-cyan/10 bg-brand-cyan/5"
                  >
                    <td colSpan={12} className="px-3 py-3">
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3 lg:grid-cols-2">
                        <Detail label="4시간 안 최고 / 최저" lgHidden={false}>
                          {row.high4h === null || row.low4h === null
                            ? "—"
                            : `${percent(row.high4h / row.price - 1, 0)} / ${percent(row.low4h / row.price - 1, 0)}`}
                        </Detail>
                        <Detail label="펀딩비" lgHidden={false}>
                          {row.funding === null ? "—" : percent(row.funding, 4)}
                        </Detail>
                        <Detail label="OI" lgHidden>
                          ${row.oiMillion.toFixed(1)}M
                        </Detail>
                        <Detail label="4시간 가격" lgHidden>
                          {percent(row.priceChange)}
                        </Detail>
                        <Detail label="개인 롱/숏" lgHidden>
                          {ratioText(row.account)}
                        </Detail>
                        <Detail label="큰손 롱/숏" lgHidden>
                          {ratioText(row.top)}
                        </Detail>
                        <Detail label="테이커" lgHidden>
                          {ratioText(row.taker)}
                        </Detail>
                        <Detail label="알림 가격" lgHidden>
                          {Number(row.price.toPrecision(5))}
                        </Detail>
                        <Detail label="72시간 최고" lgHidden>
                          {row.up === null
                            ? `집계 중 (${Math.max(row.hoursLeft, 1)}시간 뒤)`
                            : percent(row.up)}
                        </Detail>
                        <Detail label="72시간 최저" lgHidden>
                          {row.down === null ? "—" : percent(row.down)}
                        </Detail>
                      </dl>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>

      {lastPage > 1 && (
        <nav
          className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm"
          aria-label="페이지"
        >
          {pageNumbers(current, lastPage).map((n, i, all) => (
            <span key={n} className="flex items-center gap-1">
              {i > 0 && n - all[i - 1] > 1 && <span className="text-gray-500">…</span>}
              <button
                type="button"
                onClick={() => {
                  setPage(n);
                  setOpenId(null);
                }}
                className={`min-w-8 rounded-lg px-2 py-1 ${
                  n === current
                    ? "bg-brand-cyan font-semibold text-gray-950"
                    : "border border-gray-700 text-gray-300 hover:border-brand-cyan"
                }`}
              >
                {n}
              </button>
            </span>
          ))}
        </nav>
      )}
    </div>
  );
}

// lgHidden: 넓은 화면에서는 이미 표 칸으로 보이는 값이라 펼침 칸에서 뺀다.
function Detail({
  label,
  lgHidden,
  children,
}: {
  label: string;
  lgHidden: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex justify-between gap-3 ${lgHidden ? "lg:hidden" : ""}`}>
      <dt className="text-gray-400">{label}</dt>
      <dd className="text-gray-200">{children}</dd>
    </div>
  );
}
