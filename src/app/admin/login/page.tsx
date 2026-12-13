import { login } from "../actions";

export default function AdminLoginPage({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-950 p-6">
      <form
        action={login}
        className="flex w-full max-w-sm flex-col gap-4 rounded-2xl panel p-6"
      >
        <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">관리자 로그인</h1>
        <input
          type="password"
          name="password"
          placeholder="비밀번호"
          autoFocus
          required
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-cyan dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:focus:border-brand-cyan"
        />
        {searchParams.error && (
          <p className="text-xs font-medium text-red-500">비밀번호가 올바르지 않음.</p>
        )}
        <button
          type="submit"
          className="rounded-lg bg-brand-cyan px-4 py-2 text-sm font-semibold text-gray-950 hover:brightness-110"
        >
          로그인
        </button>
      </form>
    </main>
  );
}
