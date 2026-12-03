import { useState } from 'react';
import type { Dict } from '../i18n';
import type { ChatMsg, Lobby as LobbyT } from '../net';
import { Svg } from '../ui/Card';
import Chat from '../ui/Chat';

type Props = { t: Dict; lobby: LobbyT; me: string; chat: ChatMsg[]; onStart: () => void; onLeave: () => void; onChat: (text: string, emote?: boolean) => void; toast: (s: string) => void };
const RINGS = ['#D4AF37', '#C8443A', '#3F86C9', '#7B4FB8', '#3E9B6A', '#D2A86A'];

export default function Lobby({ t, lobby, me, chat, onStart, onLeave, onChat, toast }: Props) {
  const isHost = lobby.host === me;
  const live = lobby.players.filter((p) => p.connected);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(lobby.code); setCopied(true); toast(t.copied); } catch { toast(lobby.code); }
  };
  const share = async () => {
    const text = `${t.title} — ${t.code}: ${lobby.code}`;
    try { if (navigator.share) await navigator.share({ text }); else await copy(); } catch { /* cancelled */ }
  };
  const slots = Array.from({ length: 6 }, (_, i) => lobby.players[i]);

  return (
    <div className="screen" style={{ gap: 16 }}>
      <div className="row">
        <button className="icon-btn flip-ltr" aria-label={t.leave} onClick={onLeave}><Svg d="M9 6l6 6-6 6" /></button>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{t.room}</h1>
      </div>

      <div className="panel col" style={{ alignItems: 'center', padding: 18, border: '1.5px solid var(--gold)', background: 'linear-gradient(180deg,#1F190C,#120F09)' }}>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>{t.sendCode}</span>
        <span className="ltr" style={{ fontFamily: 'Cinzel', fontSize: 44, fontWeight: 700, letterSpacing: 10, color: '#E8C766', lineHeight: 1 }}>{lobby.code}</span>
        <div className="row" style={{ width: '100%' }}>
          <button className="btn ghost sm grow" onClick={copy}>{copied ? '✓ ' : ''}{t.copy}</button>
          <button className="btn ghost sm grow" onClick={share}>{t.share}</button>
        </div>
      </div>

      <div className="row between"><h2 style={{ margin: 0, fontSize: 16, color: '#E8C766' }}>{t.warriors}</h2><span className="ltr" style={{ color: 'var(--muted)' }}>{live.length} / 6</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 10 }}>
        {slots.map((p, i) => p ? (
          <div key={p.id} className="panel row" style={{ height: 62, padding: '0 12px', opacity: p.connected ? 1 : .5 }}>
            <div className="avatar" style={{ borderColor: RINGS[i], width: 40, height: 40 }}>{p.name[0]}</div>
            <div className="col grow" style={{ gap: 0 }}>
              <span style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}{p.id === me ? ` · ${t.you}` : ''}</span>
              <span style={{ fontSize: 12, color: p.id === lobby.host ? '#E8C766' : p.connected ? 'var(--ok)' : 'var(--muted)' }}>
                {p.id === lobby.host ? t.host : p.connected ? t.ready : t.offline}
              </span>
            </div>
          </div>
        ) : (
          <div key={i} style={{ height: 62, borderRadius: 16, border: '1.5px dashed var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--dim)', fontSize: 14 }}>{t.waiting}</div>
        ))}
      </div>

      <Chat t={t} chat={chat} me={me} onSend={onChat} style={{ flex: 1, minHeight: 150 }} />

      {isHost ? (
        <button className="btn" disabled={live.length < 2} onClick={onStart}>{live.length < 2 ? t.needTwo : `${t.start} · ${live.length}`}</button>
      ) : (
        <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 16 }}>{t.waitHost}</div>
      )}
    </div>
  );
}
