"use client";

import { useState } from "react";

// 서버(mm/page.tsx)에서 글자까지 만들어 넘긴다. 클라이언트는 펼침 상태만 관리.
export interface HolderView {
  id: string;
  symbol: string;
  status: string;
  net: string;
  holder: string;
  price: string;
  top100: string;
  newWallets: string;
  chains: string;
  // 상태 한 줄 설명. 모바일에는 마우스 오버가 없어서 펼침 칸에 보여준다
  reason: string;
}

function statusColor(status: string) {
  if (status === "조용한 매집") return "text-red-500";
  if (status === "분산") return "text-blue-500";
  return "text-gray-400";
}

const CELL = "whitespace-nowrap px-1 py-2.5 text-right text-gray-700 dark:text-gray-300 sm:px-3";

export default function HolderTable({ rows }: { rows: HolderView[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="panel rounded-2xl">
      <p className="px-3 pt-2 text-xs text-gray-400 md:hidden">행을 누르면 나머지 값이 펼쳐짐</p>
      <table className="w-full border-collapse text-xs md:text-sm">
        <thead>
          <tr className="border-b border-brand-cyan/20 text-gray-500 dark:text-gray-400">
            <th className="px-2 py-2.5 text-left font-medium sm:px-4">종목</th>
            <th className="whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3">상태</th>
            <th className="px-1 py-2.5 text-right font-medium sm:px-3">순매집 7일</th>
            <th className="hidden px-1 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              보유 7일
            </th>
            <th className="px-1 py-2.5 text-right font-medium sm:px-3">가격 7일</th>
            <th className="hidden px-1 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              상위 100 보유
            </th>
            <th className="hidden px-1 py-2.5 text-right font-medium sm:px-3 md:table-cell">
              새 지갑
            </th>
            <th className="hidden whitespace-nowrap px-2 py-2.5 text-left font-medium sm:px-3 md:table-cell">
              체인
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const open = openId === row.id;
            return [
              <tr
                key={row.id}
                onClick={() => setOpenId(open ? null : row.id)}
                title={row.reason}
                className="cursor-pointer border-b border-brand-cyan/10 hover:bg-brand-cyan/5 md:cursor-default"
              >
                <td className="break-words px-2 py-2.5 font-medium text-gray-100 sm:px-4">
                  {row.symbol}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-2.5 font-medium sm:px-3 ${statusColor(row.status)}`}
                >
                  {row.status}
                </td>
                <td className={CELL}>{row.net}</td>
                <td className={`hidden md:table-cell ${CELL}`}>{row.holder}</td>
                <td className={CELL}>{row.price}</td>
                <td className={`hidden md:table-cell ${CELL}`}>{row.top100}</td>
                <td className={`hidden md:table-cell ${CELL}`}>{row.newWallets}</td>
                <td className="hidden break-words px-2 py-2.5 text-gray-700 dark:text-gray-300 sm:px-3 md:table-cell">
                  {row.chains}
                </td>
              </tr>,
              open && (
                <tr
                  key={`${row.id}-detail`}
                  className="border-b border-brand-cyan/10 bg-brand-cyan/5 md:hidden"
                >
                  <td colSpan={4} className="px-3 py-3 text-xs">
                    <dl className="grid grid-cols-1 gap-y-1.5 min-[400px]:grid-cols-2 min-[400px]:gap-x-6">
                      <Detail label="보유 7일">{row.holder}</Detail>
                      <Detail label="상위 100 보유">{row.top100}</Detail>
                      <Detail label="새 지갑">{row.newWallets}</Detail>
                      <Detail label="체인">{row.chains}</Detail>
                    </dl>
                    <p className="mt-2 text-gray-300">{row.reason}</p>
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
