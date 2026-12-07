// Fuseau de référence : Africa/Douala (UTC+1, sans heure d'été).

export function todayIn(tz: string, d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function offsetMinutes(tz: string, d: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - d.getTime()) / 60000);
}

/** Convertit une date + heure locales (fuseau tz) en ISO UTC. */
export function localToIso(date: string, time: string, tz: string): string {
  const guess = new Date(`${date}T${time || '00:00'}:00Z`);
  const off = offsetMinutes(tz, guess);
  return new Date(guess.getTime() - off * 60000).toISOString();
}

/** Renvoie { date: 'YYYY-MM-DD', time: 'HH:MM' } dans le fuseau tz. */
export function isoToLocal(iso: string | Date, tz: string): { date: string; time: string } {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const time = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return { date: todayIn(tz, d), time };
}

export function formatLongDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const s = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatShortDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export function formatKickoff(iso: string, tz: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}
