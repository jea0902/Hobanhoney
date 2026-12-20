"use client";

import { useState } from "react";

// 서버에서 글자까지 만들어 넘긴다. 클라이언트는 펼침 상태만 관리.
export interface EpisodeView {
  startDate: string;
  extremeValue: number;
  price: string;
  r7: string;
  r30: string;
  r90: string;
  drop30: string;
  // 부호 색: 오르면 빨강, 내리면 파랑 (한국 관례)
  tone7: string;
  tone30: string;
  tone90: string;
}

const CELL = "whitespace-nowrap px-2 py-2.5 text-right sm:px-3";

export default function EpisodesTable({ rows }: { rows: EpisodeView[] }) {
  const [openDate, setOpenDate] = useState<string | null>(null);

  return (
    <div className="panel rounded-2xl">
      <p className="px-3 pt-2 text-xs text-gray-400 md:hidden">행을 누르면 나머지 값이 펼쳐짐</p>
      <table className="w-full border-collapse text-xs md:text-sm">
        <thead>
          <tr className="border-b border-brand-cyan/20 text-gray-400">
            <th className="px-2 py-2.5 text-left font-medium sm:px-4">시작일</th>
            <th className="px-2 py-2.5 text-right font-medium sm:px-3">최저 지수</th>
            <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              시작 가격
            </th>
            <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              7일 뒤
            </th>
            <th className="px-2 py-2.5 text-right font-medium sm:px-3">30일 뒤</th>
            <th className="px-2 py-2.5 text-right font-medium sm:px-3">90일 뒤</th>
            <th className="hidden px-2 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              30일 안 최대 하락
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const open = openDate === row.startDate;
            return [
              <tr
                key={row.startDate}
                onClick={() => setOpenDate(open ? null : row.startDate)}
                className="cursor-pointer border-b border-brand-cyan/10 hover:bg-brand-cyan/5 md:cursor-default"
              >
                <td className="whitespace-nowrap px-2 py-2.5 text-gray-300 sm:px-4">
                  {row.startDate}
                </td>
                <td className={`${CELL} font-medium text-gray-100`}>{row.extremeValue}</td>
                <td className={`hidden md:table-cell ${CELL} text-gray-300`}>{row.price}</td>
                <td className={`hidden md:table-cell ${CELL} ${row.tone7}`}>{row.r7}</td>
                <td className={`${CELL} ${row.tone30}`}>{row.r30}</td>
                <td className={`${CELL} ${row.tone90}`}>{row.r90}</td>
                <td className={`hidden md:table-cell ${CELL} text-blue-400`}>{row.drop30}</td>
              </tr>,
              open && (
                <tr
                  key={`${row.startDate}-detail`}
                  className="border-b border-brand-cyan/10 bg-brand-cyan/5 md:hidden"
                >
                  <td colSpan={4} className="px-3 py-3 text-xs">
                    <dl className="grid grid-cols-1 gap-y-1.5">
                      <Detail label="시작 가격">{row.price}</Detail>
                      <Detail label="7일 뒤">
                        <span className={row.tone7}>{row.r7}</span>
                      </Detail>
                      <Detail label="30일 안 최대 하락">
                        <span className="text-blue-400">{row.drop30}</span>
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
