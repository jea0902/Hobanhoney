// 홈 맨 위의 얇은 도시 배경 띠. 첫 화면에서 지표·포지션이 밀리지 않게 높이를 낮게 고정한다.
// 이미지는 전체 배경(globals.css)과 같은 파일이라 한 번만 받고(next.config.mjs에서 브라우저 캐시를 길게 줌), 글자가 묻히지 않게 왼쪽을 어둡게 덮는다.
export default function Hero() {
  return (
    <section className="px-6 pt-6">
      <div className="relative flex h-28 items-center overflow-hidden rounded-2xl border border-brand-cyan/20 sm:h-40">
        {/* eslint-disable-next-line @next/next/no-img-element -- 크기가 고정된 장식용 정적 배경이라 next/image 최적화(Vercel 한도 소모)를 쓰지 않음 */}
        <img
          src="/bg-city.jpg"
          alt=""
          width={1600}
          height={900}
          className="absolute inset-0 h-full w-full object-cover object-[50%_30%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-gray-950 via-gray-950/60 to-gray-950/20" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-gray-950/80 to-transparent" />
        <div className="relative px-5 sm:px-8">
          <p className="text-2xl font-extrabold text-brand-gold sm:text-4xl">호반꿀</p>
          <p className="mt-1 text-[10px] font-medium tracking-[0.1em] text-brand-cyan sm:text-xs sm:tracking-[0.2em]">
            REAL TRADERS · REAL POSITIONS · REAL INDICATORS
          </p>
        </div>
      </div>
    </section>
  );
}
