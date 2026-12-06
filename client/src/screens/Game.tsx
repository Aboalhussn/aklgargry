import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dict, Lang } from '../i18n';
import type { ChatMsg, Fx, View, PlayerV } from '../net';
import { CARDS, STATUS_ICON, artUrl, cardName } from '../cards';
import { Card, CardBack, CardZoom, Svg, Art } from '../ui/Card';
import Chat from '../ui/Chat';
import { chime, clang, slap, whoosh } from '../sound';

type Props = {
  t: Dict; lang: Lang; view: View; me: string; host: string; fxBatch: { id: number; fx: Fx[] } | null; chat: ChatMsg[];
  act: (op: string, data?: Record<string, unknown>) => void; onChat: (text: string, emote?: boolean) => void;
  onRematch: () => void; onLobby: () => void; backLabel?: string; toast: (s: string) => void;
};
const RINGS = ['#D4AF37', '#C8443A', '#3F86C9', '#7B4FB8', '#3E9B6A', '#D2A86A'];
const REACT_LABEL: Record<string, keyof Dict> = {
  'mirror-of-semiramis': 'reflect', ghostwalk: 'dodge', 'gilded-pardon': 'pardon', 'the-unmaking-seal': 'seal', 'answering-flame': 'flame',
};
type Flyer = { key: number; card: string; x0: number; y0: number; x1: number; y1: number };
type Pop = { key: number; x: number; y: number; text: string; color: string };
type Shield = { key: number; x: number; y: number; cards: string[]; text: string };

