// 극단적 탐욕 ↔ 극단적 공포 스펙트럼 순서. 베스트는 확신·냉정.
export const JOURNAL_EMOTIONS = [
  "극단적 탐욕",
  "탐욕",
  "FOMO",
  "과신",
  "확신",
  "냉정",
  "오기/복수심",
  "미련",
  "지루함",
  "불안",
  "초조",
  "공포",
  "극단적 공포",
] as const;

export interface EmotionScore {
  name: string;
  percent: number;
}
