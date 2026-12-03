import { useState } from 'react';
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
  onClick?: () => void; value?: string | number;
};
export function Card({ id, lang, t, w = 84, h = 118, sel, plus, off, onClick, value }: Props) {
  const c = CARDS[id];
  if (!c) return null;
  const pow = value ?? (c.power || '');
  const cls = 'kcard' + (sel ? ' sel' : '') + (plus ? ' plus' : '') + (off ? ' off' : '');
  return (
    <button type="button" className={cls} style={{ width: w, height: h }} onClick={onClick} aria-label={cardName(id, lang)} aria-pressed={sel}>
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
