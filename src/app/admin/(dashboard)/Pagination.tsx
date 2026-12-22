import Link from "next/link";

// ?page=N 값을 1 이상의 정수로. 숫자가 아니거나 없으면 1.
export function pageFromParam(value: string | undefined) {
  return Math.max(1, Math.floor(Number(value)) || 1);
}

export default function Pagination({
  basePath,
  page,
  totalPages,
}: {
  basePath: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-4 pt-2">
      <PageLink basePath={basePath} page={page - 1} disabled={page <= 1} label="이전" />
      <span className="text-sm text-gray-500 dark:text-gray-400">
        {page} / {totalPages}
      </span>
      <PageLink basePath={basePath} page={page + 1} disabled={page >= totalPages} label="다음" />
    </div>
  );
}

function PageLink({
  basePath,
  page,
  disabled,
  label,
}: {
  basePath: string;
  page: number;
  disabled: boolean;
  label: string;
}) {
  if (disabled) {
    return (
      <span className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm text-gray-300 dark:border-gray-800 dark:text-gray-700">
        {label}
      </span>
    );
  }
  return (
    <Link
      href={`${basePath}?page=${page}`}
      className="rounded-lg border border-gray-200 px-4 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
    >
      {label}
    </Link>
  );
}
