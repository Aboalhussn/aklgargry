"""Authoritative game engine for Akul Karkari Habibi.

Pure logic: no sockets, no timers. The server calls methods and then broadcasts
`view_for(player_id)` to each player, plus the `fx` events collected during the call.
Rules: data/rules.en.md. Cards: data/cards.json.
"""
from __future__ import annotations

import json
import os
import random
import uuid

DATA = os.path.join(os.path.dirname(__file__), '..', 'data', 'cards.json')
with open(DATA, encoding='utf-8') as f:
    CARDS = {c['id']: c for c in json.load(f)}

START_HP, MAX_HP, START_MP, MAX_MP, START_GOLD = 40, 40, 10, 20, 20
HAND, HAND_MAX = 8, 10
BUY_PRICE = 8
SELL_PRICE = {'common': 3, 'rare': 6, 'epic': 10, 'legendary': 15}
COLLAPSE = {2: 18, 3: 12, 4: 9, 5: 8, 6: 6}
GUARDIAN_HP, GUARDIAN_TURNS = 8, 4
BEATS = {'water': 'fire', 'fire': 'wind', 'wind': 'earth', 'earth': 'water'}

# status ids used by the client for icons
POISON, BURN, FOG, FREEZE, WITHER, MUTE, LEECH, DOOM = 'poison', 'burn', 'fog', 'freeze', 'wither', 'mute', 'leech', 'doom'
CURSE_STATUS = {
    'blackasp-venom': (POISON, 2, 4),
    'haboobs-veil': (FOG, 0, 2),
    'rimechains': (FREEZE, 0, 1),
    'witherhex': (WITHER, 3, 3),
    'hellbrand': (BURN, 3, 2),
    'shadowleech': (LEECH, 2, 6),
    'the-final-hourglass': (DOOM, 0, 5),
    'mutebind': (MUTE, 0, 2),
}
DOUBLE_STRIKE = {'the-drowned-twins', 'sirocco-fangs'}
REACTIONS = {'mirror-of-semiramis', 'ghostwalk', 'the-unmaking-seal', 'answering-flame', 'gilded-pardon'}


class GameError(Exception):
    pass


def mult(def_el: str, atk_el: str) -> float:
    if BEATS.get(def_el) == atk_el:
        return 2.0
    if BEATS.get(atk_el) == def_el:
        return 0.5
    if (def_el, atk_el) in (('dark', 'light'), ('light', 'dark')):
        return 2.0
    return 1.0


class Player:
    def __init__(self, pid: str, name: str, seat: int):
        self.id, self.name, self.seat = pid, name, seat
        self.hp, self.mp, self.gold = START_HP, START_MP, START_GOLD
        self.hand: list[dict] = []
        self.status: dict[str, dict] = {}
        self.guardian: dict | None = None
        self.dome = 0
        self.alive = True
        self.connected = True
        self.bought = self.sold = False
        self.out_round = None

    def has(self, s):
        return s in self.status

    def card(self, uid):
        for c in self.hand:
            if c['uid'] == uid:
                return c
        raise GameError('card_not_in_hand')

    def cards_of(self, cid):
        return [c for c in self.hand if c['id'] == cid]


