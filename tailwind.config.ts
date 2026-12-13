import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // 다크 모드 전용 사이트라 어두운 회색 단계(700~950)와 글자색(100, 400)만 네이비 팔레트로 바꾼다.
      // 컴포넌트마다 색을 따로 고치지 않아도 홈·공개 페이지·관리자가 같은 색으로 바뀐다.
      colors: {
        gray: {
          100: "#F1F5FC",
          400: "#94A3B8",
          700: "#24405F",
          800: "#1B2E49",
          900: "#101A2B",
          950: "#080D18",
        },
        brand: {
          cyan: "#36D9D0",
          gold: "#D9B66F",
          panel: "#14233A",
        },
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        marquee: "marquee 55s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
