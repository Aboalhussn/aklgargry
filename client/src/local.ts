// Offline match against CPU opponents: runs the TS engine on the device, no server needed.
import { CARDS } from './cards';
import { Game, GameError, REACTIONS, type Player } from './engine';
import type { Fx, View } from './net';

const BOT_NAMES = {
  ar: ['الفارس الأسود', 'ساحرة بابل', 'حارس الزقورة', 'ذئب الصحراء', 'تاجر بغداد'],
  en: ['The Black Knight', 'Witch of Babylon', 'Ziggurat Warden', 'Desert Wolf', 'Merchant of Baghdad'],
};
export const ME = 'me';

export class LocalMatch {
  g!: Game;
  private timer: number | null = null;
  constructor(private myName: string, private bots: number, private lang: 'ar' | 'en', private onUpdate: (v: View, fx: Fx[]) => void, private onError: (code: string) => void) {}

  start() {
    const names = BOT_NAMES[this.lang].slice(0, this.bots);
    this.g = new Game([[ME, this.myName], ...names.map((n, i): [string, string] => [`cpu${i}`, n])]);
    this.publish();
  }

  act(op: string, d: Record<string, unknown> = {}) {
    try {
      const g = this.g;
      if (op === 'play') g.play(ME, d.uid as string, (d.plus as string[]) || [], (d.target as string) ?? null, (d.give as string) ?? null);
      else if (op === 'random') g.playRandom(ME);
      else if (op === 'buy') g.buy(ME);
      else if (op === 'sell') g.sell(ME, d.uid as string);
      else if (op === 'pass') g.passTurn(ME);
      else if (op === 'respond') g.respond(ME, (d.react as string) || null, (d.defend as string[]) || []);
      else if (op === 'seal') g.sealRespond(ME, d.uid as string | undefined);
    } catch (e) {
      if (e instanceof GameError) { this.onError(e.message); return; }
      throw e;
    }
    this.publish();
  }

  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; }

  private publish() {
    const fx = this.g.fx.splice(0);
    this.onUpdate(this.g.viewFor(ME), fx);
    this.schedule(fx);
  }

  private schedule(fx: Fx[]) {
    this.stop();
    const g = this.g;
    if (g.phase === 'over') return;
    const bot = g.waitingOn().find((id) => id !== ME);
    if (!bot) return;
    // give the animations time to play before the CPU moves
    const hits = fx.filter((e) => e.t === 'hit').length;
    const delay = 650 + hits * 850 + (g.phase === 'main' ? 500 : 0);
    this.timer = window.setTimeout(() => {
      try { botMove(g, bot); } catch (e) { if (!(e instanceof GameError)) throw e; try { if (g.phase === 'main' && g.current === bot) g.passTurn(bot); } catch { /* */ } }
      this.publish();
    }, delay);
  }
}

// ---------------- CPU brain ----------------
function botMove(g: Game, id: string) {
  const p = g.P(id);
  if (g.phase === 'seal') {
    const s = p.cardsOf('the-unmaking-seal')[0];
    return g.sealRespond(id, s && Math.random() < 0.8 ? s.uid : undefined);
  }
  if (g.phase === 'respond') return botDefend(g, p);
  if (g.phase === 'main') return botTurn(g, p);
}

function botDefend(g: Game, p: Player) {
  const h = g.pendingFor(p.id)!;
  const o = g.options(p.id)!;
  const byId = (u: string) => p.hand.find((c) => c.uid === u)!.id;
  if (h.kind === 'curse') {
    if (o.defend.length) return g.respond(p.id, null, [o.defend[0]]);
    const seal = o.react.find((u) => byId(u) === 'the-unmaking-seal');
    return g.respond(p.id, seal ?? null, []);
  }
  const big = h.dmg >= 8 || h.dmg >= p.hp;
  if (big && o.react.length) {
    const pref = ['mirror-of-semiramis', 'ghostwalk', 'the-unmaking-seal', 'gilded-pardon', 'answering-flame'];
    for (const cid of pref) { const u = o.react.find((x) => byId(x) === cid); if (u) return g.respond(p.id, u, []); }
  }
  const vals = o.defend.map((u) => ({ u, v: g.blockValue(p, CARDS[byId(u)], h) })).sort((a, b) => b.v - a.v);
  const pick: string[] = []; let total = 0;
  for (const x of vals) { if (total >= h.dmg || pick.length >= 2) break; pick.push(x.u); total += x.v; }
  // keep shields for later if the hit is small and one card already covers most of it
  if (h.dmg <= 4 && pick.length > 1) pick.length = 1;
  return g.respond(p.id, null, pick);
}

