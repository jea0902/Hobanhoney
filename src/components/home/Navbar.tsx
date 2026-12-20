import Link from "next/link";

// short는 모바일 하단 탭바용 이름 (탭이 7개라 긴 이름은 안 들어감)
const TABS = [
  { key: "home", label: "홈", short: "홈", href: "/" },
  { key: "rankers", label: "랭커", short: "랭커", href: "/rankers" },
  { key: "ai", label: "AI", short: "AI", href: "/ai" },
  { key: "events", label: "이벤트", short: "이벤트", href: "/events" },
  { key: "community", label: "커뮤니티", short: "커뮤니티", href: "/community" },
  { key: "mm", label: "MM 펌핑 추적", short: "MM", href: "/mm" },
  // 분석 페이지가 늘어나면 목록 페이지(/analysis)를 만들어 이 탭의 주소를 옮긴다
  { key: "analysis", label: "분석 리포트", short: "분석", href: "/analysis/fear-greed" },
] as const;

// 메뉴 아이콘은 라이브러리 없이 직접 그린 라인 아이콘 (24x24, 선 굵기 통일).
const ICON_PATHS: Record<(typeof TABS)[number]["key"], string> = {
  home: "M3 11l9-8 9 8v10H3z M9 21v-6h6v6",
  rankers: "M5 21V11 M12 21V4 M19 21v-7",
  ai: "M7 7h10v10H7z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3",
  events: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  community: "M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z",
  mm: "M3 12h4l3-8 4 16 3-8h4",
  analysis: "M3 3v18h18 M7 15l4-5 3 3 5-6",
};

function NavIcon({ name, className }: { name: keyof typeof ICON_PATHS; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- public/logo.png는 next/image 최적화가 필요 없는 작은 정적 로고 */}
      <img
        src="/logo.png"
        alt="호반꿀"
        className="h-8 w-8 object-contain drop-shadow-[0_0_8px_rgba(217,182,111,0.5)] sm:h-9 sm:w-9"
      />
      <span className="glow-gold text-base font-extrabold text-brand-gold sm:text-xl">호반꿀</span>
    </Link>
  );
}

// PC(lg 이상)는 왼쪽 고정 사이드바, 그보다 좁으면 위에는 로고만, 아래에는 고정 탭바.
// 사이드바가 폭 w-56을, 탭바가 높이 h-14를 차지하므로 Navbar를 쓰는 페이지는 맨 바깥 div에
// `pb-14 lg:pl-56 lg:pb-0`을 줘야 한다.
// active를 안 넘기면(운영자·트레이더 페이지 등) 어떤 메뉴도 선택 표시하지 않는다.
export default function Navbar({ active }: { active?: (typeof TABS)[number]["key"] }) {
  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 w-full items-center border-b border-brand-cyan/15 bg-gray-950/90 px-4 sm:px-6 lg:hidden">
        <Logo />
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex h-14 border-t border-brand-cyan/15 bg-gray-950/90 lg:hidden">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[10px] ${
              active === tab.key ? "font-bold text-brand-cyan" : "font-medium text-gray-400"
            }`}
          >
            <NavIcon name={tab.key} className="h-5 w-5" />
            {tab.short}
          </Link>
        ))}
      </nav>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-56 flex-col border-r border-brand-cyan/20 bg-gray-950/85 shadow-[inset_-1px_0_0_rgba(54,217,208,0.12)] lg:flex">
        <div className="flex h-14 items-center px-5">
          <Logo />
        </div>
        <nav className="flex flex-col gap-1 px-3 py-4">
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-base ${
                active === tab.key
                  ? "bg-brand-cyan/10 font-bold text-brand-cyan shadow-[inset_0_0_0_1px_rgba(54,217,208,0.4),0_0_16px_rgba(54,217,208,0.15)]"
                  : "font-medium text-gray-400 hover:bg-brand-cyan/5 hover:text-gray-100"
              }`}
            >
              <NavIcon name={tab.key} className="h-5 w-5 shrink-0" />
              {tab.label}
            </Link>
          ))}
        </nav>
      </aside>
    </>
  );
}
