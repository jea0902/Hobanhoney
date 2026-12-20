import type { MetadataRoute } from "next";
import { getSupabase } from "@/lib/supabase";
import { AI_TRADERS } from "@/lib/aiInvestors";
import { HIDDEN_TRADERS } from "@/lib/traderGroups";
import { WALLET_TRADERS } from "@/lib/walletTraderList";
import { FOUNDER_TRADER_NAME } from "@/lib/founderTrader";

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

// 트레이더 페이지 목록이 DB에서 나오므로 빌드 때 한 번이 아니라 1시간마다 다시 만든다(새 트레이더가 포함되게).
export const dynamic = "force-static";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { data } = await getSupabase().from("positions").select("trader_name");
  const traderNames = [...new Set((data ?? []).map((row) => row.trader_name as string))].filter(
    (name) => !HIDDEN_TRADERS.includes(name),
  );

  return [
    { url: siteUrl, changeFrequency: "always", priority: 1 },
    { url: `${siteUrl}/rankers`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${siteUrl}/ai`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/events`, changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/community`, changeFrequency: "daily", priority: 0.6 },
    { url: `${siteUrl}/mm`, changeFrequency: "hourly", priority: 0.7 },
    { url: `${siteUrl}/analysis/fear-greed`, changeFrequency: "daily", priority: 0.7 },
    ...[...traderNames, ...WALLET_TRADERS.map((trader) => trader.name), FOUNDER_TRADER_NAME].map(
      (name) => ({
        url: `${siteUrl}/traders/${encodeURIComponent(name)}`,
        changeFrequency: "daily" as const,
        priority: 0.7,
      }),
    ),
    ...AI_TRADERS.map((ai) => ({
      url: `${siteUrl}/ai/${ai.id}`,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    { url: `${siteUrl}/guides`, changeFrequency: "weekly", priority: 0.6 },
    {
      url: `${siteUrl}/guides/wonyotti-trading-record`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    { url: `${siteUrl}/guides/human-indicator`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/guides/liquidation-price`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/guides/fear-greed-index`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/contact`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