class Game:
    def __init__(self, players: list[tuple[str, str]], seed=None):
        self.rng = random.Random(seed)
        self.players = [Player(pid, name, i) for i, (pid, name) in enumerate(players)]
        self.n = len(self.players)
        if not 2 <= self.n <= 6:
            raise GameError('players_2_6')
        self.collapse_at = COLLAPSE[self.n]
        self.round = 0
        self.order: list[str] = []
        self.turn_pos = -1
        self.phase = 'main'          # main | respond | seal | over
        self.current: str | None = None
        self.hits: list[dict] = []   # pending hit queue for the current action
        self.seal: dict | None = None
        self.fx: list[dict] = []
        self.log: list[dict] = []
        self.winners: list[str] = []
        self.deadline_kind = None
        for p in self.players:
            for _ in range(HAND):
                p.hand.append(self._draw(p, initial=True))
        self._next_round()

    # ---------- helpers ----------
    def P(self, pid) -> Player:
        for p in self.players:
            if p.id == pid:
                return p
        raise GameError('no_player')

    def living(self):
        return [p for p in self.players if p.alive]

    def _emit(self, **e):
        self.fx.append(e)

    def _logline(self, key, **kw):
        self.log.append({'k': key, **kw})
        self.log = self.log[-40:]

    def _draw(self, p: Player, initial=False):
        lowest = False
        if not initial:
            hps = [q.hp for q in self.living()]
            lowest = p.alive and p.hp == min(hps) and len(set(hps)) > 1
        ids, weights = [], []
        for cid, c in CARDS.items():
            w = c['weight']
            if lowest:
                w *= {'rare': 1.5, 'epic': 2, 'legendary': 2}.get(c['rarity'], 1)
            ids.append(cid)
            weights.append(w)
        cid = self.rng.choices(ids, weights)[0]
        return {'uid': uuid.uuid4().hex[:8], 'id': cid}

    def _spend(self, p: Player, uid):
        c = p.card(uid)
        p.hand.remove(c)
        return c

    def _refill(self, p: Player):
        while p.alive and len(p.hand) < HAND:
            p.hand.append(self._draw(p))

    def collapse_on(self):
        return self.round >= self.collapse_at

    def _heal(self, p: Player, amt: int):
        if self.collapse_on():
            amt //= 2
        before = p.hp
        p.hp = min(MAX_HP, p.hp + max(0, amt))
        if p.hp > before:
            self._emit(t='heal', to=p.id, amt=p.hp - before)

    def _damage(self, p: Player, amt: int, src=None, card=None, unblockable=False):
        if amt <= 0 or not p.alive:
            return 0
        p.hp -= amt
        self._emit(t='dmg', to=p.id, amt=amt, src=src, card=card)
        if p.hp <= 0:
            p.hp = 0
        return amt

    def _deaths(self):
        for p in self.players:
            if p.alive and p.hp <= 0:
                p.alive = False
                p.out_round = self.round
                p.guardian = None
                self._emit(t='ascend', to=p.id)
                self._logline('ascend', p=p.id)
        alive = self.living()
        if len(alive) <= 1 and self.phase != 'over':
            self.phase = 'over'
            self.winners = [a.id for a in alive]
            if not alive:  # simultaneous: highest hp before the hit — approximated by last out round tie
                last = max(p.out_round or 0 for p in self.players)
                self.winners = [p.id for p in self.players if p.out_round == last]
            self._emit(t='over', winners=self.winners)
            return True
        return False

    # ---------- turn flow ----------
    def _next_round(self):
        self.round += 1
        alive = self.living()
        ids = [p.id for p in self.players if p.alive]
        start = (self.round - 1) % len(ids)
        self.order = ids[start:] + ids[:start]
        self.turn_pos = -1
        self._emit(t='round', round=self.round, collapse=self.collapse_on())
        self._advance()

    def _advance(self):
        while True:
            if self.phase == 'over':
                return
            self.turn_pos += 1
            if self.turn_pos >= len(self.order):
                return self._next_round()
            p = self.P(self.order[self.turn_pos])
            if not p.alive:
                continue
            if self._start_turn(p):
                return

    def _start_turn(self, p: Player) -> bool:
        """returns True if the player gets a main phase"""
        self.current = p.id
        self.phase = 'main'
        p.bought = p.sold = False
        self._emit(t='turn', p=p.id)
        if self.collapse_on():
            d = self.round - self.collapse_at + 1
            self._damage(p, d, src='collapse')
            if self._deaths() or not p.alive:
                return self.phase == 'over'
        # statuses
        for s, dmg in ((POISON, None), (BURN, None), (LEECH, None)):
            if p.has(s):
                self._damage(p, p.status[s]['v'], src=s)
        if p.has(DOOM) and p.status[DOOM]['t'] <= 1:
            p.hp = 0
            self._emit(t='doom', to=p.id)
        if self._deaths() or not p.alive:
            return self.phase == 'over'
        g = p.guardian
        if g and g['id'] == 'anqa-the-ashborn':
            self._heal(p, 3)
        p.mp = min(MAX_MP, p.mp + 1)
        if p.has(FREEZE):
            self._emit(t='frozen', to=p.id)
            self._end_turn(p, advance=False)
            return False
        return True

    def _end_turn(self, p: Player, advance=True):
        for s in list(p.status):
            p.status[s]['t'] -= 1
            if p.status[s]['t'] <= 0 and s != DOOM:
                del p.status[s]
            elif s == DOOM and p.status[s]['t'] <= 0:
                del p.status[s]
        if p.dome:
            p.dome -= 1
        if p.guardian:
            p.guardian['t'] -= 1
            if p.guardian['t'] <= 0:
                p.guardian = None
        self.hits = []
        self.seal = None
        if advance:
            self._advance()

    # ---------- free actions ----------
    def buy(self, pid):
        p = self._my_main(pid)
        if p.bought or p.gold < BUY_PRICE or len(p.hand) >= HAND_MAX:
            raise GameError('cannot_buy')
        p.gold -= BUY_PRICE
        p.bought = True
        c = self._draw(p)
        p.hand.append(c)
        self._emit(t='buy', p=pid)

    def sell(self, pid, uid):
        p = self._my_main(pid)
        if p.sold:
            raise GameError('cannot_sell')
        c = self._spend(p, uid)
        p.gold += SELL_PRICE[CARDS[c['id']]['rarity']]
        p.sold = True
        self._refill(p)
        self._emit(t='sell', p=pid, card=c['id'])

    def pass_turn(self, pid):
        p = self._my_main(pid)
        self._logline('pass', p=pid)
        self._end_turn(p)

    def _my_main(self, pid) -> Player:
        if self.phase != 'main' or self.current != pid:
            raise GameError('not_your_turn')
        return self.P(pid)

    # ---------- main action ----------
    def play(self, pid, uid, plus=(), target=None, give=None):
        """target: player id, or 'g:<player id>' to hit that player's guardian."""
        p = self._my_main(pid)
        if p.has(FOG):
            return self.play_random(pid)
        c = p.card(uid)
        card = CARDS[c['id']]
        typ = card['type']
        if c['id'] in REACTIONS:
            raise GameError('reaction_only')
        if typ == 'defense':
            raise GameError('defense_only')
        if typ == 'attackPlus':
            raise GameError('needs_weapon')
        if typ in ('magic', 'guardian', 'legendary', 'curse') and p.mp < card['mpCost']:
            raise GameError('no_mp')
        if typ == 'magic' and p.has(MUTE):
            raise GameError('muted')
        tgt_player, tgt_guard = None, False
        if card['target'] == 'single':
            if not target:
                raise GameError('need_target')
            if isinstance(target, str) and target.startswith('g:'):
                tgt_guard = True
                target = target[2:]
            tgt_player = self.P(target)
            if not tgt_player.alive or tgt_player.id == pid:
                raise GameError('bad_target')
            if tgt_guard and not tgt_player.guardian:
                raise GameError('no_guardian')
        plus = list(plus or [])
        if plus:
            if typ != 'attack' or c['id'] == 'worldsplitter' or len(plus) > 2:
                raise GameError('bad_plus')
            for u in plus:
                if CARDS[p.card(u)['id']]['type'] != 'attackPlus':
                    raise GameError('bad_plus')
        # pay & spend
        if typ in ('magic', 'guardian', 'legendary', 'curse'):
            p.mp -= card['mpCost']
        self._spend(p, uid)
        plus_cards = [CARDS[self._spend(p, u)['id']] for u in plus]
        self._emit(t='play', p=pid, card=c['id'], plus=[x['id'] for x in plus_cards],
                   target=tgt_player.id if tgt_player else None, guard=tgt_guard)
        self._logline('play', p=pid, card=c['id'], target=tgt_player.id if tgt_player else None)
        getattr(self, '_do_' + typ)(p, card, plus_cards, tgt_player, tgt_guard, give)
        self._refill(p)
        self._after_action()

    def play_random(self, pid):
        p = self._my_main(pid)
        options = [c for c in p.hand if CARDS[c['id']]['type'] not in ('defense', 'attackPlus') and c['id'] not in REACTIONS
                   and (CARDS[c['id']]['type'] not in ('magic', 'guardian', 'legendary', 'curse') or p.mp >= CARDS[c['id']]['mpCost'])
                   and not (CARDS[c['id']]['type'] == 'magic' and p.has(MUTE))]
        self.rng.shuffle(options)
        foes = [q.id for q in self.living() if q.id != pid]
        for c in options:
            try:
                fog = p.status.pop(FOG)
                try:
                    self.play(pid, c['uid'], target=self.rng.choice(foes),
                              give=self.rng.choice([x['uid'] for x in p.hand if x['uid'] != c['uid']] or [None]))
                finally:
                    if p.alive and FOG not in p.status and fog['t'] > 0:
                        p.status[FOG] = fog
                return
            except GameError:
                continue
        self.pass_turn(pid)

    # --- per type ---
    def _weapon(self, p: Player, card, plus):
        el = card['element']
        bonus = 0
        for x in plus:
            bonus += x['power']
            if x['element'] != 'neutral':
                el = x['element']
        base = card['power']
        if card['id'] == 'the-last-grudge':
            base = 5 + (MAX_HP - p.hp) // 4
        dmg = base + bonus
        if p.guardian and p.guardian['id'] == 'sarsar-wolf':
            dmg += 2
        if p.hp <= 10:
            dmg += 2
        if p.has(WITHER):
            dmg -= p.status[WITHER]['v']
        return max(0, dmg), el

    def _do_attack(self, p, card, plus, tgt, guard, give):
        dmg, el = self._weapon(p, card, plus)
        flags = {
            'pierce': card['id'] == 'wallsunder',
            'steal': 1.0 if card['id'] == 'ghoulkiss' else (0.5 if any(x['id'] == 'hollowmark' for x in plus) else 0),
            'burn': card['id'] == 'cinderfang',
            'poison': any(x['id'] == 'basilisk-bile' for x in plus),
        }
        if any(x['id'] == 'leviathans-tear' for x in plus):
            self._heal(p, 2)
        hits = 2 if card['id'] in DOUBLE_STRIKE else 1
        targets = self._targets(p, card, tgt)
        for q in targets:
            if q.has(LEECH) and card['target'] == 'single':
                p.status[LEECH] = q.status.pop(LEECH)
                self._emit(t='leech_jump', frm=q.id, to=p.id)
            for i in range(hits):
                self.hits.append(dict(src=p.id, to=q.id, guard=guard, dmg=dmg, el=el, kind='attack', card=card['id'],
                                      area=card['target'] != 'single', flags=flags))

    def _targets(self, p, card, tgt):
        foes = [q for q in self.living() if q.id != p.id]
        if card['target'] == 'single':
            return [tgt]
        if card['target'] == 'chance':
            hit = [q for q in foes if self.rng.random() * 100 < card.get('chance', 50)]
            for q in foes:
                if q not in hit:
                    self._emit(t='miss', to=q.id, card=card['id'])
            return hit
        return foes

    def _do_magic(self, p, card, plus, tgt, guard, give):
        cid = card['id']
        if cid == 'lifewell-of-eridu':
            self._heal(p, 10)
        elif cid == 'shamal-breath':
            p.status.clear(); self._emit(t='cleanse', to=p.id)
        elif cid == 'trance-of-the-magi':
            p.mp = min(MAX_MP, p.mp + 6); self._emit(t='mp', to=p.id, amt=6)
        elif cid == 'dome-of-stars':
            p.dome = 3; self._emit(t='dome', to=p.id)
        elif cid == 'lantern-of-mercy':
            self._heal(p, 6); p.status.clear(); self._emit(t='cleanse', to=p.id)
        else:  # damage spells
            flags = {'steal': 1.0 if cid == 'wraith-feast' else 0}
            for q in self._targets(p, card, tgt):
                self.hits.append(dict(src=p.id, to=q.id, guard=guard, dmg=card['power'], el=card['element'], kind='magic',
                                      card=cid, area=card['target'] != 'single', flags=flags))

    def _do_curse(self, p, card, plus, tgt, guard, give):
        self.hits.append(dict(src=p.id, to=tgt.id, guard=False, dmg=0, el=card['element'], kind='curse', card=card['id'],
                              area=False, flags={}))

    def _do_gold(self, p, card, plus, tgt, guard, give):
        cid = card['id']
        if cid == 'caliphs-purse':
            p.gold += 10; self._emit(t='gold', to=p.id, amt=10)
        elif cid == 'the-fortieth-thief':
            amt = min(8, tgt.gold); tgt.gold -= amt; p.gold += amt
            self._emit(t='steal_gold', frm=tgt.id, to=p.id, amt=amt)
        elif cid == 'midnight-bazaar':
            if p.gold < 6 or not tgt.hand:
                raise GameError('cannot')
            p.gold -= 6; tgt.gold += 6
            c = self.rng.choice(tgt.hand); tgt.hand.remove(c); p.hand.append(c); self._refill(tgt)
            self._emit(t='take_card', frm=tgt.id, to=p.id)
        elif cid == 'silk-road-pact':
            mine = None
            if give:
                mine = next((c for c in p.hand if c['uid'] == give), None)
            if mine is None and p.hand:
                mine = self.rng.choice(p.hand)
            theirs = self.rng.choice(tgt.hand) if tgt.hand else None
            if mine and theirs:
                p.hand.remove(mine); tgt.hand.remove(theirs); p.hand.append(theirs); tgt.hand.append(mine)
            self._emit(t='swap', a=p.id, b=tgt.id)
        elif cid == 'tribute-to-the-throne':
            for q in self.living():
                if q.id != p.id:
                    amt = min(3, q.gold); q.gold -= amt; p.gold += amt
            self._emit(t='tribute', to=p.id)

    def _do_special(self, p, card, plus, tgt, guard, give):
        cid = card['id']
        if cid == 'nightfingers':
            if tgt.hand:
                c = self.rng.choice(tgt.hand); tgt.hand.remove(c); p.hand.append(c); self._refill(tgt)
            self._emit(t='take_card', frm=tgt.id, to=p.id)
        elif cid == 'fateweavers-bargain':
            if self._curse_immune(tgt):
                self._emit(t='blocked', to=tgt.id, card=cid)
            else:
                for s, v in p.status.items():
                    tgt.status[s] = v
                p.status.clear()
                self._emit(t='bargain', frm=p.id, to=tgt.id)

    def _do_guardian(self, p, card, plus, tgt, guard, give):
        p.guardian = {'id': card['id'], 'hp': GUARDIAN_HP, 't': GUARDIAN_TURNS}
        if card['id'] == 'watcher-of-the-ziggurat':
            p.status.clear()
        self._emit(t='guardian', to=p.id, card=card['id'])

    def _do_legendary(self, p, card, plus, tgt, guard, give):
        cid = card['id']
        if cid == 'the-black-sun':
            for q in self._targets(p, card, None):
                self.hits.append(dict(src=p.id, to=q.id, guard=False, dmg=card['power'], el='dark', kind='attack', card=cid,
                                      area=True, flags={'legendary': True}))
            return
        holders = [q.id for q in self.living() if q.id != p.id and q.cards_of('the-unmaking-seal')]
        self.seal = {'src': p.id, 'card': cid, 'waiting': holders}
        if not holders:
            self._resolve_legendary()

    def _resolve_legendary(self):
        s, self.seal = self.seal, None
        p = self.P(s['src'])
        if s['card'] == 'crown-of-gilgamesh':
            top = max(q.hp for q in self.living())
            p.hp = min(MAX_HP, max(p.hp, top))
            self._emit(t='crown', to=p.id)
        elif s['card'] == 'tablets-of-destiny':
            alive = self.living()
            hands = [q.hand for q in alive]
            for i, q in enumerate(alive):
                q.hand = hands[i - 1]
            p.gold += 10
            self._emit(t='tablets', to=p.id)

    def seal_respond(self, pid, uid=None):
        if self.phase != 'seal' or not self.seal or pid not in self.seal['waiting']:
            raise GameError('not_waiting')
        q = self.P(pid)
        if uid:
            c = q.card(uid)
            if c['id'] != 'the-unmaking-seal':
                raise GameError('bad_card')
            self._spend(q, uid); self._refill(q)
            self._emit(t='sealed', by=pid, card=self.seal['card'])
            self.seal = None
        else:
            self.seal['waiting'].remove(pid)
            if not self.seal['waiting']:
                self._resolve_legendary()
        self._after_action()

    # ---------- hit resolution ----------
    def _curse_immune(self, q):
        return bool(q.guardian and q.guardian['id'] == 'watcher-of-the-ziggurat')

    def _after_action(self):
        if self.phase == 'over':
            return
        if self.seal:
            self.phase = 'seal'
            return
        # auto-resolve hits that need no choice
        while self.hits:
            h = self.hits[0]
            q = self.P(h['to'])
            if not q.alive:
                self.hits.pop(0); continue
            if h['guard']:
                self.hits.pop(0); self._hit_guardian(h); continue
            if h['kind'] == 'curse' and self._curse_immune(q):
                self.hits.pop(0); self._emit(t='blocked', to=q.id, card=h['card']); continue
            self.phase = 'respond'
            return
        if self._deaths():
            return
        self.phase = 'main'
        cur = self.P(self.current)
        if cur.alive:
            self._end_turn(cur)
        else:
            self._advance()

    def pending_for(self, pid):
        if self.phase == 'respond' and self.hits and self.hits[0]['to'] == pid:
            return self.hits[0]
        return None

    def options(self, pid):
        """what the defender may use against the pending hit"""
        h = self.pending_for(pid)
        if not h:
            return None
        q = self.P(pid)
        single = not h['area']
        react, defs = [], []
        for c in q.hand:
            cid, card = c['id'], CARDS[c['id']]
            if cid == 'mirror-of-semiramis' and single and h['kind'] in ('attack', 'magic'):
                react.append(c['uid'])
            elif cid == 'ghostwalk' and single and h['kind'] == 'attack':
                react.append(c['uid'])
            elif cid == 'gilded-pardon' and single and h['kind'] in ('attack', 'magic') and q.gold >= 10:
                react.append(c['uid'])
            elif cid == 'answering-flame' and h['kind'] == 'attack' and not h['flags'].get('pierce'):
                react.append(c['uid'])
            elif cid == 'the-unmaking-seal' and (h['kind'] in ('magic', 'curse') or h['flags'].get('legendary')):
                react.append(c['uid'])
            elif card['type'] == 'defense' and self._can_block(card, h):
                defs.append(c['uid'])
        return {'react': react, 'defend': defs}

    def _can_block(self, card, h):
        if h['flags'].get('pierce'):
            return False
        if h['kind'] == 'curse':
            return 'curse' in card['blocks']
        if h['kind'] not in card['blocks']:
            return False
        if h['kind'] == 'attack' and h['el'] in ('light', 'dark'):
            return h['el'] in card['blocks']
        return True

    def block_value(self, q, card, h):
        v = card['power'] * mult(card['element'], h['el'])
        v = int(v)
        if q.guardian and q.guardian['id'] == 'lamassu-of-the-gate':
            v += 2
        return v

    def respond(self, pid, react=None, defend=()):
        h = self.pending_for(pid)
        if not h:
            raise GameError('nothing_pending')
        q, src = self.P(pid), self.P(h['src'])
        opts = self.options(pid)
        self.hits.pop(0)
        if react:
            if react not in opts['react']:
                raise GameError('bad_react')
            cid = self._spend(q, react)['id']
            self._refill(q)
            self._emit(t='react', by=pid, card=cid, vs=h['card'])
            if cid == 'mirror-of-semiramis':
                self._apply_hit(dict(h, to=src.id, src=pid, area=True), src, 0, reflected=True)
                self.hits = [x for x in self.hits if not (x['to'] == pid and x['card'] == h['card'])]
            elif cid == 'ghostwalk':
                self.hits = [x for x in self.hits if not (x['to'] == pid and x['card'] == h['card'])]
            elif cid == 'gilded-pardon':
                q.gold -= 10
                self.hits = [x for x in self.hits if not (x['to'] == pid and x['card'] == h['card'])]
            elif cid == 'the-unmaking-seal':
                self.hits = [x for x in self.hits if x['card'] != h['card']]  # cancels the whole spell
            elif cid == 'answering-flame':
                self._apply_hit(h, q, 3)
                self._damage(src, 5, src=pid, card=cid)
        else:
            defend = list(defend or [])[:2]
            total = 0
            used = []
            for u in defend:
                if u not in opts['defend']:
                    raise GameError('bad_defend')
            for u in defend:
                card = CARDS[self._spend(q, u)['id']]
                used.append(card['id'])
                if h['kind'] == 'curse':
                    total = 999
                else:
                    total += self.block_value(q, card, h)
            self._refill(q)
            if used:
                self._emit(t='defend', by=pid, cards=used, block=min(total, 999))
            if h['kind'] == 'curse':
                if total:
                    self._emit(t='blocked', to=pid, card=h['card'])
                else:
                    self._apply_curse(h, q)
            else:
                self._apply_hit(h, q, total)
        self._after_action()

    def _apply_curse(self, h, q):
        s, v, t = CURSE_STATUS[h['card']]
        cur = q.status.get(s)
        if not cur or cur['t'] < t or cur['v'] < v:
            q.status[s] = {'v': max(v, cur['v'] if cur else 0), 't': max(t, cur['t'] if cur else 0)}
        self._emit(t='curse', to=q.id, status=s, card=h['card'])

    def _apply_hit(self, h, q: Player, block, reflected=False):
        src = self.P(h['src'])
        through = max(0, h['dmg'] - block)
        if q.dome and through:
            through = max(0, through - 3)
        self._emit(t='hit', src=src.id, to=q.id, card=h['card'], el=h['el'], dmg=h['dmg'], block=block, through=through,
                   reflected=reflected)
        if through:
            self._damage(q, through, src=src.id, card=h['card'])
            f = h['flags']
            if f.get('steal'):
                self._heal(src, int(through * f['steal']))
            if f.get('burn') and not self._curse_immune(q):
                q.status[BURN] = {'v': 2, 't': 2}
            if f.get('poison') and not self._curse_immune(q):
                q.status[POISON] = {'v': 2, 't': max(3, q.status.get(POISON, {'t': 0})['t'])}

    def _hit_guardian(self, h):
        q = self.P(h['to'])
        if not q.guardian:
            return
        q.guardian['hp'] -= h['dmg']
        self._emit(t='hit', src=h['src'], to=q.id, guard=True, card=h['card'], el=h['el'], dmg=h['dmg'], block=0, through=h['dmg'])
        if q.guardian['hp'] <= 0:
            self._emit(t='guardian_broken', to=q.id)
            q.guardian = None

    # ---------- timeouts ----------
    def timeout(self):
        if self.phase == 'main':
            p = self.P(self.current)
            self._logline('timeout', p=p.id)
            self._end_turn(p)
        elif self.phase == 'respond':
            self.respond(self.hits[0]['to'])
        elif self.phase == 'seal':
            for pid in list(self.seal['waiting']):
                if self.phase == 'seal':
                    self.seal_respond(pid)

    def waiting_on(self):
        if self.phase == 'main':
            return [self.current]
        if self.phase == 'respond' and self.hits:
            return [self.hits[0]['to']]
        if self.phase == 'seal' and self.seal:
            return list(self.seal['waiting'])
        return []

    # ---------- views ----------
    def view_for(self, pid):
        me = None
        out = []
        for p in self.players:
            d = {'id': p.id, 'name': p.name, 'seat': p.seat, 'hp': p.hp, 'mp': p.mp, 'gold': p.gold,
                 'alive': p.alive, 'connected': p.connected, 'hand': len(p.hand),
                 'status': {k: v['t'] for k, v in p.status.items()}, 'guardian': p.guardian, 'dome': p.dome}
            out.append(d)
            if p.id == pid:
                me = p
        view = {'round': self.round, 'collapseAt': self.collapse_at, 'collapse': self.collapse_on(), 'phase': self.phase,
                'current': self.current, 'order': self.order, 'players': out, 'waiting': self.waiting_on(),
                'winners': self.winners, 'log': self.log[-12:]}
        if me:
            fog = me.has(FOG)
            view['me'] = {'hand': [] if fog else me.hand, 'fog': fog, 'bought': me.bought, 'sold': me.sold}
            pend = self.pending_for(pid)
            if pend:
                view['pending'] = {k: pend[k] for k in ('src', 'card', 'dmg', 'el', 'kind', 'area', 'guard')}
                view['pending']['flags'] = pend['flags']
                view['options'] = self.options(pid)
                hand_cards = {c['uid']: c['id'] for c in me.hand}
                view['optionCards'] = {u: hand_cards[u] for u in view['options']['react'] + view['options']['defend']}
                view['blockValues'] = {u: self.block_value(me, CARDS[hand_cards[u]], pend) for u in view['options']['defend']}
                view['dome'] = me.dome
            if self.phase == 'seal' and self.seal and pid in self.seal['waiting']:
                view['seal'] = {'src': self.seal['src'], 'card': self.seal['card'],
                                'uids': [c['uid'] for c in me.cards_of('the-unmaking-seal')]}
        return view
