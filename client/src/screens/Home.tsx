import { useState } from 'react';
import type { Dict, Lang } from '../i18n';
import { Svg } from '../ui/Card';
import { serverUrl } from '../net';

type Props = {
  t: Dict; lang: Lang; setLang: (l: Lang) => void; busy: boolean;
  onCpu: (name: string, bots: number) => void; onCreate: (name: string) => void; onJoin: (code: string, name: string) => void; onServer: (url: string) => void;
};

const GEAR = 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z';

export default function Home({ t, lang, setLang, busy, onCpu, onCreate, onJoin, onServer }: Props) {
  const [bots, setBots] = useState(3);
  const [name, setName] = useState(() => localStorage.getItem('kk_name') || '');
  const [code, setCode] = useState('');
  const [showSet, setShowSet] = useState(false);
  const [srv, setSrv] = useState(serverUrl());
  const [how, setHow] = useState(false);
  const nm = name.trim();
  const keep = () => localStorage.setItem('kk_name', nm);

  return (
    <div className="screen">
      <div className="row between">
        <button className="icon-btn" aria-label={t.settings} onClick={() => setShowSet(true)}><Svg d={GEAR} /></button>
        <div role="group" aria-label="Language" className="row" style={{ gap: 0, border: '1px solid var(--line)', borderRadius: 14, overflow: 'hidden', height: 44 }}>
          {(['ar', 'en'] as Lang[]).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}
              style={{ width: 52, height: 44, border: 0, background: lang === l ? '#2A2312' : 'transparent', color: lang === l ? '#E8C766' : '#B7A986',
                fontWeight: 800, fontFamily: l === 'ar' ? 'Cairo' : 'Cinzel', fontSize: 15 }}>{l === 'ar' ? 'ع' : 'EN'}</button>
          ))}
        </div>
      </div>

      <div className="col" style={{ alignItems: 'center', marginTop: 14, gap: 8 }}>
        <img src="./icon.svg" alt="" width={120} height={120} style={{ borderRadius: 34, boxShadow: '0 0 50px rgba(212,175,55,.35), 0 16px 40px rgba(0,0,0,.7)' }} />
        <h1 className="title" style={{ fontSize: lang === 'ar' ? 44 : 30, marginTop: 14, textAlign: 'center' }}>{t.title}</h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>{t.tag}</p>
      </div>

      <div className="col" style={{ marginTop: 'auto', gap: 12, paddingTop: 18 }}>
        <label className="label" htmlFor="nm">{t.name}</label>
        <input id="nm" className="field" value={name} maxLength={18} placeholder={t.namePh} onChange={(e) => setName(e.target.value)} />
        <div className="panel col" style={{ padding: 12, gap: 10, border: '1.5px solid var(--gold)' }}>
          <div className="row between">
            <span className="label">{t.cpuCount}</span>
            <div className="row" style={{ gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setBots(n)} aria-pressed={bots === n} className="ltr"
                  style={{ width: 38, height: 38, borderRadius: 10, border: `1.5px solid ${bots === n ? 'var(--gold-xl)' : 'var(--line)'}`,
                    background: bots === n ? '#2A2312' : 'transparent', color: bots === n ? '#E8C766' : 'var(--muted)', fontWeight: 800 }}>{n}</button>
              ))}
            </div>
          </div>
          <button className="btn" disabled={!nm} onClick={() => { keep(); onCpu(nm, bots); }}>{t.cpu}</button>
        </div>
        <div className="row" style={{ color: 'var(--dim)', fontSize: 13 }}>
          <div className="grow" style={{ height: 1, background: 'var(--line)' }} /><span>{t.online}</span><div className="grow" style={{ height: 1, background: 'var(--line)' }} />
        </div>
        <button className="btn ghost" disabled={!nm || busy} onClick={() => { keep(); onCreate(nm); }}>{t.create}</button>
        <div className="row">
          <input aria-label={t.code} className="field grow ltr" value={code} maxLength={5} placeholder={t.code}
            style={{ fontFamily: 'Cinzel', letterSpacing: 4, textAlign: 'center', fontSize: 18 }} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn ghost" style={{ width: 96 }} disabled={!nm || code.length < 5 || busy} onClick={() => { keep(); onJoin(code, nm); }}>{t.join}</button>
        </div>
        <button onClick={() => setHow(true)} style={{ alignSelf: 'center', minHeight: 44, background: 'none', border: 0, color: '#E8C766', fontWeight: 600, fontSize: 14 }}>{t.how}</button>
      </div>

      {showSet && (
        <div className="sheet" onClick={() => setShowSet(false)}>
          <div className="inner col" onClick={(e) => e.stopPropagation()}>
            <h2 className="title" style={{ fontSize: 26 }}>{t.settings}</h2>
            <label className="label" htmlFor="srv">{t.server}</label>
            <input id="srv" className="field ltr" value={srv} placeholder="https://…" onChange={(e) => setSrv(e.target.value.trim())} />
            <div className="row">
              <button className="btn grow" onClick={() => { onServer(srv); setShowSet(false); }}>{t.save}</button>
              <button className="btn ghost" onClick={() => setShowSet(false)}>{t.close}</button>
            </div>
          </div>
        </div>
      )}
      {how && (
        <div className="sheet" onClick={() => setHow(false)}>
          <div className="inner col" onClick={(e) => e.stopPropagation()} style={{ fontSize: 15, lineHeight: 1.8 }}>
            <h2 className="title" style={{ fontSize: 28 }}>{t.how}</h2>
            {lang === 'ar' ? (
              <ol style={{ margin: 0, paddingInlineStart: 20, color: 'var(--text)' }}>
                <li>كل لاعب يبدي بـ <b className="n-hp">40</b> صحة و<b className="n-mp">10</b> مانا و<b className="n-gold">20</b> ذهب و8 بطاقات.</li>
                <li>بدورك تلعب بطاقة وحدة: سلاح، سحر، لعنة، ذهب، حارس… وتگدر تضيف لحد بطاقتين هجوم+ على السلاح.</li>
                <li>اللي ينضرب يختار دروعه (لحد ٢). العنصر الصح يصد الضعف: الماء يغلب النار، النار تغلب الريح، الريح تغلب الأرض، الأرض تغلب الماء، والنور والظلام يغلبون بعض.</li>
                <li>كل بطاقة تستعملها تنعوّض ببطاقة عشوائية. تگدر تشتري بطاقة بـ 8 ذهب أو تبيع بطاقة مرة بكل دور.</li>
                <li>بعد جولات معينة يبدي «الانهيار»: ضرر يزيد كل دور. آخر واحد يبقى هو المنتصر.</li>
              </ol>
            ) : (
              <ol style={{ margin: 0, paddingInlineStart: 20, color: 'var(--text)' }}>
                <li>Everyone starts with <b className="n-hp">40</b> HP, <b className="n-mp">10</b> mana, <b className="n-gold">20</b> gold and 8 cards.</li>
                <li>On your turn play one card: a weapon, spell, curse, gold, guardian… You can add up to two Attack+ cards to a weapon.</li>
                <li>The target picks up to 2 shields. The right element blocks double: Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water, Light and Dark beat each other.</li>
                <li>Every card you use is replaced by a random one. You may buy a card for 8 gold or sell one, once each turn.</li>
                <li>After some rounds the Collapse starts: damage that grows every turn. Last one standing wins.</li>
              </ol>
            )}
            <button className="btn ghost" onClick={() => setHow(false)}>{t.close}</button>
          </div>
        </div>
      )}
    </div>
  );
}
