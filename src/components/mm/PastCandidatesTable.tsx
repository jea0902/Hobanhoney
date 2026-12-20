"use client";

import { useState } from "react";
import Pagination from "@/components/mm/Pagination";

export interface PastCandidateView {
  id: string;
  date: string;
  symbol: string;
  account: number;
  top: number;
  price: number;
  // 다음 날부터 37일 안 가장 높은 종가 ÷ 후보일 종가 - 1
  best: number | null;
  pumped: boolean;
}

const PAGE_SIZE = 20;
const CELL = "whitespace-nowrap px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3";

export default function PastCandidatesTable({ rows }: { rows: PastCandidateView[] }) {
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const dates = [...new Set(rows.map((row) => row.date))];
  const filtered = date ? rows.filter((row) => row.date === date) : rows;
  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, lastPage);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <label className="text-gray-400" htmlFor="past-date">
          기준일
        </label>
        <select
          id="past-date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setPage(1);
            setOpenId(null);
          }}
          className="rounded-lg border border-gray-700 bg-gray-800 px-2 py-1 text-gray-100"
        >
          <option value="">전체 ({rows.length}건)</option>
          {dates.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <span className="text-xs text-gray-400">{filtered.length}건</span>
      </div>

      <div className="panel rounded-2xl">
        <p className="px-3 pt-2 text-xs text-gray-400 md:hidden">행을 누르면 나머지 값이 펼쳐짐</p>
        <table className="w-full border-collapse text-xs md:text-sm">
          <thead>
            <tr className="whitespace-nowrap border-b border-brand-cyan/20 text-gray-500 dark:text-gray-400">
              <th className="px-2 py-2.5 text-left font-medium sm:px-4">기준일</th>
              <th className="px-2 py-2.5 text-left font-medium sm:px-3">종목</th>
              <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
                개인 롱/숏
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
                큰손 롱/숏
              </th>
              <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
                종가
              </th>
              <th className="px-2 py-2.5 text-right font-medium sm:px-3">
                <span className="hidden md:inline">37일 안 </span>최고 종가
              </th>
              <th className="px-2 py-2.5 text-right font-medium sm:px-3">
                <span className="hidden md:inline">30일 안 </span>펌핑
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
                  className="cursor-pointer border-b border-brand-cyan/10 hover:bg-brand-cyan/5 md:cursor-default"
                >
                  <td className="whitespace-nowrap px-2 py-2.5 text-gray-700 dark:text-gray-300 sm:px-4">
                    {row.date}
                  </td>
                  <td className="break-words px-2 py-2.5 font-medium text-gray-100 sm:px-3">
                    {row.symbol}
                  </td>
                  <td className={`hidden md:table-cell ${CELL}`}>{row.account.toFixed(2)}</td>
                  <td className={`hidden md:table-cell ${CELL}`}>{row.top.toFixed(2)}</td>
                  <td className={`hidden md:table-cell ${CELL}`}>
                    {Number(row.price.toPrecision(5))}
                  </td>
                  <td
                    className={`whitespace-nowrap px-2 py-2.5 text-right sm:px-3 ${
                      row.best === null
                        ? "text-gray-400"
                        : row.best >= 0
                          ? "text-red-500"
                          : "text-blue-500"
                    }`}
                  >
                    {row.best === null
                      ? "—"
                      : `${row.best > 0 ? "+" : ""}${(row.best * 100).toFixed(1)}%`}
                  </td>
                  <td
                    className={`whitespace-nowrap px-2 py-2.5 text-right font-medium sm:px-3 ${
                      row.pumped ? "text-red-500" : "text-gray-400"
                    }`}
                  >
                    {row.pumped ? "펌핑" : "아님"}
                  </td>
                </tr>,
                open && (
                  <tr
                    key={`${row.id}-detail`}
                    className="border-b border-brand-cyan/10 bg-brand-cyan/5 md:hidden"
                  >
                    <td colSpan={4} className="px-3 py-3 text-xs">
                      <dl className="grid grid-cols-1 gap-y-1.5 min-[400px]:grid-cols-3 min-[400px]:gap-x-4">
                        <Detail label="개인 롱/숏">{row.account.toFixed(2)}</Detail>
                        <Detail label="큰손 롱/숏">{row.top.toFixed(2)}</Detail>
                        <Detail label="종가">{Number(row.price.toPrecision(5))}</Detail>
                      </dl>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
      <Pagination
        current={current}
        last={lastPage}
        onChange={(n) => {
          setPage(n);
          setOpenId(null);
        }}
      />
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-400">{label}</dt>
      <dd className="text-gray-200">{children}</dd>
    </div>
  );
}
