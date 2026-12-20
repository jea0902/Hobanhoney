"use client";

// 보이는 페이지 번호: 현재 페이지 앞뒤 2개 + 처음·끝
function pageNumbers(current: number, last: number) {
  const numbers = new Set([1, last]);
  for (let n = current - 2; n <= current + 2; n++) if (n >= 1 && n <= last) numbers.add(n);
  return [...numbers].sort((a, b) => a - b);
}

export default function Pagination({
  current,
  last,
  onChange,
}: {
  current: number;
  last: number;
  onChange: (page: number) => void;
}) {
  if (last <= 1) return null;
  return (
    <nav
      className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm"
      aria-label="페이지"
    >
      {pageNumbers(current, last).map((n, i, all) => (
        <span key={n} className="flex items-center gap-1">
          {i > 0 && n - all[i - 1] > 1 && <span className="text-gray-500">…</span>}
          <button
            type="button"
            onClick={() => onChange(n)}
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
  );
}
