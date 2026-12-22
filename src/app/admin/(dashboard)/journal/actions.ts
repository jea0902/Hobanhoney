"use server";

import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { logEvent } from "@/lib/logger";
import { JOURNAL_EMOTIONS } from "@/lib/journalEmotions";
import type { EmotionScore } from "@/lib/journalEmotions";

const BUCKET = "founder_journal";
// 사진 2장이 한 요청에 실리고 Vercel 요청 본문 한도가 4.5MB라서 한 장당 2MB로 막는다.
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function getText(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim() || null;
}

// 체크된 감정만 저장한다. 강도는 0~100으로 맞춘다.
function getEmotions(formData: FormData, prefix: "entry" | "exit"): EmotionScore[] | null {
  const scores: EmotionScore[] = [];
  JOURNAL_EMOTIONS.forEach((name, index) => {
    if (formData.get(`${prefix}_emo_${index}`) !== "on") return;
    const percent = Math.round(Number(formData.get(`${prefix}_emo_pct_${index}`)));
    scores.push({
      name,
      percent: Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0,
    });
  });
  return scores.length > 0 ? scores : null;
}

// 새 파일이 있으면 교체, "삭제"가 체크돼 있으면 비움, 둘 다 아니면 undefined(그대로 둠).
async function getImagePath(
  formData: FormData,
  prefix: "entry" | "exit",
  id: string,
  current: string | null,
): Promise<string | null | undefined> {
  const storage = getSupabase().storage.from(BUCKET);
  const file = formData.get(`${prefix}_image`);

  if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith("image/")) throw new Error("이미지 파일만 올릴 수 있음");
    if (file.size > MAX_IMAGE_BYTES) throw new Error("사진은 한 장당 2MB 이하만 올릴 수 있음");
    const extension =
      file.name
        .split(".")
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${id}/${prefix}-${Date.now()}.${extension}`;
    const { error } = await storage.upload(path, file, { contentType: file.type });
    if (error) {
      logEvent("error", "admin", "매매일지 사진 업로드 실패", `id=${id} ${error.message}`);
      throw new Error(error.message);
    }
    if (current) await storage.remove([current]);
    return path;
  }

  if (formData.get(`${prefix}_image_remove`) === "on" && current) {
    await storage.remove([current]);
    return null;
  }
  return undefined;
}

export async function saveJournalReasons(id: string, formData: FormData) {
  const supabase = getSupabase();
  const { data: current } = await supabase
    .from("trade_journal")
    .select("entry_image, exit_image")
    .eq("id", id)
    .single();

  const entryImage = await getImagePath(formData, "entry", id, current?.entry_image ?? null);
  const exitImage = await getImagePath(formData, "exit", id, current?.exit_image ?? null);

  const { error } = await supabase
    .from("trade_journal")
    .update({
      entry_reason: getText(formData, "entry_reason"),
      exit_reason: getText(formData, "exit_reason"),
      entry_emotions: getEmotions(formData, "entry"),
      exit_emotions: getEmotions(formData, "exit"),
      ...(entryImage !== undefined && { entry_image: entryImage }),
      ...(exitImage !== undefined && { exit_image: exitImage }),
    })
    .eq("id", id);
  if (error) {
    logEvent("error", "admin", "매매일지 저장 실패", `id=${id} ${error.message}`);
    throw new Error(error.message);
  }
  // 저장 뒤에도 보던 페이지에 머물게 한다.
  redirect(`/admin/journal?page=${Number(formData.get("page")) || 1}`);
}
