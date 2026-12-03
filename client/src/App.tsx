import { useCallback, useEffect, useRef, useState } from 'react';
import { applyLang, dict, savedLang, type Lang } from './i18n';
import { loadSession, resetSocket, saveSession, socket, type ChatMsg, type Fx, type Lobby as LobbyT, type Session, type View } from './net';
import { unlockAudio } from './sound';
import { LocalMatch, ME } from './local';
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

  const wire = useCallback(() => {
    const s = socket();
    s.off();
    s.on('connect', () => {
      setOnline(true);
      const cur = sess.current;
      if (cur) s.emit('join', { code: cur.code, name: cur.name, token: cur.token });
    });
    s.on('disconnect', () => setOnline(false));
    s.on('connect_error', () => { setOnline(false); if (busyRef.current) toast(dict(langRef.current).errors.server_down); setBusy(false); });
    s.on('joined', (d: { code: string; token: string; you: string; chat: ChatMsg[] }) => {
      const ns = { code: d.code, token: d.token, you: d.you, name: sess.current?.name || nameRef.current };
      saveSession(ns); setSession(ns); setChat(d.chat || []); setBusy(false);
    });
    s.on('lobby', (l: LobbyT) => { setLobby(l); if (!l.started) setView(null); });
    s.on('state', (d: { view: View; fx: Fx[] }) => {
      setView(d.view);
      if (d.view.phase !== 'over') setInLobby(false);
      if (d.fx?.length) setFxBatch({ id: ++fxId.current, fx: d.fx });
    });
    s.on('chat', (m: ChatMsg) => setChat((c) => [...c.slice(-80), m]));
    s.on('fail', (e: { code: string }) => {
      setBusy(false);
      if (['no_room', 'started', 'full'].includes(e.code) && !lobbyRef.current) { saveSession(null); setSession(null); }
      toast(dict(langRef.current).errors[e.code] || e.code);
    });
  }, [toast]);
  const lobbyRef = useRef(lobby); lobbyRef.current = lobby;
  const busyRef = useRef(busy); busyRef.current = busy;
  const langRef = useRef(lang); langRef.current = lang;

  useEffect(() => { wire(); if (session && socket().connected) socket().emit('join', { code: session.code, name: session.name, token: session.token }); }, []);

  const create = (name: string) => { unlockAudio(); nameRef.current = name; setBusy(true); socket().emit('create', { name }); };
  const join = (code: string, name: string) => { unlockAudio(); nameRef.current = name; setBusy(true); socket().emit('join', { code, name }); };
  const leave = () => { socket().emit('leave'); saveSession(null); setSession(null); setLobby(null); setView(null); setChat([]); };
  const act = (op: string, data: Record<string, unknown> = {}) => { unlockAudio(); if (local.current) local.current.act(op, data); else socket().emit('act', { op, ...data }); };
  const sendChat = (text: string, emote = false) => { if (local.current) setChat((c) => [...c, { id: String(Date.now()), from: ME, name: nameRef.current || 'You', text, emote, t: Date.now() / 1000 }]); else socket().emit('chat', { text, emote }); };
  const setServer = (url: string) => { try { if (url) localStorage.setItem('kk_server', url); else localStorage.removeItem('kk_server'); } catch { /* */ } resetSocket(); wire(); };

  let screen;
  if (localOn && view) {
    screen = <Game t={t} lang={lang} view={view} me={ME} host={ME} fxBatch={fxBatch} chat={chat} act={act} onChat={sendChat}
      onRematch={() => local.current && startCpu(view.players[0].name, view.players.length - 1)} onLobby={quitCpu} backLabel={lang === 'ar' ? 'رجوع للرئيسية' : 'Back to home'} toast={toast} />;
  } else if (!session || !lobby) {
    screen = <Home t={t} lang={lang} setLang={setLang} busy={busy} onCpu={(n, b) => { nameRef.current = n; startCpu(n, b); }} onCreate={create} onJoin={join} onServer={setServer} />;
  } else if (view && lobby.started && !inLobby) {
    screen = <Game t={t} lang={lang} view={view} me={session.you} host={lobby.host} fxBatch={fxBatch} chat={chat} act={act} onChat={sendChat}
      onRematch={() => socket().emit('start')} onLobby={() => setInLobby(true)} toast={toast} />;
  } else {
    screen = <Lobby t={t} lobby={lobby} me={session.you} chat={chat} onStart={() => { unlockAudio(); socket().emit('start'); }} onLeave={leave} onChat={sendChat} toast={toast} />;
  }

  return (
    <>
      {screen}
      {!online && session && !localOn && <div className="toast" style={{ top: 12 }}>{t.errors.disconnected}</div>}
      {msg && <div className="toast">{msg}</div>}
    </>
  );
}
