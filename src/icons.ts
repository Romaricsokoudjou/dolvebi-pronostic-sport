import { raw, Raw } from './html';

const svg = (body: string, cls = 'ic') =>
  raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`);

export const icon: Record<string, (cls?: string) => Raw> = {
  telegram: (cls = 'ic') => raw(`<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.94 4.66a1.2 1.2 0 0 0-1.62-1.33L2.9 10.05c-1.17.46-1.15 2.13.03 2.55l4.3 1.53 1.66 5.3c.22.7 1.1.92 1.62.4l2.42-2.37 4.53 3.33c.7.52 1.71.13 1.88-.73l2.6-15.4ZM9.5 14.04l8.25-7.32-6.33 8.45-.33 2.9-1.59-4.03Z"/></svg>`),
  lock: (c) => svg('<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.6" r="1.3" fill="currentColor"/>', c),
  unlock: (c) => svg('<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/>', c),
  check: (c) => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', c),
  x: (c) => svg('<path d="M6 6l12 12M18 6L6 18"/>', c),
  clock: (c) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>', c),
  ban: (c) => svg('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>', c),
  crown: (c) => svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/>', c),
  gift: (c) => svg('<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8Zm0 0c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8Z"/>', c),
  chart: (c) => svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', c),
  history: (c) => svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', c),
  calendar: (c) => svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', c),
  trophy: (c) => svg('<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 20h8M9.5 17h5"/>', c),
  shield: (c) => svg('<path d="M12 3l8 3v6c0 4.8-3.4 8.3-8 9-4.6-.7-8-4.2-8-9V6l8-3Z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', c),
  target: (c) => svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>', c),
  ball: (c) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.2l4.2 3-1.6 4.9H9.4L7.8 10.2 12 7.2Z"/><path d="M12 3v4.2M16.2 10.2l4.3-1.4M14.6 15.1l2.6 3.6M9.4 15.1l-2.6 3.6M7.8 10.2L3.5 8.8"/>', c),
  user: (c) => svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', c),
  logout: (c) => svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>', c),
  plus: (c) => svg('<path d="M12 5v14M5 12h14"/>', c),
  edit: (c) => svg('<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>', c),
  trash: (c) => svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', c),
  arrow: (c) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', c),
  card: (c) => svg('<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6.5 15h4"/>', c),
  phone: (c) => svg('<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M11 18.5h2"/>', c),
  zap: (c) => svg('<path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12L13 2Z"/>', c),
  menu: (c) => svg('<path d="M4 7h16M4 12h16M4 17h16"/>', c),
  eye: (c) => svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', c),
  eyeOff: (c) => svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>', c),
  list: (c) => svg('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', c),
};

export function statusIcon(s: string, cls = 'ic') {
  if (s === 'won') return icon.check(cls);
  if (s === 'lost') return icon.x(cls);
  if (s === 'void') return icon.ban(cls);
  return icon.clock(cls);
}

export const STATUS_LABEL: Record<string, string> = {
  won: 'Gagné', lost: 'Perdu', pending: 'En cours', void: 'Annulé',
};