function botTurn(g: Game, p: Player) {
  if (p.has('fog')) return g.playRandom(p.id);
  if (!p.bought && p.gold >= 16 && p.hand.length < 10 && Math.random() < 0.5) g.buy(p.id);
  const foes = g.living().filter((q) => q.id !== p.id);
  const weakest = [...foes].sort((a, b) => a.hp - b.hp)[0];
  const pickTarget = () => (Math.random() < 0.7 ? weakest : foes[Math.floor(Math.random() * foes.length)]);
  const plusCards = p.hand.filter((c) => CARDS[c.id].type === 'attackPlus');
  const bad = Object.keys(p.status).some((s) => ['poison', 'burn', 'leech', 'doom', 'wither', 'mute'].includes(s));

  let best: { score: number; run: () => void } | null = null;
  const consider = (score: number, run: () => void) => { if (!best || score > best.score) best = { score, run }; };

  for (const c of p.hand) {
    if (!g.playable(p, c)) continue;
    const d = CARDS[c.id];
    const tgt = pickTarget();
    if (d.type === 'attack') {
      const plus = c.id === 'worldsplitter' ? [] : plusCards.slice(0, 2).map((x) => x.uid);
      const [dmg] = g.weapon(p, d, plus.map((u) => CARDS[p.card(u).id]));
      const hits = d.target === 'single' ? 1 : foes.length * (d.target === 'chance' ? 0.5 : 1);
      consider(dmg * hits * (d.id === 'the-drowned-twins' || d.id === 'sirocco-fangs' ? 1.6 : 1) + (tgt.hp <= dmg ? 8 : 0), () => g.play(p.id, c.uid, plus, tgt.id));
    } else if (d.type === 'magic') {
      if (['lifewell-of-eridu', 'lantern-of-mercy'].includes(d.id)) consider(p.hp <= 22 ? 20 - p.hp / 4 : 2, () => g.play(p.id, c.uid));
      else if (d.id === 'shamal-breath') consider(bad ? (p.has('doom') ? 40 : 14) : 0, () => g.play(p.id, c.uid));
      else if (d.id === 'trance-of-the-magi') consider(p.mp < 5 ? 7 : 1, () => g.play(p.id, c.uid));
      else if (d.id === 'dome-of-stars') consider(p.hp < 25 && !p.dome ? 9 : 2, () => g.play(p.id, c.uid));
      else consider(d.power * (d.target === 'all' ? foes.length : 1) + 1, () => g.play(p.id, c.uid, [], tgt.id));
    } else if (d.type === 'curse') {
      const t2 = [...foes].sort((a, b) => b.hp - a.hp)[0] ?? tgt;
      consider(d.id === 'the-final-hourglass' ? 13 : 7, () => g.play(p.id, c.uid, [], t2.id));
    } else if (d.type === 'gold') {
      if (d.id === 'midnight-bazaar' && p.gold < 6) continue;
      consider(4, () => g.play(p.id, c.uid, [], tgt.id));
    } else if (d.type === 'special') {
      if (d.id === 'fateweavers-bargain') { if (bad) consider(16, () => g.play(p.id, c.uid, [], tgt.id)); }
      else consider(5, () => g.play(p.id, c.uid, [], tgt.id));
    } else if (d.type === 'guardian') {
      consider(p.guardian ? 1 : 10, () => g.play(p.id, c.uid));
    } else if (d.type === 'legendary') {
      if (d.id === 'crown-of-gilgamesh') consider(Math.max(...foes.map((q) => q.hp)) - p.hp > 10 ? 25 : 0, () => g.play(p.id, c.uid));
      else consider(18, () => g.play(p.id, c.uid));
    }
  }
  if (best) return (best as { run: () => void }).run();
  // nothing useful: sell the cheapest non-defense card and pass
  const junk = p.hand.find((c) => !['defense'].includes(CARDS[c.id].type) && !REACTIONS.has(c.id));
  if (junk && !p.sold) g.sell(p.id, junk.uid);
  g.passTurn(p.id);
}
