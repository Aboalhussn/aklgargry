// Serverless multiplayer: the room creator's phone hosts the authoritative game (TS engine) and the
// other phones connect to it directly over WebRTC (PeerJS). Only the free PeerJS broker is used to
// introduce the phones to each other. Messages mirror the Socket.IO events of server/app.py.
import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import { Game, GameError } from './engine';
import type { ChatMsg, Fx } from './net';

export interface Transport {
  emit(ev: string, data?: unknown): void;
  on(ev: string, cb: (data: never) => void): void;
  close(): void;
}

type Handler = (data: never) => void;
class Emitter {
  private hs: Record<string, Handler[]> = {};
  on(ev: string, cb: Handler) { (this.hs[ev] ||= []).push(cb); }
  fire(ev: string, data?: unknown) { for (const h of this.hs[ev] || []) h(data as never); }
}

const TIMERS: Record<string, number> = { main: 35, respond: 15, seal: 10 };
const PREFIX = 'akulkarkari-v1-';

function peerOpts(): PeerOptions {
  const o: PeerOptions = {
    debug: 0,
    config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] },
  };
  try {
    const h = localStorage.getItem('kk_peer_host'); // e.g. "127.0.0.1:9000" for a self-hosted broker
    if (h) { const [host, port] = h.split(':'); Object.assign(o, { host, port: Number(port || 443), secure: Number(port) === 443, path: '/' }); }
  } catch { /* ignore */ }
  return o;
}

export function newCode() {
  return Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
}
const rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------------- room logic that runs on the host phone ----------------
type Member = { pid: string; token: string; name: string; connected: boolean; send: ((ev: string, d: unknown) => void) | null };

class Room {
  members: Member[] = []; host: string | null = null; game: Game | null = null; deadline: number | null = null;
  chat: ChatMsg[] = []; private timer: number | null = null;
  constructor(public code: string) {}

  lobby() {
    return { code: this.code, host: this.host, started: !!this.game, players: this.members.map((m) => ({ id: m.pid, name: m.name, connected: m.connected })) };
  }
  push(fx: Fx[] = []) {
    const lobby = this.lobby();
    for (const m of this.members) {
      if (!m.connected || !m.send) continue;
      m.send('lobby', lobby);
      if (this.game) {
        const v = this.game.viewFor(m.pid);
        v.deadline = this.deadline; v.now = Date.now() / 1000;
        m.send('state', { view: v, fx });
      }
    }
  }
  schedule() {
    if (this.timer) clearTimeout(this.timer);
    const g = this.game;
    if (!g || g.phase === 'over') { this.deadline = null; return; }
    const secs = TIMERS[g.phase] ?? 30;
    this.deadline = Date.now() / 1000 + secs;
    this.timer = window.setTimeout(() => {
      try { timeout(g); } catch (e) { if (!(e instanceof GameError)) console.error(e); }
      const fx = g.fx.splice(0); this.schedule(); this.push(fx);
    }, (secs + 0.3) * 1000);
  }

