// TypeScript port of server/engine.py — used for offline games against the CPU.
// Keep the two in sync: rules are in data/rules.en.md.
import { CARDS, type CardDef } from './cards';
import type { View, Fx, HandCard } from './net';

const START_HP = 40, MAX_HP = 40, START_MP = 10, MAX_MP = 20, START_GOLD = 20, HAND = 8, HAND_MAX = 10, BUY_PRICE = 8;
const SELL_PRICE: Record<string, number> = { common: 3, rare: 6, epic: 10, legendary: 15 };
const COLLAPSE: Record<number, number> = { 2: 18, 3: 12, 4: 9, 5: 8, 6: 6 };
const GUARDIAN_HP = 8, GUARDIAN_TURNS = 4;
const BEATS: Record<string, string> = { water: 'fire', fire: 'wind', wind: 'earth', earth: 'water' };
const CURSE_STATUS: Record<string, [string, number, number]> = {
  'blackasp-venom': ['poison', 2, 4], 'haboobs-veil': ['fog', 0, 2], rimechains: ['freeze', 0, 1], witherhex: ['wither', 3, 3],
  hellbrand: ['burn', 3, 2], shadowleech: ['leech', 2, 6], 'the-final-hourglass': ['doom', 0, 5], mutebind: ['mute', 0, 2],
};
const DOUBLE_STRIKE = new Set(['the-drowned-twins', 'sirocco-fangs']);
export const REACTIONS = new Set(['mirror-of-semiramis', 'ghostwalk', 'the-unmaking-seal', 'answering-flame', 'gilded-pardon']);
const MP_TYPES = new Set(['magic', 'guardian', 'legendary', 'curse']);

export class GameError extends Error {}

export function mult(def: string, atk: string) {
  if (BEATS[def] === atk) return 2;
  if (BEATS[atk] === def) return 0.5;
  if ((def === 'dark' && atk === 'light') || (def === 'light' && atk === 'dark')) return 2;
  return 1;
}

type St = Record<string, { v: number; t: number }>;
type Guard = { id: string; hp: number; t: number } | null;
export class Player {
  hp = START_HP; mp = START_MP; gold = START_GOLD; hand: HandCard[] = []; status: St = {}; guardian: Guard = null; dome = 0;
  alive = true; connected = true; bought = false; sold = false; outRound: number | null = null;
  constructor(public id: string, public name: string, public seat: number) {}
  has(s: string) { return s in this.status; }
  card(uid: string) { const c = this.hand.find((x) => x.uid === uid); if (!c) throw new GameError('card_not_in_hand'); return c; }
  cardsOf(id: string) { return this.hand.filter((c) => c.id === id); }
}
type Hit = { src: string; to: string; guard: boolean; dmg: number; el: string; kind: string; card: string; area: boolean; flags: Record<string, unknown> };

