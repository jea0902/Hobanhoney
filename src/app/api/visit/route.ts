import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSupabase } from "@/lib/supabase";
import { logEvent } from "@/lib/logger";
import { hashVisitor, isBot } from "@/lib/pageViews";

export const dynamic = "force-dynamic";

const MAX_PATH_LENGTH = 200;

// 브라우저가 페이지를 열 때마다 보내는 방문 신호(PageViewTracker). 응답 내용은 필요 없어서 204.
export async function POST(request: Request) {
  const salt = process.env.VISITOR_HASH_SALT;
  if (!salt) return new NextResponse(null, { status: 204 });

  // 운영자가 로그인한 채로 보는 공개 페이지는 세지 않는다
  const adminSession = cookies().get("admin_session")?.value;
  if (adminSession && adminSession === process.env.ADMIN_PASSWORD) {
    return new NextResponse(null, { status: 204 });
  }

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return new NextResponse(null, { status: 204 });

  let path: unknown;
  try {
    path = (await request.json()).path;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.length > MAX_PATH_LENGTH ||
    path.startsWith("/admin") ||
    path.startsWith("/api")
  ) {
    return new NextResponse(null, { status: 400 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const { error } = await getSupabase()
    .from("page_views")
    .insert({ path: decodeURIComponent(path), visitor: hashVisitor(ip, userAgent, salt) });
  if (error) await logEvent("error", "page_views", "방문 기록 저장 실패", error.message);

  return new NextResponse(null, { status: 204 });
}
