import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Dict } from '../i18n';
import type { ChatMsg } from '../net';

export const EMOTES = ['😂', '😤', '🔥', '😱', '👏', '💀', '🤝', '😎'];

type Props = { t: Dict; chat: ChatMsg[]; me: string; onSend: (text: string, emote?: boolean) => void; style?: CSSProperties };

export default function Chat({ t, chat, me, onSend, style }: Props) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: 1e6 }); }, [chat.length]);
  const send = () => { const s = text.trim(); if (s) { onSend(s); setText(''); } };
  return (
    <div className="panel col" style={{ padding: 12, gap: 8, background: '#100D08', ...style }}>
      <div ref={list} className="chat-list">
        {chat.map((m) => (
          <div key={m.id} style={{ fontSize: m.emote ? 24 : 14 }}>
            <b style={{ color: m.from === me ? '#8EC3F2' : '#E8C766', fontSize: 13 }}>{m.name}:</b> {m.text}
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 4, overflowX: 'auto' }}>
        {EMOTES.map((e) => (
          <button key={e} onClick={() => onSend(e, true)} aria-label={e}
            style={{ minWidth: 40, height: 40, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 20 }}>{e}</button>
        ))}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input aria-label={t.typeMsg} className="field grow" style={{ height: 44, fontSize: 14, borderRadius: 12 }} value={text} maxLength={140}
          placeholder={t.typeMsg} onChange={(e) => setText(e.target.value)} />
        <button className="btn ghost sm" type="submit">{t.send}</button>
      </form>
    </div>
  );
}
