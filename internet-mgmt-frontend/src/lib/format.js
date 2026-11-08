const TZ = 'Africa/Nairobi';

export const formatKes = (n) => `KES ${Number(n || 0).toLocaleString('en-KE')}`;

export function formatDuration(min) {
  if (min >= 1440 && min % 1440 === 0) {
    const d = min / 1440;
    return `${d} ${d === 1 ? 'day' : 'days'}`;
  }
  if (min >= 60) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    const hours = `${h} ${h === 1 ? 'hour' : 'hours'}`;
    return m ? `${hours} ${m} min` : hours;
  }
  return `${min} min`;
}

export function formatData(mb) {
  if (!mb) return 'Unlimited data';
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} GB data`;
  return `${mb} MB data`;
}

export function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

export const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }) : '';

export function timeLeft(iso) {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'Ended';
  const totalMin = Math.floor(ms / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d) return `${d}d ${h}h left`;
  if (h) return `${h}h ${m}m left`;
  return `${m}m left`;
}

export function formatPhone(p) {
  const s = String(p || '');
  return s.startsWith('254') ? `0${s.slice(3, 6)} ${s.slice(6, 9)} ${s.slice(9)}` : s;
}
