import { io, Socket } from 'socket.io-client';
import { Capacitor } from '@capacitor/core';

export type PlayerV = {
  id: string; name: string; seat: number; hp: number; mp: number; gold: number; alive: boolean; connected: boolean; hand: number;
  status: Record<string, number>; guardian: { id: string; hp: number; t: number } | null; dome: number;
};
export type HandCard = { uid: string; id: string };
export type View = {
  round: number; collapseAt: number; collapse: boolean; phase: 'main' | 'respond' | 'seal' | 'over'; current: string;
  order: string[]; players: PlayerV[]; waiting: string[]; winners: string[]; deadline: number | null; now: number;
  me?: { hand: HandCard[]; fog: boolean; bought: boolean; sold: boolean };
  pending?: { src: string; card: string; dmg: number; el: string; kind: string; area: boolean; guard: boolean; flags: Record<string, unknown> };
  options?: { react: string[]; defend: string[] };
  blockValues?: Record<string, number>;
  optionCards?: Record<string, string>;
  dome?: number;
  seal?: { src: string; card: string; uids: string[] };
};
export type Fx = { t: string; [k: string]: unknown };
export type Lobby = { code: string; host: string; started: boolean; players: { id: string; name: string; connected: boolean }[] };
export type ChatMsg = { id: string; from: string; name: string; text: string; emote: boolean; t: number };

const DEFAULT_SERVER = (import.meta.env.VITE_SERVER_URL as string | undefined) || '';

export function serverUrl(): string {
  try {
    const s = localStorage.getItem('kk_server');
    if (s) return s;
  } catch { /* ignore */ }
  if (DEFAULT_SERVER) return DEFAULT_SERVER;
  return Capacitor.isNativePlatform() ? '' : window.location.origin;
}

/** Optional dedicated server (Flask-SocketIO). Used only when a server address is set in ⚙. */
export class SocketTransport {
  private s: Socket;
  constructor() { this.s = io(serverUrl() || undefined, { transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 800 }); }
  emit(ev: string, data?: unknown) { this.s.emit(ev, data ?? {}); }
  on(ev: string, cb: (d: never) => void) { this.s.on(ev, cb as (d: unknown) => void); }
  close() { this.s.removeAllListeners(); this.s.disconnect(); }
}

export type Session = { code: string; token: string; you: string; name: string };
export function saveSession(s: Session | null) {
  try { if (s) localStorage.setItem('kk_session', JSON.stringify(s)); else localStorage.removeItem('kk_session'); } catch { /* ignore */ }
}
export function loadSession(): Session | null {
  try { return JSON.parse(localStorage.getItem('kk_session') || 'null'); } catch { return null; }
}
