import { useCallback, useEffect, useRef, useState } from 'react';
import { applyLang, dict, savedLang, type Lang } from './i18n';
import { loadSession, saveSession, SocketTransport, type ChatMsg, type Fx, type Lobby as LobbyT, type Session, type View } from './net';
import { unlockAudio } from './sound';
import { LocalMatch, ME } from './local';
import { GuestTransport, HostTransport, newCode, type Transport } from './p2p';
import Home from './screens/Home';
import Lobby from './screens/Lobby';
import Game from './screens/Game';

export default function App() {
  const [lang, setLangS] = useState<Lang>(savedLang());
  const t = dict(lang);
  const [session, setSession] = useState<Session | null>(loadSession());
  const [lobby, setLobby] = useState<LobbyT | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [fxBatch, setFxBatch] = useState<{ id: number; fx: Fx[] } | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inLobby, setInLobby] = useState(false);
  const [online, setOnline] = useState(true);
  const fxId = useRef(0);
  const sess = useRef(session);
  sess.current = session;
  const nameRef = useRef('');
  const local = useRef<LocalMatch | null>(null);
  const [localOn, setLocalOn] = useState(false);
  const startCpu = (name: string, bots: number) => {
    unlockAudio();
    local.current?.stop();
    const m = new LocalMatch(name, bots, lang, (v, fx) => { setView(v); if (fx.length) setFxBatch({ id: ++fxId.current, fx }); },
      (code) => toast(dict(langRef.current).errors[code] || code));
    local.current = m; setChat([]); setLocalOn(true); m.start();
  };
  const quitCpu = () => { local.current?.stop(); local.current = null; setLocalOn(false); setView(null); };

  const setLang = (l: Lang) => { setLangS(l); applyLang(l); };
  useEffect(() => { applyLang(lang); }, []);

  const toast = useCallback((s: string) => {
    setMsg(s);
    window.clearTimeout((toast as unknown as { h?: number }).h);
    (toast as unknown as { h?: number }).h = window.setTimeout(() => setMsg(null), 2200);
  }, []);

  const lobbyRef = useRef(lobby); lobbyRef.current = lobby;
  const busyRef = useRef(busy); busyRef.current = busy;
  const langRef = useRef(lang); langRef.current = lang;
  const tr = useRef<Transport | null>(null);
  const pending = useRef<{ ev: string; data: Record<string, unknown> } | null>(null);
  const isHost = useRef(false);
  const serverMode = () => { try { return !!localStorage.getItem('kk_server'); } catch { return false; } };

  const connect = (make: () => Transport, first: { ev: string; data: Record<string, unknown> }) => {
    tr.current?.close();
    const x = make(); tr.current = x; pending.current = first;
    x.on('connect', () => { setOnline(true); if (pending.current && tr.current === x) x.emit(pending.current.ev, pending.current.data); });
    x.on('disconnect', () => setOnline(false));
    x.on('connect_error', () => { setOnline(false); if (busyRef.current) toast(dict(langRef.current).errors.server_down); setBusy(false); });
    x.on('joined', (d: { code: string; token: string; you: string; chat: ChatMsg[] }) => {
      const ns = { code: d.code, token: d.token, you: d.you, name: nameRef.current || sess.current?.name || '' };
      pending.current = { ev: 'join', data: { code: d.code, name: ns.name, token: d.token } };
      saveSession(isHost.current ? null : ns); setSession(ns); setChat(d.chat || []); setBusy(false);
    });
    x.on('lobby', (l: LobbyT) => { setLobby(l); if (!l.started) setView(null); });
    x.on('state', (d: { view: View; fx: Fx[] }) => {
      setView(d.view);
      if (d.view.phase !== 'over') setInLobby(false);
      if (d.fx?.length) setFxBatch({ id: ++fxId.current, fx: d.fx });
    });
    x.on('chat', (m: ChatMsg) => setChat((c) => [...c.slice(-80), m]));
    x.on('fail', (e: { code: string }) => {
      setBusy(false);
      if (['no_room', 'started', 'full'].includes(e.code) && !lobbyRef.current) { saveSession(null); setSession(null); tr.current?.close(); tr.current = null; }
      toast(dict(langRef.current).errors[e.code] || e.code);
    });
  };

  // a guest who reloads the page rejoins the same room with their token
  useEffect(() => {
    if (!session) return;
    nameRef.current = session.name;
    const first = { ev: 'join', data: { code: session.code, name: session.name, token: session.token } };
    connect(() => (serverMode() ? new SocketTransport() : new GuestTransport(session.code)), first);
  }, []);

  const create = (name: string) => {
    unlockAudio(); nameRef.current = name; setBusy(true); isHost.current = true;
    if (serverMode()) return connect(() => new SocketTransport(), { ev: 'create', data: { name } });
    const go = () => { const code = newCode(); connect(() => new HostTransport(code, go), { ev: 'create', data: { name } }); };
    go();
  };
  const join = (code: string, name: string) => {
    unlockAudio(); nameRef.current = name; setBusy(true); isHost.current = false;
    connect(() => (serverMode() ? new SocketTransport() : new GuestTransport(code)), { ev: 'join', data: { code, name } });
  };
  const leave = () => { tr.current?.emit('leave'); setTimeout(() => { tr.current?.close(); tr.current = null; }, 200); saveSession(null); setSession(null); setLobby(null); setView(null); setChat([]); };
  const act = (op: string, data: Record<string, unknown> = {}) => { unlockAudio(); if (local.current) local.current.act(op, data); else tr.current?.emit('act', { op, ...data }); };
  const sendChat = (text: string, emote = false) => { if (local.current) setChat((c) => [...c, { id: String(Date.now()), from: ME, name: nameRef.current || 'You', text, emote, t: Date.now() / 1000 }]); else tr.current?.emit('chat', { text, emote }); };
  const setServer = (url: string) => { try { if (url) localStorage.setItem('kk_server', url); else localStorage.removeItem('kk_server'); } catch { /* */ } };

  let screen;
  if (localOn && view) {
    screen = <Game t={t} lang={lang} view={view} me={ME} host={ME} fxBatch={fxBatch} chat={chat} act={act} onChat={sendChat}
      onRematch={() => local.current && startCpu(view.players[0].name, view.players.length - 1)} onLobby={quitCpu} backLabel={lang === 'ar' ? 'رجوع للرئيسية' : 'Back to home'} toast={toast} />;
  } else if (!session || !lobby) {
    screen = <Home t={t} lang={lang} setLang={setLang} busy={busy} onCpu={(n, b) => { nameRef.current = n; startCpu(n, b); }} onCreate={create} onJoin={join} onServer={setServer} />;
  } else if (view && lobby.started && !inLobby) {
    screen = <Game t={t} lang={lang} view={view} me={session.you} host={lobby.host} fxBatch={fxBatch} chat={chat} act={act} onChat={sendChat}
      onRematch={() => tr.current?.emit('start')} onLobby={() => setInLobby(true)} toast={toast} />;
  } else {
    screen = <Lobby t={t} lobby={lobby} me={session.you} chat={chat} onStart={() => { unlockAudio(); tr.current?.emit('start'); }} onLeave={leave} onChat={sendChat} toast={toast} />;
  }

  return (
    <>
      {screen}
      {!online && session && !localOn && <div className="toast" style={{ top: 12 }}>{t.errors.disconnected}</div>}
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}