  handle(conn: { id: string; send: (ev: string, d: unknown) => void }, ev: string, data: Record<string, unknown> = {}) {
    const fail = (code: string) => conn.send('fail', { code });
    const me = this.members.find((m) => m.send && (m as Member & { cid?: string }).cid === conn.id);
    if (ev === 'create' || ev === 'join') {
      const name = String(data.name || '').trim().slice(0, 18) || 'Player';
      let m = data.token ? this.members.find((x) => x.token === data.token) : undefined;
      if (!m && this.game) return fail('started');
      if (!m && this.members.length >= 6) return fail('full');
      if (!m) { m = { pid: rid(4), token: rid(12), name, connected: true, send: null }; this.members.push(m); }
      m.send = conn.send; m.connected = true; (m as Member & { cid?: string }).cid = conn.id;
      if (!this.host) this.host = m.pid;
      conn.send('joined', { code: this.code, token: m.token, you: m.pid, chat: this.chat.slice(-30) });
      return this.push();
    }
    if (!me) return fail('no_room');
    if (ev === 'start') {
      if (me.pid !== this.host) return fail('not_host');
      if (this.game && this.game.phase !== 'over') return fail('started');
      const live = this.members.filter((m) => m.connected);
      if (live.length < 2) return fail('need_two');
      this.members = live;
      this.game = new Game(live.map((m) => [m.pid, m.name] as [string, string]));
      const fx = this.game.fx.splice(0); this.schedule(); return this.push(fx);
    }
    if (ev === 'act') {
      const g = this.game; if (!g) return;
      const op = data.op as string, pid = me.pid;
      try {
        if (op === 'play') g.play(pid, data.uid as string, (data.plus as string[]) || [], (data.target as string) ?? null, (data.give as string) ?? null);
        else if (op === 'random') g.playRandom(pid);
        else if (op === 'buy') g.buy(pid);
        else if (op === 'sell') g.sell(pid, data.uid as string);
        else if (op === 'pass') g.passTurn(pid);
        else if (op === 'respond') g.respond(pid, (data.react as string) || null, (data.defend as string[]) || []);
        else if (op === 'seal') g.sealRespond(pid, data.uid as string | undefined);
        else return fail('bad_op');
      } catch (e) { if (e instanceof GameError) return fail(e.message); throw e; }
      const fx = g.fx.splice(0);
      if (op !== 'buy' && op !== 'sell') this.schedule();
      return this.push(fx);
    }
    if (ev === 'chat') {
      const text = String(data.text || '').trim().slice(0, 140); if (!text) return;
      const msg: ChatMsg = { id: rid(3), from: me.pid, name: me.name, text, emote: !!data.emote, t: Date.now() / 1000 };
      this.chat = [...this.chat.slice(-60), msg];
      for (const m of this.members) if (m.connected && m.send) m.send('chat', msg);
      return;
    }
    if (ev === 'leave') return this.drop(conn.id, true);
  }
  drop(cid: string, leaving: boolean) {
    const m = this.members.find((x) => (x as Member & { cid?: string }).cid === cid);
    if (!m) return;
    m.connected = false; m.send = null;
    if (!this.game && leaving) this.members = this.members.filter((x) => x !== m);
    this.push();
  }
  stop() { if (this.timer) clearTimeout(this.timer); }
}

function timeout(g: Game) {
  if (g.phase === 'main') g.endTurn(g.P(g.current));
  else if (g.phase === 'respond') g.respond(g.hits[0].to, null, []);
  else if (g.phase === 'seal' && g.seal) for (const id of [...g.seal.waiting]) if (g.phase === 'seal') g.sealRespond(id);
}

// ---------------- transports ----------------
/** The room creator: hosts the Room and talks to it in-process. */
export class HostTransport extends Emitter implements Transport {
  private peer: Peer; private room: Room; private conns = new Map<string, DataConnection>();
  constructor(code: string, onIdTaken: () => void) {
    super();
    this.room = new Room(code);
    this.peer = new Peer(PREFIX + code, peerOpts());
    this.peer.on('open', () => this.fire('connect'));
    this.peer.on('error', (e: { type?: string }) => {
      if (e.type === 'unavailable-id') onIdTaken();
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') this.fire('connect_error');
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* */ } });
    this.peer.on('connection', (c) => {
      c.on('open', () => this.conns.set(c.connectionId, c));
      c.on('data', (raw) => {
        const m = raw as { ev: string; data: Record<string, unknown> };
        this.room.handle({ id: c.connectionId, send: (ev, d) => { if (c.open) c.send({ ev, data: d }); } }, m.ev, m.data);
      });
      const gone = () => { this.conns.delete(c.connectionId); this.room.drop(c.connectionId, false); };
      c.on('close', gone); c.on('error', gone);
    });
  }
  emit(ev: string, data?: unknown) {
    this.room.handle({ id: 'host', send: (e, d) => setTimeout(() => this.fire(e, d), 0) }, ev, (data || {}) as Record<string, unknown>);
  }
  close() { this.room.stop(); for (const c of this.conns.values()) c.close(); this.peer.destroy(); }
}

/** Everyone else: connects to the host's phone. */
export class GuestTransport extends Emitter implements Transport {
  private peer: Peer; private conn: DataConnection | null = null; private closed = false;
  constructor(private code: string) {
    super();
    this.peer = new Peer(peerOpts());
    this.peer.on('open', () => this.dial());
    this.peer.on('error', (e: { type?: string }) => {
      if (e.type === 'peer-unavailable') this.fire('fail', { code: 'no_room' });
      else this.fire('connect_error');
    });
  }
  private dial() {
    const c = this.peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = c;
    c.on('open', () => this.fire('connect'));
    c.on('data', (raw) => { const m = raw as { ev: string; data: unknown }; this.fire(m.ev, m.data); });
    c.on('close', () => { this.fire('disconnect'); if (!this.closed) setTimeout(() => !this.closed && this.dial(), 1500); });
  }
  emit(ev: string, data?: unknown) { if (this.conn?.open) this.conn.send({ ev, data: data ?? {} }); }
  close() { this.closed = true; try { this.conn?.close(); } catch { /* */ } this.peer.destroy(); }
}
