"use client";

import { Fragment, useState } from "react";

type Row = Record<string, string | number | null>;

// 모바일에서 앞에서부터 이 개수만 칸으로 보이고, 나머지 AI는 행을 눌러 펼쳐서 본다.
const MOBILE_AI_COUNT = 3;

function formatPercent(value: number | null) {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function valueColor(value: number | null) {
  if (value === null) return "text-gray-300 dark:text-gray-600";
  return value >= 0 ? "text-red-500" : "text-blue-500";
}

function monthLabel(month: string) {
  return `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
}

export default function AiMonthlyTable({
  ais,
  rows,
}: {
  ais: { id: string; name: string }[];
  rows: Row[];
}) {
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const hiddenAis = ais.slice(MOBILE_AI_COUNT);

  return (
    <div className="panel rounded-2xl">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-gray-100 text-gray-400 dark:border-gray-800">
            <th className="px-3 py-2.5 text-left font-medium">월</th>
            {ais.map((ai, index) => (
              <th
                key={ai.id}
                className={`px-2 py-2.5 text-right font-medium ${index >= MOBILE_AI_COUNT ? "hidden md:table-cell" : ""}`}
              >
                <span className="block text-[11px]">AI</span>
                {ai.name.replace(/^AI\s*/, "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((row) => {
            const month = String(row.month);
            const isOpen = openMonth === month;
            return (
              <Fragment key={month}>
                <tr
                  onClick={() => setOpenMonth(isOpen ? null : month)}
                  className="cursor-pointer border-b border-brand-cyan/10 last:border-0 hover:bg-brand-cyan/5 md:cursor-default"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-700 dark:text-gray-300">
                    <span className="mr-1 text-gray-400 md:hidden">{isOpen ? "▾" : "▸"}</span>
                    {monthLabel(month)}
                  </td>
                  {ais.map((ai, index) => {
                    const value = row[ai.id] as number | null;
                    return (
                      <td
                        key={ai.id}
                        className={`px-2 py-2.5 text-right ${valueColor(value)} ${index >= MOBILE_AI_COUNT ? "hidden md:table-cell" : ""}`}
                      >
                        {formatPercent(value)}
                      </td>
                    );
                  })}
                </tr>
                {isOpen && (
                  <tr className="border-b border-brand-cyan/10 bg-brand-cyan/5 md:hidden">
                    <td colSpan={MOBILE_AI_COUNT + 1} className="px-3 py-2.5">
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                        {hiddenAis.map((ai) => {
                          const value = row[ai.id] as number | null;
                          return (
                            <div key={ai.id} className="flex justify-between gap-2">
                              <span className="text-gray-400">{ai.name}</span>
                              <span className={valueColor(value)}>{formatPercent(value)}</span>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
