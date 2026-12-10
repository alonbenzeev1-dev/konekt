/** "פתוח לפעילות": one quick pill, on for 2 hours (set_open_activity). The keys are what the server stores. */
export const ACTIVITIES = [
  { key: 'coffee', label: 'קפה בהפסקה' },
  { key: 'study', label: 'לומד בספרייה' },
  { key: 'run', label: 'ריצה בערב' },
  { key: 'lunch', label: 'אוכלים ביחד' },
  { key: 'partner', label: 'שותף ללמידה' },
] as const;

export type ActivityKey = (typeof ACTIVITIES)[number]['key'];

export const ACTIVITY_TTL_MS = 2 * 3600_000;

export const activityLabel = (key: string | null | undefined): string | null => ACTIVITIES.find((a) => a.key === key)?.label ?? null;

/** My own pill while it is still valid (the server also stops returning it after 2 hours). */
export function activeActivity(p: { open_activity?: string | null; open_activity_until?: string | null }, now = Date.now()): ActivityKey | null {
  if (!p.open_activity || !p.open_activity_until || Date.parse(p.open_activity_until) <= now) return null;
  return ACTIVITIES.some((a) => a.key === p.open_activity) ? (p.open_activity as ActivityKey) : null;
}