let uidN = 0;
const uid = () => (++uidN).toString(36) + Math.random().toString(36).slice(2, 6);
const choice = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Game {
  players: Player[]; n: number; collapseAt: number; round = 0; order: string[] = []; turnPos = -1;
  phase: 'main' | 'respond' | 'seal' | 'over' = 'main'; current = ''; hits: Hit[] = [];
  seal: { src: string; card: string; waiting: string[] } | null = null; fx: Fx[] = []; winners: string[] = [];

  constructor(ps: [string, string][]) {
    this.players = ps.map(([id, name], i) => new Player(id, name, i));
    this.n = this.players.length;
    this.collapseAt = COLLAPSE[this.n];
    for (const p of this.players) for (let i = 0; i < HAND; i++) p.hand.push(this.draw(p, true));
    this.nextRound();
  }
  P(id: string) { const p = this.players.find((x) => x.id === id); if (!p) throw new GameError('no_player'); return p; }
  living() { return this.players.filter((p) => p.alive); }
  emit(e: Fx) { this.fx.push(e); }
  collapseOn() { return this.round >= this.collapseAt; }

  draw(p: Player, initial = false): HandCard {
    let lowest = false;
    if (!initial) { const hps = this.living().map((q) => q.hp); lowest = p.alive && p.hp === Math.min(...hps) && new Set(hps).size > 1; }
    const ids = Object.keys(CARDS); const w = ids.map((id) => {
      const c = CARDS[id] as CardDef & { weight?: number }; let x = (c as unknown as { weight: number }).weight;
      if (lowest) x *= ({ rare: 1.5, epic: 2, legendary: 2 } as Record<string, number>)[c.rarity] ?? 1;
      return x;
    });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ids.length; i++) { r -= w[i]; if (r <= 0) return { uid: uid(), id: ids[i] }; }
    return { uid: uid(), id: ids[0] };
  }
  spend(p: Player, u: string) { const c = p.card(u); p.hand.splice(p.hand.indexOf(c), 1); return c; }
  refill(p: Player) { while (p.alive && p.hand.length < HAND) p.hand.push(this.draw(p)); }
  heal(p: Player, amt: number) {
    if (this.collapseOn()) amt = Math.floor(amt / 2);
    const b = p.hp; p.hp = Math.min(MAX_HP, p.hp + Math.max(0, amt));
    if (p.hp > b) this.emit({ t: 'heal', to: p.id, amt: p.hp - b });
  }
  damage(p: Player, amt: number, src?: string, card?: string) {
    if (amt <= 0 || !p.alive) return 0;
    p.hp = Math.max(0, p.hp - amt); this.emit({ t: 'dmg', to: p.id, amt, src, card }); return amt;
  }
  deaths() {
    for (const p of this.players) if (p.alive && p.hp <= 0) { p.alive = false; p.outRound = this.round; p.guardian = null; this.emit({ t: 'ascend', to: p.id }); }
    const alive = this.living();
    if (alive.length <= 1 && this.phase !== 'over') {
      this.phase = 'over'; this.winners = alive.map((a) => a.id);
      if (!alive.length) { const last = Math.max(...this.players.map((p) => p.outRound ?? 0)); this.winners = this.players.filter((p) => p.outRound === last).map((p) => p.id); }
      this.emit({ t: 'over', winners: this.winners }); return true;
    }
    return false;
  }
  nextRound() {
    this.round++;
    const ids = this.players.filter((p) => p.alive).map((p) => p.id); const s = (this.round - 1) % ids.length;
    this.order = [...ids.slice(s), ...ids.slice(0, s)]; this.turnPos = -1;
    this.emit({ t: 'round', round: this.round, collapse: this.collapseOn() });
    this.advance();
  }
  advance(): void {
    for (;;) {
      if (this.phase === 'over') return;
      this.turnPos++;
      if (this.turnPos >= this.order.length) return this.nextRound();
      const p = this.P(this.order[this.turnPos]);
      if (!p.alive) continue;
      if (this.startTurn(p)) return;
    }
  }
  startTurn(p: Player): boolean {
    this.current = p.id; this.phase = 'main'; p.bought = p.sold = false;
    this.emit({ t: 'turn', p: p.id });
    if (this.collapseOn()) { this.damage(p, this.round - this.collapseAt + 1, 'collapse'); if (this.deaths() || !p.alive) return (this.phase as string) === 'over'; }
    for (const s of ['poison', 'burn', 'leech']) if (p.has(s)) this.damage(p, p.status[s].v, s);
    if (p.has('doom') && p.status.doom.t <= 1) { p.hp = 0; this.emit({ t: 'doom', to: p.id }); }
    if (this.deaths() || !p.alive) return (this.phase as string) === 'over';
    if (p.guardian?.id === 'anqa-the-ashborn') this.heal(p, 3);
    p.mp = Math.min(MAX_MP, p.mp + 1);
    if (p.has('freeze')) { this.emit({ t: 'frozen', to: p.id }); this.endTurn(p, false); return false; }
    return true;
  }
  endTurn(p: Player, advance = true) {
    for (const s of Object.keys(p.status)) { p.status[s].t--; if (p.status[s].t <= 0) delete p.status[s]; }
    if (p.dome) p.dome--;
    if (p.guardian) { p.guardian.t--; if (p.guardian.t <= 0) p.guardian = null; }
    this.hits = []; this.seal = null;
    if (advance) this.advance();
  }
  myMain(id: string) { if (this.phase !== 'main' || this.current !== id) throw new GameError('not_your_turn'); return this.P(id); }

  buy(id: string) {
    const p = this.myMain(id);
    if (p.bought || p.gold < BUY_PRICE || p.hand.length >= HAND_MAX) throw new GameError('cannot_buy');
    p.gold -= BUY_PRICE; p.bought = true; p.hand.push(this.draw(p)); this.emit({ t: 'buy', p: id });
  }
  sell(id: string, u: string) {
    const p = this.myMain(id); if (p.sold) throw new GameError('cannot_sell');
    const c = this.spend(p, u); p.gold += SELL_PRICE[CARDS[c.id].rarity]; p.sold = true; this.refill(p); this.emit({ t: 'sell', p: id, card: c.id });
  }
  passTurn(id: string) { this.endTurn(this.myMain(id)); }

  play(id: string, u: string, plus: string[] = [], target: string | null = null, give: string | null = null): void {
    const p = this.myMain(id);
    if (p.has('fog')) return this.playRandom(id);
    const c = p.card(u); const card = CARDS[c.id]; const typ = card.type;
    if (REACTIONS.has(c.id)) throw new GameError('reaction_only');
    if (typ === 'defense') throw new GameError('defense_only');
    if (typ === 'attackPlus') throw new GameError('needs_weapon');
    if (MP_TYPES.has(typ) && p.mp < card.mpCost) throw new GameError('no_mp');
    if (typ === 'magic' && p.has('mute')) throw new GameError('muted');
    let tgt: Player | null = null, guard = false;
    if (card.target === 'single') {
      if (!target) throw new GameError('need_target');
      if (target.startsWith('g:')) { guard = true; target = target.slice(2); }
      tgt = this.P(target);
      if (!tgt.alive || tgt.id === id) throw new GameError('bad_target');
      if (guard && !tgt.guardian) throw new GameError('no_guardian');
    }
    if (plus.length) {
      if (typ !== 'attack' || c.id === 'worldsplitter' || plus.length > 2) throw new GameError('bad_plus');
      for (const x of plus) if (CARDS[p.card(x).id].type !== 'attackPlus') throw new GameError('bad_plus');
    }
    if (typ === 'gold' && c.id === 'midnight-bazaar' && (p.gold < 6 || !tgt!.hand.length)) throw new GameError('cannot');
    if (MP_TYPES.has(typ)) p.mp -= card.mpCost;
    this.spend(p, u);
    const pc = plus.map((x) => CARDS[this.spend(p, x).id]);
    this.emit({ t: 'play', p: id, card: c.id, plus: pc.map((x) => x.id), target: tgt?.id ?? null, guard });
    if (typ === 'attack') this.doAttack(p, card, pc, tgt, guard);
    else if (typ === 'magic') this.doMagic(p, card, tgt, guard);
    else if (typ === 'curse') this.hits.push({ src: p.id, to: tgt!.id, guard: false, dmg: 0, el: card.element, kind: 'curse', card: card.id, area: false, flags: {} });
    else if (typ === 'gold') this.doGold(p, card, tgt, give);
    else if (typ === 'special') this.doSpecial(p, card, tgt!);
    else if (typ === 'guardian') { p.guardian = { id: card.id, hp: GUARDIAN_HP, t: GUARDIAN_TURNS }; if (card.id === 'watcher-of-the-ziggurat') p.status = {}; this.emit({ t: 'guardian', to: p.id, card: card.id }); }
    else if (typ === 'legendary') this.doLegendary(p, card);
    this.refill(p);
    this.afterAction();
  }
  playable(p: Player, c: HandCard) {
    const d = CARDS[c.id];
    return !['defense', 'attackPlus'].includes(d.type) && !REACTIONS.has(c.id) && (!MP_TYPES.has(d.type) || p.mp >= d.mpCost) && !(d.type === 'magic' && p.has('mute'));
  }
  playRandom(id: string) {
    const p = this.myMain(id);
    const opts = p.hand.filter((c) => this.playable(p, c)).sort(() => Math.random() - 0.5);
    const foes = this.living().filter((q) => q.id !== id).map((q) => q.id);
    for (const c of opts) {
      const fog = p.status.fog; delete p.status.fog;
      try { this.play(id, c.uid, [], choice(foes), null); return; }
      catch (e) { if (!(e instanceof GameError)) throw e; }
      finally { if (p.alive && !p.status.fog && fog && fog.t > 0) p.status.fog = fog; }
    }
    this.passTurn(id);
  }
  weapon(p: Player, card: CardDef, plus: CardDef[]): [number, string] {
    let el = card.element, bonus = 0;
    for (const x of plus) { bonus += x.power; if (x.element !== 'neutral') el = x.element; }
    let base = card.power; if (card.id === 'the-last-grudge') base = 5 + Math.floor((MAX_HP - p.hp) / 4);
    let dmg = base + bonus;
    if (p.guardian?.id === 'sarsar-wolf') dmg += 2;
    if (p.hp <= 10) dmg += 2;
    if (p.has('wither')) dmg -= p.status.wither.v;
    return [Math.max(0, dmg), el];
  }
  targets(p: Player, card: CardDef, tgt: Player | null) {
    const foes = this.living().filter((q) => q.id !== p.id);
    if (card.target === 'single') return [tgt!];
    if (card.target === 'chance') {
      const hit = foes.filter(() => Math.random() * 100 < (card.chance ?? 50));
      for (const q of foes) if (!hit.includes(q)) this.emit({ t: 'miss', to: q.id, card: card.id });
      return hit;
    }
    return foes;
  }
  doAttack(p: Player, card: CardDef, plus: CardDef[], tgt: Player | null, guard: boolean) {
    const [dmg, el] = this.weapon(p, card, plus);
    const flags = { pierce: card.id === 'wallsunder', steal: card.id === 'ghoulkiss' ? 1 : plus.some((x) => x.id === 'hollowmark') ? 0.5 : 0,
      burn: card.id === 'cinderfang', poison: plus.some((x) => x.id === 'basilisk-bile') };
    if (plus.some((x) => x.id === 'leviathans-tear')) this.heal(p, 2);
    const n = DOUBLE_STRIKE.has(card.id) ? 2 : 1;
    for (const q of this.targets(p, card, tgt)) {
      if (q.has('leech') && card.target === 'single') { p.status.leech = q.status.leech; delete q.status.leech; this.emit({ t: 'leech_jump', frm: q.id, to: p.id }); }
      for (let i = 0; i < n; i++) this.hits.push({ src: p.id, to: q.id, guard, dmg, el, kind: 'attack', card: card.id, area: card.target !== 'single', flags });
    }
  }
  doMagic(p: Player, card: CardDef, tgt: Player | null, guard: boolean) {
    const id = card.id;
    if (id === 'lifewell-of-eridu') this.heal(p, 10);
    else if (id === 'shamal-breath') { p.status = {}; this.emit({ t: 'cleanse', to: p.id }); }
    else if (id === 'trance-of-the-magi') { p.mp = Math.min(MAX_MP, p.mp + 6); this.emit({ t: 'mp', to: p.id, amt: 6 }); }
    else if (id === 'dome-of-stars') { p.dome = 3; this.emit({ t: 'dome', to: p.id }); }
    else if (id === 'lantern-of-mercy') { this.heal(p, 6); p.status = {}; this.emit({ t: 'cleanse', to: p.id }); }
    else for (const q of this.targets(p, card, tgt)) this.hits.push({ src: p.id, to: q.id, guard, dmg: card.power, el: card.element, kind: 'magic', card: id, area: card.target !== 'single', flags: { steal: id === 'wraith-feast' ? 1 : 0 } });
  }
  doGold(p: Player, card: CardDef, tgt: Player | null, give: string | null) {
    const id = card.id;
    if (id === 'caliphs-purse') { p.gold += 10; this.emit({ t: 'gold', to: p.id, amt: 10 }); }
    else if (id === 'the-fortieth-thief') { const a = Math.min(8, tgt!.gold); tgt!.gold -= a; p.gold += a; this.emit({ t: 'steal_gold', frm: tgt!.id, to: p.id, amt: a }); }
    else if (id === 'midnight-bazaar') { p.gold -= 6; tgt!.gold += 6; const c = choice(tgt!.hand); tgt!.hand.splice(tgt!.hand.indexOf(c), 1); p.hand.push(c); this.refill(tgt!); this.emit({ t: 'take_card', frm: tgt!.id, to: p.id }); }
    else if (id === 'silk-road-pact') {
      const mine = (give && p.hand.find((c) => c.uid === give)) || (p.hand.length ? choice(p.hand) : null);
      const theirs = tgt!.hand.length ? choice(tgt!.hand) : null;
      if (mine && theirs) { p.hand.splice(p.hand.indexOf(mine), 1); tgt!.hand.splice(tgt!.hand.indexOf(theirs), 1); p.hand.push(theirs); tgt!.hand.push(mine); }
      this.emit({ t: 'swap', a: p.id, b: tgt!.id });
    } else if (id === 'tribute-to-the-throne') {
      for (const q of this.living()) if (q.id !== p.id) { const a = Math.min(3, q.gold); q.gold -= a; p.gold += a; }
      this.emit({ t: 'tribute', to: p.id });
    }
  }
  doSpecial(p: Player, card: CardDef, tgt: Player) {
    if (card.id === 'nightfingers') { if (tgt.hand.length) { const c = choice(tgt.hand); tgt.hand.splice(tgt.hand.indexOf(c), 1); p.hand.push(c); this.refill(tgt); } this.emit({ t: 'take_card', frm: tgt.id, to: p.id }); }
    else if (card.id === 'fateweavers-bargain') {
      if (this.curseImmune(tgt)) this.emit({ t: 'blocked', to: tgt.id, card: card.id });
      else { Object.assign(tgt.status, p.status); p.status = {}; this.emit({ t: 'bargain', frm: p.id, to: tgt.id }); }
    }
  }
  doLegendary(p: Player, card: CardDef) {
    if (card.id === 'the-black-sun') {
      for (const q of this.targets(p, card, null)) this.hits.push({ src: p.id, to: q.id, guard: false, dmg: card.power, el: 'dark', kind: 'attack', card: card.id, area: true, flags: { legendary: true } });
      return;
    }
    const holders = this.living().filter((q) => q.id !== p.id && q.cardsOf('the-unmaking-seal').length).map((q) => q.id);
    this.seal = { src: p.id, card: card.id, waiting: holders };
    if (!holders.length) this.resolveLegendary();
  }
  resolveLegendary() {
    const s = this.seal!; this.seal = null; const p = this.P(s.src);
    if (s.card === 'crown-of-gilgamesh') { const top = Math.max(...this.living().map((q) => q.hp)); p.hp = Math.min(MAX_HP, Math.max(p.hp, top)); this.emit({ t: 'crown', to: p.id }); }
    else if (s.card === 'tablets-of-destiny') {
      const alive = this.living(); const hands = alive.map((q) => q.hand);
      alive.forEach((q, i) => { q.hand = hands[(i - 1 + hands.length) % hands.length]; });
      p.gold += 10; this.emit({ t: 'tablets', to: p.id });
    }
  }
  sealRespond(id: string, u?: string) {
    if (this.phase !== 'seal' || !this.seal || !this.seal.waiting.includes(id)) throw new GameError('not_waiting');
    const q = this.P(id);
    if (u) {
      if (q.card(u).id !== 'the-unmaking-seal') throw new GameError('bad_card');
      this.spend(q, u); this.refill(q); this.emit({ t: 'sealed', by: id, card: this.seal.card }); this.seal = null;
    } else {
      this.seal.waiting = this.seal.waiting.filter((x) => x !== id);
      if (!this.seal.waiting.length) this.resolveLegendary();
    }
    this.afterAction();
  }
  curseImmune(q: Player) { return q.guardian?.id === 'watcher-of-the-ziggurat'; }
  afterAction() {
    if (this.phase === 'over') return;
    if (this.seal) { this.phase = 'seal'; return; }
    while (this.hits.length) {
      const h = this.hits[0]; const q = this.P(h.to);
      if (!q.alive) { this.hits.shift(); continue; }
      if (h.guard) { this.hits.shift(); this.hitGuardian(h); continue; }
      if (h.kind === 'curse' && this.curseImmune(q)) { this.hits.shift(); this.emit({ t: 'blocked', to: q.id, card: h.card }); continue; }
      this.phase = 'respond'; return;
    }
    if (this.deaths()) return;
    this.phase = 'main';
    const cur = this.P(this.current);
    if (cur.alive) this.endTurn(cur); else this.advance();
  }
  pendingFor(id: string) { return this.phase === 'respond' && this.hits.length && this.hits[0].to === id ? this.hits[0] : null; }
  canBlock(card: CardDef, h: Hit) {
    if (h.flags.pierce) return false;
    if (h.kind === 'curse') return card.blocks.includes('curse');
    if (!card.blocks.includes(h.kind)) return false;
    if (h.kind === 'attack' && (h.el === 'light' || h.el === 'dark')) return card.blocks.includes(h.el);
    return true;
  }
  options(id: string) {
    const h = this.pendingFor(id); if (!h) return null;
    const q = this.P(id); const single = !h.area; const react: string[] = [], defend: string[] = [];
    for (const c of q.hand) {
      const d = CARDS[c.id];
      if (c.id === 'mirror-of-semiramis' && single && (h.kind === 'attack' || h.kind === 'magic')) react.push(c.uid);
      else if (c.id === 'ghostwalk' && single && h.kind === 'attack') react.push(c.uid);
      else if (c.id === 'gilded-pardon' && single && (h.kind === 'attack' || h.kind === 'magic') && q.gold >= 10) react.push(c.uid);
      else if (c.id === 'answering-flame' && h.kind === 'attack' && !h.flags.pierce) react.push(c.uid);
      else if (c.id === 'the-unmaking-seal' && (h.kind === 'magic' || h.kind === 'curse' || h.flags.legendary)) react.push(c.uid);
      else if (d.type === 'defense' && this.canBlock(d, h)) defend.push(c.uid);
    }
    return { react, defend };
  }
  blockValue(q: Player, card: CardDef, h: Hit) { return Math.floor(card.power * mult(card.element, h.el)) + (q.guardian?.id === 'lamassu-of-the-gate' ? 2 : 0); }
  respond(id: string, react?: string | null, defend: string[] = []) {
    const h = this.pendingFor(id); if (!h) throw new GameError('nothing_pending');
    const q = this.P(id), src = this.P(h.src); const opts = this.options(id)!;
    if (react && !opts.react.includes(react)) throw new GameError('bad_react');
    for (const u of defend) if (!opts.defend.includes(u)) throw new GameError('bad_defend');
    this.hits.shift();
    if (react) {
      const cid = this.spend(q, react).id; this.refill(q); this.emit({ t: 'react', by: id, card: cid, vs: h.card });
      const drop = () => { this.hits = this.hits.filter((x) => !(x.to === id && x.card === h.card)); };
      if (cid === 'mirror-of-semiramis') { this.applyHit({ ...h, to: src.id, src: id, area: true }, src, 0, true); drop(); }
      else if (cid === 'ghostwalk') drop();
      else if (cid === 'gilded-pardon') { q.gold -= 10; drop(); }
      else if (cid === 'the-unmaking-seal') this.hits = this.hits.filter((x) => x.card !== h.card);
      else if (cid === 'answering-flame') { this.applyHit(h, q, 3); this.damage(src, 5, id, cid); }
    } else {
      let total = 0; const used: string[] = [];
      for (const u of defend.slice(0, 2)) { const d = CARDS[this.spend(q, u).id]; used.push(d.id); total = h.kind === 'curse' ? 999 : total + this.blockValue(q, d, h); }
      this.refill(q);
      if (used.length) this.emit({ t: 'defend', by: id, cards: used, block: Math.min(total, 999) });
      if (h.kind === 'curse') { if (total) this.emit({ t: 'blocked', to: id, card: h.card }); else this.applyCurse(h, q); }
      else this.applyHit(h, q, total);
    }
    this.afterAction();
  }
  applyCurse(h: Hit, q: Player) {
    const [s, v, t] = CURSE_STATUS[h.card]; const cur = q.status[s];
    if (!cur || cur.t < t || cur.v < v) q.status[s] = { v: Math.max(v, cur?.v ?? 0), t: Math.max(t, cur?.t ?? 0) };
    this.emit({ t: 'curse', to: q.id, status: s, card: h.card });
  }
  applyHit(h: Hit, q: Player, block: number, reflected = false) {
    const src = this.P(h.src);
    let through = Math.max(0, h.dmg - block);
    if (q.dome && through) through = Math.max(0, through - 3);
    this.emit({ t: 'hit', src: src.id, to: q.id, card: h.card, el: h.el, dmg: h.dmg, block, through, reflected });
    if (through) {
      this.damage(q, through, src.id, h.card);
      const f = h.flags as { steal?: number; burn?: boolean; poison?: boolean };
      if (f.steal) this.heal(src, Math.floor(through * f.steal));
      if (f.burn && !this.curseImmune(q)) q.status.burn = { v: 2, t: 2 };
      if (f.poison && !this.curseImmune(q)) q.status.poison = { v: 2, t: Math.max(3, q.status.poison?.t ?? 0) };
    }
  }
  hitGuardian(h: Hit) {
    const q = this.P(h.to); if (!q.guardian) return;
    q.guardian.hp -= h.dmg;
    this.emit({ t: 'hit', src: h.src, to: q.id, guard: true, card: h.card, el: h.el, dmg: h.dmg, block: 0, through: h.dmg });
    if (q.guardian.hp <= 0) { this.emit({ t: 'guardian_broken', to: q.id }); q.guardian = null; }
  }
  waitingOn(): string[] {
    if (this.phase === 'main') return [this.current];
    if (this.phase === 'respond' && this.hits.length) return [this.hits[0].to];
    if (this.phase === 'seal' && this.seal) return [...this.seal.waiting];
    return [];
  }
  viewFor(id: string): View {
    const me = this.P(id);
    const v: View = {
      round: this.round, collapseAt: this.collapseAt, collapse: this.collapseOn(), phase: this.phase, current: this.current, order: this.order,
      players: this.players.map((p) => ({ id: p.id, name: p.name, seat: p.seat, hp: p.hp, mp: p.mp, gold: p.gold, alive: p.alive, connected: true,
        hand: p.hand.length, status: Object.fromEntries(Object.entries(p.status).map(([k, x]) => [k, x.t])), guardian: p.guardian ? { ...p.guardian } : null, dome: p.dome })),
      waiting: this.waitingOn(), winners: this.winners, deadline: null, now: Date.now() / 1000,
      me: { hand: me.has('fog') ? [] : me.hand.map((c) => ({ ...c })), fog: me.has('fog'), bought: me.bought, sold: me.sold },
    };
    const pend = this.pendingFor(id);
    if (pend) {
      v.pending = { src: pend.src, card: pend.card, dmg: pend.dmg, el: pend.el, kind: pend.kind, area: pend.area, guard: pend.guard, flags: pend.flags };
      v.options = this.options(id)!;
      v.optionCards = Object.fromEntries([...v.options.react, ...v.options.defend].map((u) => [u, me.card(u).id]));
      v.blockValues = Object.fromEntries(v.options.defend.map((u) => [u, this.blockValue(me, CARDS[me.card(u).id], pend)]));
      v.dome = me.dome;
    }
    if (this.phase === 'seal' && this.seal?.waiting.includes(id)) v.seal = { src: this.seal.src, card: this.seal.card, uids: me.cardsOf('the-unmaking-seal').map((c) => c.uid) };
    return v;
  }
}
