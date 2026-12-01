import type { UpcomingEvent } from '@/db/ledger';
import type { AppLanguage } from '@/settings/storage';

export const UPCOMING_ALERT_WINDOW_DAYS = 3;

export interface DueSoonEvent {
  event: UpcomingEvent;
  daysUntil: number;
}

export function daysUntilDate(targetDateKey: string, todayKey: string): number {
  const targetMs = new Date(`${targetDateKey}T12:00:00`).getTime();
  const todayMs = new Date(`${todayKey}T12:00:00`).getTime();
  if (!Number.isFinite(targetMs) || !Number.isFinite(todayMs)) return Number.POSITIVE_INFINITY;
  return Math.round((targetMs - todayMs) / 86_400_000);
}

export function getDueSoonEvents(
  events: UpcomingEvent[],
  todayKey: string,
  windowDays = UPCOMING_ALERT_WINDOW_DAYS
): DueSoonEvent[] {
  return events
    .map((event) => ({ event, daysUntil: daysUntilDate(event.event_date, todayKey) }))
    .filter((item) => item.daysUntil >= 0 && item.daysUntil <= windowDays)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.event.created_at - b.event.created_at);
}

export function formatDueWhenLabel(daysUntil: number, language: AppLanguage): string {
  if (daysUntil <= 0) return language === 'tl' ? 'Ngayon' : 'Today';
  if (daysUntil === 1) return language === 'tl' ? 'Bukas' : 'Tomorrow';
  return language === 'tl' ? `Sa ${daysUntil} araw` : `In ${daysUntil} days`;
}
