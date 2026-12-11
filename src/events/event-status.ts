export function getEventStatus(
  event: { startDate: Date | null; endDate: Date | null; duration: number },
  now: Date,
) {
  const { startDate, endDate, duration } = event;
  if (!startDate) return 'undated';
  if (startDate > now) return 'upcoming';

  const end = endDate?.getTime() ?? startDate.getTime() + duration * 60_000;
  return end > startDate.getTime() && end < now.getTime() ? 'past' : 'ongoing';
}
