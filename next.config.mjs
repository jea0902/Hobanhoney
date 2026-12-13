/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        // 방문자가 늘어도 전송량이 늘지 않게 배경 이미지는 브라우저가 1년간 다시 받지 않게 한다. 이미지를 바꾸면 파일 이름도 바꿀 것.
        source: "/bg-city.jpg",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  experimental: {
    // Next 14 기본값(30초)이면 메뉴로 페이지를 옮길 때 이전에 받은 화면을 재사용해서 포지션이 늦게 반영된다.
    staleTimes: { dynamic: 0 },
    // 매매일지 사진 2장(각 2MB 이하)을 서버 액션으로 올린다. 기본값 1MB면 걸리고, Vercel 요청 본문 한도는 4.5MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
