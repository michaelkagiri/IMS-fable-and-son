// RouterOS duration format, e.g. 90 -> "1h30m", 1500 -> "1d1h"
export function toRouterTime(totalMinutes) {
  let m = Math.max(1, Math.floor(totalMinutes));
  const d = Math.floor(m / 1440);
  m -= d * 1440;
  const h = Math.floor(m / 60);
  m -= h * 60;
  return `${d ? `${d}d` : ''}${h ? `${h}h` : ''}${m ? `${m}m` : ''}`;
}

// Start of "today" in Africa/Nairobi (UTC+3, no DST), returned as a UTC Date
export function startOfTodayEAT(now = new Date()) {
  const EAT = 3 * 3600_000;
  const local = new Date(now.getTime() + EAT);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - EAT);
}