function Status({ st, t, size = 22 }: { st: Record<string, number>; t: Dict; size?: number }) {
  return (
    <>
      {Object.keys(st).map((k) => {
        const s = STATUS_ICON[k]; if (!s) return null;
        return (
          <span key={k} role="img" aria-label={t.st[k]} title={t.st[k]}
            style={{ width: size, height: size, borderRadius: 7, background: s.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <Svg d={s.d} size={size * 0.68} color={s.c} sw={2} />
          </span>
        );
      })}
    </>
  );
}

export default function Game({ t, lang, view, me, host, fxBatch, chat, act, onChat, onRematch, onLobby, backLabel, toast }: Props) {
  const players = view.players;
  const meP = players.find((p) => p.id === me) as PlayerV;
  const foes = players.filter((p) => p.id !== me);
  const ringOf = (p: PlayerV) => RINGS[p.seat % RINGS.length];
  const name = (id: string) => (id === me ? t.you : players.find((p) => p.id === id)?.name ?? '?');
  const myTurn = view.phase === 'main' && view.current === me;
  const hand = view.me?.hand ?? [];
  const fog = !!view.me?.fog;

  const [sel, setSel] = useState<string | null>(null);
  const [plus, setPlus] = useState<string[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [defSel, setDefSel] = useState<string[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [shake, setShake] = useState<Record<string, number>>({});
  const [shields, setShields] = useState<Shield[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now() / 1000);
  const skew = useRef(0);
  const seenChat = useRef(chat.length);
  const [unread, setUnread] = useState(0);

  useEffect(() => { skew.current = Date.now() / 1000 - view.now; }, [view.now]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now() / 1000), 250); return () => clearInterval(i); }, []);
  useEffect(() => { if (chatOpen) { seenChat.current = chat.length; setUnread(0); } else setUnread(chat.length - seenChat.current); }, [chat.length, chatOpen]);
  // reset selections when the hand / turn changes
  const handKey = hand.map((c) => c.uid).join(',');
  useEffect(() => { if (sel && !hand.some((c) => c.uid === sel)) setSel(null); setPlus((p) => p.filter((u) => hand.some((c) => c.uid === u))); }, [handKey]);
  useEffect(() => { if (!myTurn) { setSel(null); setPlus([]); } }, [myTurn]);
  useEffect(() => { setDefSel([]); }, [view.pending?.card, view.pending?.src]);
  useEffect(() => { if (target && !players.find((p) => p.id === target.replace('g:', ''))?.alive) setTarget(null); }, [players, target]);

  const remaining = view.deadline ? Math.max(0, Math.ceil(view.deadline - (now - skew.current))) : null;

  // ---------- FX ----------
  const fxKey = useRef(0);
  const center = (pid: string) => {
    const el = document.querySelector(`[data-pid="${pid}"]`) as HTMLElement | null;
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const pop = (pid: string, text: string, color: string) => {
    const c = center(pid); const key = ++fxKey.current;
    setPops((p) => [...p, { key, x: c.x, y: c.y - 20, text, color }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.key !== key)), 1150);
  };
  const showShield = (pid: string, cards: string[], text: string) => {
    const c = center(pid); const key = ++fxKey.current;
    setShields((x) => [...x, { key, x: c.x, y: c.y, cards, text }]);
    setTimeout(() => setShields((x) => x.filter((y) => y.key !== key)), 1700);
  };
  const doShake = (pid: string) => { setShake((s) => ({ ...s, [pid]: (s[pid] || 0) + 1 })); };

  useEffect(() => {
    if (!fxBatch) return;
    let delay = 0;
    const later = (ms: number, f: () => void) => setTimeout(f, ms);
    for (const e of fxBatch.fx) {
      const d = delay;
      if (e.t === 'hit') {
        const src = String(e.src), to = String(e.to), card = String(e.card);
        later(d, () => {
          const a = center(src), b = center(to); const key = ++fxKey.current;
          setFlyers((f) => [...f, { key, card, x0: a.x, y0: a.y, x1: b.x, y1: b.y }]); whoosh();
          setTimeout(() => setFlyers((f) => f.filter((x) => x.key !== key)), 700);
        });
        later(d + 600, () => {
          const through = Number(e.through);
          if (through > 0) { slap(Math.min(1.8, 0.9 + through / 10)); navigator.vibrate?.(through >= 8 ? [40, 30, 60] : 40); doShake(to); pop(to, `-${through}`, '#FF7A6E'); }
          else { clang(); pop(to, lang === 'ar' ? 'صدّها!' : 'Blocked!', '#F6DE8D'); }
        });
        delay += 900;
      } else if (e.t === 'dmg' && !e.card && !players.some((p) => p.id === e.src)) {
        later(d, () => { doShake(String(e.to)); pop(String(e.to), `-${e.amt}`, e.src === 'collapse' ? '#FFB347' : '#C9AEF0'); slap(0.5); });
        delay += 500;
      } else if (e.t === 'heal') {
        later(d, () => pop(String(e.to), `+${e.amt}`, '#7FC79A')); delay += 350;
      } else if (e.t === 'curse') {
        later(d, () => { pop(String(e.to), t.st[String(e.status)] ?? '', '#C9AEF0'); doShake(String(e.to)); }); delay += 600;
      } else if (e.t === 'defend') {
        const by = String(e.by), cards = (e.cards as string[]) || [];
        later(d, () => { clang(); showShield(by, cards, `${lang === 'ar' ? 'يصد' : 'Blocks'} ${e.block}`); });
        delay += 550;
      } else if (e.t === 'react' || e.t === 'sealed') {
        const by = String(e.by), card = String(e.card);
        later(d, () => { clang(); showShield(by, [card], cardName(card, lang)); }); delay += 550;
      } else if (e.t === 'ascend') {
        later(d, () => toast(e.to === me ? (lang === 'ar' ? 'صعدت!' : 'You ascended!') : (lang === 'ar' ? `${name(String(e.to))} صعد!` : `${name(String(e.to))} ascended!`))); delay += 400;
      } else if (e.t === 'turn' && e.p === me) {
        later(d, () => chime());
      } else if (e.t === 'gold' || e.t === 'steal_gold' || e.t === 'tribute') {
        later(d, () => pop(String(e.to), `+${e.amt ?? ''}✦`.replace('+✦', '✦'), '#E8C766')); delay += 300;
      } else if (e.t === 'miss') {
        later(d, () => pop(String(e.to), lang === 'ar' ? 'فلت!' : 'Missed!', '#B7A986'));
      } else if (e.t === 'guardian') {
        later(d, () => toast(`${name(String(e.to))}: ${cardName(String(e.card), lang)}`));
      }
    }
  }, [fxBatch?.id]);

  // ---------- selection ----------
  const selCard = sel ? hand.find((c) => c.uid === sel) : null;
  const selDef = selCard ? CARDS[selCard.id] : null;
  const tapCard = (uid: string) => {
    if (!myTurn || fog) { setPeek(peek === uid ? null : uid); return; }
    const c = hand.find((x) => x.uid === uid)!; const d = CARDS[c.id];
    if (selDef?.type === 'attack' && d.type === 'attackPlus' && selCard!.id !== 'worldsplitter') {
      setPlus((p) => (p.includes(uid) ? p.filter((x) => x !== uid) : p.length < 2 ? [...p, uid] : p));
      return;
    }
    setSel(sel === uid ? null : uid); setPlus([]);
  };
  const needsTarget = selDef?.target === 'single';
  const playable = useMemo(() => {
    if (!selDef || !myTurn) return false;
    if (['defense', 'attackPlus'].includes(selDef.type) || REACT_LABEL[selDef.id]) return false;
    if (selDef.mpCost > meP.mp && ['magic', 'curse', 'guardian', 'legendary'].includes(selDef.type)) return false;
    if (needsTarget && !target) return false;
    return true;
  }, [selDef, myTurn, target, meP.mp, needsTarget]);

  const playLabel = () => {
    if (!selDef) return t.pickCard;
    if (selDef.type === 'defense' || REACT_LABEL[selDef.id]) return t.errors.defense_only;
    if (selDef.type === 'attackPlus') return t.errors.needs_weapon;
    if (selDef.mpCost > meP.mp && ['magic', 'curse', 'guardian', 'legendary'].includes(selDef.type)) return t.notEnoughMp;
    if (needsTarget && !target) return t.needTarget;
    const nm = cardName(selDef.id, lang);
    if (needsTarget && target) {
      const tg = target.startsWith('g:') ? `${t.guardian} ${name(target.slice(2))}` : name(target);
      return `${t.throwAt} ${nm} ${t.at} ${tg}`;
    }
    return `${t.play} ${nm}`;
  };
  const doPlay = () => {
    if (!sel) return;
    act('play', { uid: sel, plus, target, give: hand.find((c) => c.uid !== sel && !plus.includes(c.uid))?.uid });
    setSel(null); setPlus([]);
  };

  // ---------- defend ----------
  const pend = view.pending;
  const opts = view.options;
  const blockTotal = defSel.reduce((s, u) => s + (view.blockValues?.[u] ?? 0), 0);
  const after = pend ? (pend.kind === 'curse' ? (defSel.length ? 0 : 1) : Math.max(0, pend.dmg - blockTotal - (view.dome ? 3 : 0))) : 0;

  const over = view.phase === 'over';
  const winners = view.winners;
  const ranked = [...players].sort((a, b) => Number(b.alive) - Number(a.alive) || b.hp - a.hp);

  const foeCard = (p: PlayerV) => {
    const isT = target === p.id; const isCur = view.current === p.id && !over;
    const waiting = view.waiting.includes(p.id);
    return (
      <div key={p.id} style={{ position: 'relative' }}>
        <button type="button" data-pid={p.id} disabled={!p.alive} onClick={() => setTarget(isT ? null : p.id)}
          className={(shake[p.id] ? 'shake ' : '') + (isCur ? 'turn-glow' : '')} key={`${p.id}-${shake[p.id] || 0}`}
          aria-label={p.name} aria-pressed={isT}
          style={{ width: '100%', borderRadius: 14, border: `1.5px solid ${isT ? 'var(--gold-xl)' : isCur ? 'var(--gold)' : 'var(--line)'}`, background: 'var(--card)',
            padding: '8px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: p.alive ? (p.connected ? 1 : .6) : .3,
            boxShadow: isT ? '0 0 18px rgba(246,222,141,.45)' : undefined }}>
          <div className="avatar" style={{ borderColor: ringOf(p), width: 40, height: 40 }}>{p.alive ? p.name[0] : '✝'}</div>
          <span style={{ fontSize: 12.5, fontWeight: 700, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
          <div style={{ width: '100%', height: 5, borderRadius: 3, background: 'var(--hp-bg)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(p.hp / 40) * 100}%`, background: 'var(--hp)', transition: 'width .4s' }} />
          </div>
          <div className="row ltr" style={{ gap: 7, fontSize: 14, fontWeight: 800 }}>
            <span className="n-hp">{p.hp}</span><span className="n-mp">{p.mp}</span><span className="n-gold">{p.gold}</span>
          </div>
          <div className="row" style={{ gap: 3, minHeight: 20, flexWrap: 'wrap', justifyContent: 'center' }}><Status st={p.status} t={t} size={20} /></div>
          {waiting && !over && <span className="ltr" style={{ position: 'absolute', top: 6, insetInlineStart: 8, fontSize: 11, color: 'var(--gold-xl)' }}>…</span>}
        </button>
        {p.guardian && p.alive && (
          <button type="button" onClick={() => setTarget(target === `g:${p.id}` ? null : `g:${p.id}`)} aria-label={`${t.guardian} ${p.name}`}
            style={{ position: 'absolute', top: -8, insetInlineEnd: -6, width: 34, height: 40, borderRadius: 8, padding: 0, overflow: 'hidden',
              border: `1.5px solid ${target === `g:${p.id}` ? 'var(--gold-xl)' : '#6E9B5E'}`, background: '#0C0A06' }}>
            <span className="kcard" style={{ width: '100%', height: '100%', border: 0, padding: 0, borderRadius: 0 }}><span className="art"><Art id={p.guardian.id} iconSize={16} /></span></span>
            <span className="ltr" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, fontSize: 10, fontWeight: 800, background: 'rgba(0,0,0,.7)', color: '#9FE08A' }}>{p.guardian.hp}</span>
          </button>
        )}
      </div>
    );
  };

  const cols = foes.length <= 3 ? foes.length || 1 : 3;
  const curName = view.current === me ? t.yourTurn : `${t.turnOf} ${name(view.current)}`;
  const gridCols = hand.length > 8 ? 5 : 4;

  return (
    <div className="screen" style={{ gap: 10, padding: 'calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 14px)',
      background: view.collapse ? 'radial-gradient(ellipse at 50% 40%, #3A160C 0%, #120806 55%, #060403 100%)' : undefined }}>
      {/* top bar */}
      <div className="row between">
        <span style={{ fontSize: 14, color: 'var(--muted)' }}>
          {t.round} <b className="ltr" style={{ color: 'var(--text)' }}>{view.round}</b>
          {view.collapse && <b style={{ color: '#FFB347', marginInlineStart: 8 }}>· {t.collapse}</b>}
        </span>
        {remaining !== null && !over && (
          <span className="ltr" style={{ height: 32, padding: '0 12px', borderRadius: 16, border: `1px solid ${remaining <= 5 ? 'var(--hp)' : 'var(--gold)'}`,
            color: remaining <= 5 ? 'var(--hp-t)' : '#E8C766', display: 'inline-flex', alignItems: 'center', fontWeight: 700 }}>0:{String(remaining).padStart(2, '0')}</span>
        )}
        <button className="icon-btn" aria-label={t.chat} onClick={() => setChatOpen(true)} style={{ position: 'relative' }}>
          <Svg d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
          {unread > 0 && <span style={{ position: 'absolute', top: -4, insetInlineEnd: -4, minWidth: 18, height: 18, borderRadius: 9, background: 'var(--hp)', color: '#fff', fontSize: 11, fontWeight: 800 }}>{unread}</span>}
        </button>
      </div>

      {/* foes */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 8, marginTop: 6 }}>{foes.map(foeCard)}</div>

      {/* centre */}
      <div className="col grow" style={{ alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 90 }}>
        {!over && (
          <h2 className="title" style={{ fontSize: myTurn ? 40 : 24, textAlign: 'center' }}>{curName}</h2>
        )}
        {myTurn && !fog && <span style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>{selDef?.type === 'attack' ? t.pickPlus : t.pickCard}</span>}
        {(() => {
          const info = myTurn ? selDef : (peek ? CARDS[hand.find((c) => c.uid === peek)?.id ?? ''] : null);
          return info ? (
            <div className="panel" style={{ padding: '8px 12px', fontSize: 13, lineHeight: 1.6, color: '#CFC2A2', textAlign: 'center', maxWidth: 360 }} onClick={() => setZoom(info.id)}>
              <b style={{ color: '#E8C766' }}>{cardName(info.id, lang)}</b> — {lang === 'ar' ? info.effectAr : info.effectEn}
              <div style={{ fontSize: 11, color: 'var(--dim)', marginTop: 2 }}>{lang === 'ar' ? 'اضغط مطولاً على أي بطاقة حتى تكبر' : 'Press and hold any card to enlarge it'}</div>
            </div>
          ) : null;
        })()}
      </div>

      {/* me */}
      <div data-pid={me} key={`me-${shake[me] || 0}`} className={'panel row between ' + (shake[me] ? 'shake' : '')}
        style={{ padding: '8px 12px', border: myTurn ? '1.5px solid var(--gold)' : undefined }}>
        <div className="row" style={{ gap: 6 }}>
          <span style={{ fontWeight: 800 }}>{meP.name}</span>
          <Status st={meP.status} t={t} size={20} />
          {meP.guardian && <span title={cardName(meP.guardian.id, lang)} style={{ fontSize: 12, color: '#9FE08A', fontWeight: 800 }}>⛨{meP.guardian.hp}</span>}
          {meP.dome > 0 && <span style={{ fontSize: 12, color: '#8EC3F2', fontWeight: 800 }}>◎{meP.dome}</span>}
        </div>
        <div className="row ltr" style={{ gap: 6 }}>
          <span className="pill hp">{meP.hp}</span><span className="pill mp">{meP.mp}</span><span className="pill gold">{meP.gold}</span>
        </div>
      </div>

      {/* hand */}
      {!meP.alive ? (
        <div className="panel" style={{ padding: 18, textAlign: 'center', color: 'var(--muted)' }}>{lang === 'ar' ? 'صعدت… تابع المعركة' : 'You ascended… keep watching'}</div>
      ) : fog ? (
        <div className="col" style={{ alignItems: 'center' }}>
          <div className="row" style={{ gap: 6 }}>{Array.from({ length: Math.min(8, players.find((p) => p.id === me)?.hand ?? 8) }).map((_, i) => <CardBack key={i} w={38} h={54} />)}</div>
          <span style={{ color: '#C3CCD8', fontSize: 13 }}>{t.fogged}</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${gridCols}, minmax(0,1fr))`, gap: 7, justifyItems: 'center' }}>
          {hand.map((c) => (
            <Card key={c.uid} id={c.id} lang={lang} t={t} w={gridCols === 5 ? 68 : 84} h={gridCols === 5 ? 96 : 116}
              sel={sel === c.uid || (!myTurn && peek === c.uid)} plus={plus.includes(c.uid)} onClick={() => tapCard(c.uid)} onLongPress={() => setZoom(c.id)}
              off={myTurn && !!selDef && selDef.type === 'attack' && c.uid !== sel && CARDS[c.id].type !== 'attackPlus'} />
          ))}
        </div>
      )}

      {/* actions */}
      {myTurn && meP.alive && (
        <div className="col" style={{ gap: 8 }}>
          {fog ? (
            <button className="btn" onClick={() => act('random')}>{t.playRandom}</button>
          ) : (
            <button className="btn" disabled={!playable} onClick={doPlay}>{playLabel()}</button>
          )}
          <div className="row">
            <button className="btn ghost sm grow" disabled={view.me?.bought || meP.gold < 8 || hand.length >= 10} onClick={() => act('buy')}>{t.buy}</button>
            <button className="btn ghost sm grow" disabled={!sel || view.me?.sold} onClick={() => { act('sell', { uid: sel }); setSel(null); }}>
              {t.sell}{selDef ? ` · +${({ common: 3, rare: 6, epic: 10, legendary: 15 } as Record<string, number>)[selDef.rarity]}` : ''}
            </button>
            <button className="btn danger sm grow" onClick={() => act('pass')}>{t.pass}</button>
          </div>
        </div>
      )}

      {/* defend sheet */}
      {pend && (
        <div className="sheet">
          <div className="inner col" style={{ gap: 12 }}>
            <div className="row between">
              <b style={{ color: 'var(--hp-t)' }}>{t.incoming}</b>
              {remaining !== null && <span className="ltr" style={{ color: 'var(--hp-t)', fontWeight: 700 }}>0:{String(remaining).padStart(2, '0')}</span>}
            </div>
            <div className="row" style={{ gap: 14 }}>
              <Card id={pend.card} lang={lang} t={t} w={112} h={156} value={pend.kind === 'curse' ? '' : pend.dmg} onClick={() => setZoom(pend.card)} onLongPress={() => setZoom(pend.card)} />
              <div className="col grow" style={{ gap: 6 }}>
                <span style={{ fontSize: 16 }}><b>{name(pend.src)}</b> {pend.kind === 'curse' ? t.curseYou : t.hitsYou}</span>
                <span className="title" style={{ fontSize: 22 }}>{cardName(pend.card, lang)}</span>
                <span style={{ fontSize: 13, color: '#CFC2A2', lineHeight: 1.5 }}>{lang === 'ar' ? CARDS[pend.card]?.effectAr : CARDS[pend.card]?.effectEn}</span>
                {pend.kind !== 'curse' && (
                  <span style={{ fontSize: 16, fontWeight: 800 }}>
                    <span className="ltr" style={{ color: 'var(--hp-t)', textDecoration: defSel.length ? 'line-through' : undefined, opacity: defSel.length ? .6 : 1 }}>-{pend.dmg}</span>
                    {defSel.length > 0 && <span className="ltr" style={{ color: 'var(--ok)', marginInlineStart: 10 }}>-{after}</span>}
                  </span>
                )}
              </div>
            </div>
            {opts && opts.react.length > 0 && (
              <div className="col" style={{ gap: 6 }}>
                <span className="label">{t.reactions}</span>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {opts.react.map((u) => {
                    const c = { id: view.optionCards?.[u] ?? hand.find((x) => x.uid === u)?.id ?? '' };
                    if (!c.id) return null;
                    return <button key={u} className="btn ghost sm" onClick={() => act('respond', { react: u })}>{t[REACT_LABEL[c.id]] as string} · {cardName(c.id, lang)}</button>;
                  })}
                </div>
              </div>
            )}
            {opts && opts.defend.length > 0 ? (
              <div className="col" style={{ gap: 6 }}>
                <span className="label">{pend.kind === 'curse' ? t.cancelCurse : t.pickShield}</span>
                <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  {opts.defend.map((u) => {
                    const c = { id: view.optionCards?.[u] ?? hand.find((x) => x.uid === u)?.id ?? '' };
                    if (!c.id) return null;
                    const on = defSel.includes(u);
                    return <Card key={u} id={c.id} lang={lang} t={t} w={78} h={108} sel={on} value={pend.kind === 'curse' ? '✓' : view.blockValues?.[u]}
                      onLongPress={() => setZoom(c.id)} onClick={() => setDefSel((s) => (on ? s.filter((x) => x !== u) : s.length < 2 ? [...s, u] : s))} />;
                  })}
                </div>
              </div>
            ) : (
              (!opts || opts.react.length === 0) && <span style={{ color: 'var(--muted)', fontSize: 14 }}>{t.noDefense}</span>
            )}
            {defSel.length > 0 && <button className="btn" onClick={() => act('respond', { defend: defSel })}>{t.defendWith} · {pend.kind === 'curse' ? '✓' : `-${after}`}</button>}
            <button className="btn danger" onClick={() => act('respond', { defend: [] })}>{t.take}</button>
          </div>
        </div>
      )}

      {/* seal window */}
      {view.seal && (
        <div className="sheet">
          <div className="inner col" style={{ alignItems: 'center', gap: 12 }}>
            <span><b>{name(view.seal.src)}</b> {t.sealAsk}</span>
            <Card id={view.seal.card} lang={lang} t={t} w={120} h={168} onClick={() => setZoom(view.seal!.card)} />
            {view.seal.uids.length > 0 && <button className="btn" style={{ width: '100%' }} onClick={() => act('seal', { uid: view.seal!.uids[0] })}>{t.useSeal}</button>}
            <button className="btn ghost" style={{ width: '100%' }} onClick={() => act('seal', {})}>{t.letIt}</button>
          </div>
        </div>
      )}

      {/* chat */}
      {chatOpen && (
        <div className="sheet" onClick={() => setChatOpen(false)}>
          <div className="inner col" style={{ height: '70vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="row between"><b>{t.chat}</b><button className="btn ghost sm" onClick={() => setChatOpen(false)}>{t.close}</button></div>
            <Chat t={t} chat={chat} me={me} onSend={onChat} style={{ flex: 1 }} />
          </div>
        </div>
      )}

      {/* game over */}
      {over && (
        <div className="sheet" style={{ alignItems: 'center' }}>
          <div className="inner col" style={{ borderRadius: 22, alignItems: 'center', gap: 12, maxWidth: 420, margin: 16, border: '1.5px solid var(--gold)' }}>
            <svg width="110" height="88" viewBox="0 0 120 96" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 24px rgba(246,222,141,.6))' }}>
              <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFF0B8" /><stop offset=".5" stopColor="#D4AF37" /><stop offset="1" stopColor="#8A6A1C" /></linearGradient></defs>
              <path d="M10 30 L34 52 L60 12 L86 52 L110 30 L100 80 H20 Z" fill="url(#cg)" stroke="#6E5214" strokeWidth="2.5" strokeLinejoin="round" />
              <rect x="18" y="80" width="84" height="12" rx="4" fill="url(#cg)" />
            </svg>
            <h1 className="title" style={{ fontSize: 40, textAlign: 'center' }}>
              {winners.includes(me) ? t.winner : winners.length === 1 ? `${t.winnerOf}: ${name(winners[0])}` : t.draw}
            </h1>
            <div className="col" style={{ width: '100%', gap: 6 }}>
              {ranked.map((p, i) => (
                <div key={p.id} className="panel row" style={{ height: 52, padding: '0 12px', borderColor: winners.includes(p.id) ? 'var(--gold)' : undefined }}>
                  <b className="ltr" style={{ width: 22, fontFamily: 'Cinzel', color: winners.includes(p.id) ? '#F0D27A' : 'var(--muted)' }}>{i + 1}</b>
                  <div className="avatar" style={{ width: 34, height: 34, borderColor: ringOf(p) }}>{p.name[0]}</div>
                  <span className="grow" style={{ fontWeight: 700 }}>{p.name}</span>
                  <span className="n-hp ltr" style={{ fontWeight: 800 }}>{p.hp}</span>
                </div>
              ))}
            </div>
            {host === me && <button className="btn" style={{ width: '100%' }} onClick={onRematch}>{t.again}</button>}
            <button className="btn ghost" style={{ width: '100%' }} onClick={onLobby}>{backLabel ?? t.back}</button>
          </div>
        </div>
      )}

      {flyers.map((f) => (
        <div key={f.key} className="flyer" style={{ ['--fx0' as string]: `${f.x0}px`, ['--fy0' as string]: `${f.y0}px`, ['--fx1' as string]: `${f.x1}px`, ['--fy1' as string]: `${f.y1}px` }}>
          <img src={artUrl(f.card)} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        </div>
      ))}
      {shields.map((sh) => (
        <div key={sh.key} className="shieldshow" style={{ left: sh.x, top: sh.y }}>
          <div className="row" style={{ gap: 4, justifyContent: 'center' }}>
            {sh.cards.map((c, i) => (
              <span key={i} className="kcard" style={{ width: 46, height: 60, padding: 1, borderColor: '#F6DE8D' }}><span className="art"><Art id={c} iconSize={20} /></span></span>
            ))}
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#F6DE8D', whiteSpace: 'nowrap', textShadow: '0 1px 4px #000' }}>{sh.text}</span>
        </div>
      ))}
      {zoom && <CardZoom id={zoom} lang={lang} t={t} onClose={() => setZoom(null)} />}
      {pops.map((p) => (
        <div key={p.key} className="popnum ltr" style={{ left: p.x, top: p.y, color: p.color }}>{p.text}</div>
      ))}
    </div>
  );
}
