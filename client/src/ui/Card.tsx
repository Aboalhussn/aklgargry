import { useRef, useState } from 'react';
import { CARDS, TYPE_COLOR, TYPE_ICON, artUrl, cardName } from '../cards';
import type { Dict, Lang } from '../i18n';

export function Svg({ d, size = 20, color = 'currentColor', sw = 1.8 }: { d: string; size?: number; color?: string; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function Art({ id, iconSize = 30 }: { id: string; iconSize?: number }) {
  const [bad, setBad] = useState(false);
  const c = CARDS[id];
  return (
    <>
      <Svg d={TYPE_ICON[c?.type] || TYPE_ICON.special} size={iconSize} color="#F0D27A" sw={1.5} />
      {!bad && <img src={artUrl(id)} alt="" draggable={false} onError={() => setBad(true)} />}
    </>
  );
}

type Props = {
  id: string; lang: Lang; t: Dict; w?: number; h?: number; sel?: boolean; plus?: boolean; off?: boolean;
  onClick?: () => void; value?: string | number; onLongPress?: () => void;
};

/** press-and-hold handler that suppresses the click that follows a long press */
export function useLongPress(onLong?: () => void, onClick?: () => void, ms = 380) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = () => { fired.current = false; if (!onLong) return; timer.current = window.setTimeout(() => { fired.current = true; navigator.vibrate?.(15); onLong(); }, ms); };
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  return {
    onPointerDown: start, onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClick: () => { cancel(); if (fired.current) { fired.current = false; return; } onClick?.(); },
  };
}
export function Card({ id, lang, t, w = 84, h = 118, sel, plus, off, onClick, value, onLongPress }: Props) {
  const c = CARDS[id];
  const press = useLongPress(onLongPress, onClick);
  if (!c) return null;
  const pow = value ?? (c.power || '');
  const cls = 'kcard' + (sel ? ' sel' : '') + (plus ? ' plus' : '') + (off ? ' off' : '');
  return (
    <button type="button" className={cls} style={{ width: w, height: h, touchAction: 'manipulation' }} {...press} aria-label={cardName(id, lang)} aria-pressed={sel}>
      <span className="band" style={{ background: TYPE_COLOR[c.type] }}>
        <span>{t.type[c.type]}</span>
        {c.mpCost ? <span className="ltr">{c.mpCost}✦</span> : null}
      </span>
      <span className="art">
        <Art id={id} iconSize={Math.round(w * 0.4)} />
        {pow !== '' && pow !== 0 ? <span className="pow ltr">{pow}</span> : null}
      </span>
      <span className="nm" style={{ fontSize: w > 100 ? 13 : undefined }}>{cardName(id, lang)}</span>
    </button>
  );
}

export function CardBack({ w = 84, h = 118 }: { w?: number; h?: number }) {
  return (
    <div className="kcard back" style={{ width: w, height: h }}>
      <Svg d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" size={w * 0.45} color="#D4AF37" sw={1.2} />
    </div>
  );
}

const EL_NAME: Record<string, [string, string]> = {
  fire: ['نار', 'Fire'], water: ['ماء', 'Water'], earth: ['أرض', 'Earth'], wind: ['ريح', 'Wind'], light: ['نور', 'Light'], dark: ['ظلام', 'Dark'], neutral: ['محايد', 'Neutral'],
};
const RAR: Record<string, [string, string, string]> = {
  common: ['عادية', 'Common', '#B7A986'], rare: ['نادرة', 'Rare', '#6FB6F2'], epic: ['ملحمية', 'Epic', '#C9AEF0'], legendary: ['أسطورية', 'Legendary', '#F6DE8D'],
};
/** full-screen enlarged card shown on long press */
export function CardZoom({ id, lang, t, onClose, extra }: { id: string; lang: Lang; t: Dict; onClose: () => void; extra?: string }) {
  const c = CARDS[id];
  if (!c) return null;
  const ar = lang === 'ar';
  const el = EL_NAME[c.element] ?? EL_NAME.neutral;
  const r = RAR[c.rarity] ?? RAR.common;
  return (
    <div className="sheet" style={{ alignItems: 'center', zIndex: 70 }} onClick={onClose} role="dialog" aria-label={cardName(id, lang)}>
      <div onClick={onClose} style={{ width: 'min(330px, 86vw)', borderRadius: 20, border: `2.5px solid ${c.rarity === 'legendary' ? '#F6DE8D' : '#D4AF37'}`,
        background: '#14110B', padding: 7, display: 'flex', flexDirection: 'column', boxShadow: '0 0 50px rgba(212,175,55,.35), 0 20px 60px rgba(0,0,0,.8)' }}>
        <div style={{ height: 30, borderRadius: '12px 12px 0 0', background: TYPE_COLOR[c.type], display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 12px', color: '#FFF8E6', fontWeight: 800, fontSize: 14 }}>
          <span>{t.type[c.type]}</span>
          {c.mpCost ? <span className="ltr" style={{ color: '#CFE6FF' }}>{c.mpCost} ✦</span> : null}
        </div>
        <div className="art" style={{ position: 'relative', height: 'min(300px, 62vw)', overflow: 'hidden', background: '#0C0A06', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Art id={id} iconSize={90} />
          <span style={{ position: 'absolute', top: 8, insetInlineStart: 8, padding: '3px 10px', borderRadius: 12, background: 'rgba(0,0,0,.6)', color: '#F5ECD6', fontSize: 12, fontWeight: 800 }}>{ar ? el[0] : el[1]}</span>
          {c.power ? <span className="ltr" style={{ position: 'absolute', bottom: 8, insetInlineEnd: 8, minWidth: 40, height: 40, borderRadius: 20, background: '#1C170D', border: '2px solid #D4AF37',
            color: '#F6DE8D', fontSize: 19, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{c.power}</span> : null}
        </div>
        <div style={{ background: '#1C170D', borderTop: '1.5px solid #D4AF37', borderRadius: '0 0 12px 12px', padding: '10px 12px 12px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontFamily: ar ? "'Aref Ruqaa', serif" : 'Cinzel, serif', fontSize: ar ? 26 : 20, color: '#E8C766', lineHeight: 1.2 }}>{ar ? c.nameAr : c.nameEn}</span>
          <span style={{ fontSize: 12, color: '#B7A986', fontFamily: ar ? 'Cinzel, serif' : "'Aref Ruqaa', serif" }}>{ar ? c.nameEn : c.nameAr}</span>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: '#F5ECD6' }}>{ar ? c.effectAr : c.effectEn}</p>
          {extra && <p style={{ margin: 0, fontSize: 13, color: '#8EC3F2', fontWeight: 700 }}>{extra}</p>}
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: r[2] }}>{ar ? r[0] : r[1]}</span>
        </div>
      </div>
    </div>
  );
}
