#!/usr/bin/env python3
"""Balance sanity-check simulator for «اكل كركري حبيبي».

Random-ish AI, N players, reads cards.json next to this file.
Usage: python3 sim.py [games] [players] [seed]
"""
import json, os, random, sys, statistics
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
CARDS = json.load(open(os.path.join(HERE, "cards.json"), encoding="utf-8"))
BY_ID = {c["id"]: c for c in CARDS}

# ---- tunables (keep in sync with rules.md) ----
START_HP, MAX_HP = 40, 40
START_MP, MAX_MP, MP_REGEN = 10, 20, 1
START_GOLD = 20
HAND, MAX_HAND = 8, 10
MAX_ATTACK_PLUS = 2
MAX_DEFENSE_CARDS = int(os.environ.get("KK_DEF", 2))
SD_TURN_BUDGET = int(os.environ.get("KK_SD", 36))   # Collapse starts after ~this many total turns
MP_REGEN = int(os.environ.get("KK_MPR", MP_REGEN))
START_HP = MAX_HP = int(os.environ.get("KK_HP", START_HP))


def sd_round(n):
    """first round of the Collapse (sudden death): ceil(budget / players)"""
    return -(-SD_TURN_BUDGET // n)
MERCHANT_BUY = 8                 # gold for a random card from the merchant
GUARDIAN_HP = 8
LAST_STAND_HP = int(os.environ.get("KK_LS", 10))      # at or below this HP ...
LAST_STAND_BONUS = 2                                   # ... your attacks deal +2
COMEBACK_MULT = {"common": 1.0, "rare": 1.5, "epic": 2.0, "legendary": 2.0}

DOUBLE_STRIKE = ("the-drowned-twins", "sirocco-fangs")

BEATS = {"water": "fire", "fire": "wind", "wind": "earth", "earth": "water",
         "light": "dark", "dark": "light"}


def mult(def_el, atk_el):
    if BEATS.get(def_el) == atk_el:
        return 2.0
    if BEATS.get(atk_el) == def_el:
        return 0.5
    return 1.0


class P:
    def __init__(s, i):
        s.i = i; s.hp = START_HP; s.mp = START_MP; s.gold = START_GOLD
        s.hand = []; s.st = {}; s.guard = None; s.shield = 0; s.shield_t = 0
        s.dmg_dealt = 0

    @property
    def alive(s):
        return s.hp > 0


class Game:
    def __init__(s, n, rng):
        s.rng = rng; s.ps = [P(i) for i in range(n)]; s.round = 0; s.sd = sd_round(n)
        for p in s.ps:
            for _ in range(HAND):
                p.hand.append(s.draw(p))

    # -- drawing with comeback rule --
    def draw(s, p):
        alive = [q for q in s.ps if q.alive]
        low = bool(alive) and p.hp == min(q.hp for q in alive) and p.hp < max(q.hp for q in alive)
        ws = [c["weight"] * (COMEBACK_MULT[c["rarity"]] if low else 1) for c in CARDS]
        return s.rng.choices(CARDS, ws)[0]

    def use(s, p, card):
        if card in p.hand:
            p.hand.remove(card)
        if len(p.hand) < HAND:
            p.hand.append(s.draw(p))

    def opp(s, p):
        return [q for q in s.ps if q.alive and q is not p]

    def heal(s, p, n):
        if s.round >= s.sd:
            n //= 2
        p.hp = min(MAX_HP, p.hp + n)

    def take(s, p, n):
        if n <= 0 or not p.alive:
            return 0
        p.hp -= n
        return n

    # -- reactions available to a target --
    def find(s, p, pred):
        for c in p.hand:
            if pred(c):
                return c
        return None

    def nullify(s, caster, targets):
        """any opponent may nullify a legendary; returns True if cancelled"""
        for q in targets:
            c = s.find(q, lambda c: c["id"] == "the-unmaking-seal")
            if c:
                s.use(q, c); return True
        return False

    # -- hit resolution --
    def hit(s, a, t, dmg, el, kind, area=False, pierce=False, on_hit=None, steal=0.0):
        if not t.alive or dmg <= 0:
            return 0
        # clinging shadow jumps to the attacker
        if kind == "attack" and "cling" in t.st and "cling" not in a.st:
            a.st["cling"] = t.st.pop("cling")
        if not area:
            if dmg >= 6:
                m = s.find(t, lambda c: c["id"] == "mirror-of-semiramis")
                if m:
                    s.use(t, m); s.take(a, dmg); return 0
            if kind == "attack" and dmg >= 5:
                d = s.find(t, lambda c: c["id"] == "ghostwalk")
                if d:
                    s.use(t, d); return 0
            if kind == "magic" and dmg >= 7:
                d = s.find(t, lambda c: c["id"] == "the-unmaking-seal")
                if d:
                    s.use(t, d); return 0
            if dmg >= 9 and t.gold >= 10:
                b = s.find(t, lambda c: c["id"] == "gilded-pardon")
                if b:
                    s.use(t, b); t.gold -= 10; return 0
        block = 0
        if not pierce:
            cands = []
            for c in t.hand:
                if c["type"] not in ("defense", "special") or kind not in c["blocks"]:
                    continue
                if c["id"] in ("mirror-of-semiramis", "ghostwalk", "gilded-pardon"):
                    continue
                if el in ("light", "dark") and el not in c["blocks"]:
                    continue
                v = int(c["power"] * mult(c["element"], el))
                if t.guard and t.guard[0] == "lamassu-of-the-gate":
                    v += 2
                cands.append((v, c))
            cands.sort(key=lambda x: -x[0])
            used = 0
            for v, c in cands:
                if block >= dmg or used >= MAX_DEFENSE_CARDS:
                    break
                block += v; used += 1; s.use(t, c)
                if c["id"] == "answering-flame":
                    s.take(a, 5)
        through = max(0, dmg - block)
        if t.shield_t > 0:
            through = max(0, through - t.shield)
        got = s.take(t, through)
        a.dmg_dealt += got
        if got and steal:
            s.heal(a, int(got * steal))
        if got and on_hit:
            on_hit(t)
        return got

    def curse(s, a, t, key, turns, val=0):
        if not t.alive:
            return
        if t.guard and t.guard[0] == "watcher-of-the-ziggurat":
            return
        w = s.find(t, lambda c: "curse" in c["blocks"])
        if w:
            s.use(t, w); return
        t.st[key] = [turns, val]

    # -- turn --
    def start_turn(s, p):
        if s.round >= s.sd:                      # Collapse ticks at the start of each own turn
            s.take(p, s.round - s.sd + 1)
            if not p.alive:
                return
        for k in ("poison", "burn", "cling"):
            if k in p.st:
                s.take(p, p.st[k][1])
        if "doom" in p.st and p.st["doom"][0] <= 1:
            p.hp = 0
        if p.guard and p.guard[0] == "anqa-the-ashborn":
            s.heal(p, 3)
        p.mp = min(MAX_MP, p.mp + MP_REGEN)

    def end_turn(s, p):
        for k in list(p.st):
            p.st[k][0] -= 1
            if p.st[k][0] <= 0:
                del p.st[k]
        if p.guard:
            p.guard[1] -= 1
            if p.guard[1] <= 0:
                p.guard = None
        if p.shield_t:
            p.shield_t -= 1

    def pick_target(s, p):
        """random-ish: 40% finish the weakest, 30% gang the leader, 30% random (ties random)"""
        o = s.opp(p)[:]
        s.rng.shuffle(o)
        r = s.rng.random()
        if r < 0.40:
            return min(o, key=lambda q: q.hp)
        if r < 0.70:
            return max(o, key=lambda q: q.hp)
        return s.rng.choice(o)

    def can_play(s, p, c):
        if c["type"] in ("defense", "attackPlus"):
            return False
        if c["id"] in ("mirror-of-semiramis", "ghostwalk", "the-unmaking-seal",
                       "answering-flame", "gilded-pardon"):
            return False
        if c["mpCost"] > p.mp:
            return False
        if "silence" in p.st and c["type"] == "magic":
            return False
        return True

    def choose(s, p):
        playable = [c for c in p.hand if s.can_play(p, c)]
        if not playable:
            return None
        if "fog" in p.st:
            return s.rng.choice(playable)
        ids = {c["id"]: c for c in playable}
        if "doom" in p.st:
            for k in ("shamal-breath", "lantern-of-mercy", "fateweavers-bargain"):
                if k in ids:
                    return ids[k]
        if p.hp <= 18:
            for k in ("lifewell-of-eridu", "lantern-of-mercy", "crown-of-gilgamesh"):
                if k in ids:
                    return ids[k]
        if len(p.st) >= 2 and "shamal-breath" in ids:
            return ids["shamal-breath"]
        for c in playable:
            if c["type"] == "legendary" and c["id"] != "crown-of-gilgamesh":
                return c
        if s.rng.random() < 0.15:          # random-ish: sometimes play anything
            return s.rng.choice(playable)
        atks = [c for c in playable if c["type"] == "attack"]
        dmgm = [c for c in playable if c["type"] == "magic" and c["target"] != "self"]
        if atks or dmgm:
            best = max(atks + dmgm, key=lambda c: c["power"] * (2 if c["target"] in ("all",) else 1)
                       + (c["power"] if c["id"] in DOUBLE_STRIKE else 0))
            return best
        order = ["guardian", "curse", "gold", "special", "magic", "legendary"]
        playable.sort(key=lambda c: order.index(c["type"]) if c["type"] in order else 9)
        return playable[0]

    def turn(s, p):
        s.start_turn(p)
        if not p.alive:
            return
        if "freeze" in p.st:
            s.end_turn(p); return
        # free action: merchant buy
        if p.gold >= MERCHANT_BUY + 4 and len(p.hand) < MAX_HAND:
            p.gold -= MERCHANT_BUY; p.hand.append(s.draw(p))
        c = s.choose(p)
        if c is None:
            # sell weakest card for gold and pass
            if p.hand:
                w = min(p.hand, key=lambda x: x["goldPrice"]); p.gold += w["goldPrice"]; s.use(p, w)
            s.end_turn(p); return
        s.play(p, c)
        s.end_turn(p)

    def play(s, p, c):
        p.mp -= c["mpCost"]
        s.use(p, c)
        t, cid, el = c["type"], c["id"], c["element"]
        weak = 3 if "weak" in p.st else 0
        wolf = 2 if (p.guard and p.guard[0] == "sarsar-wolf") else 0
        if p.hp <= LAST_STAND_HP:                # comeback: Last Stand
            wolf += LAST_STAND_BONUS
        if t == "attack":
            dmg, steal, pierce, on = c["power"], 0.0, cid == "wallsunder", None
            if cid == "the-last-grudge":
                dmg += (MAX_HP - p.hp) // 4
            if cid == "ghoulkiss":
                steal = 1.0
            if cid == "cinderfang":
                on = lambda q: q.st.__setitem__("burn", [2, 2])
            if cid != "worldsplitter":
                plus = [x for x in p.hand if x["type"] == "attackPlus"][:MAX_ATTACK_PLUS]
                for x in plus:
                    s.use(p, x); dmg += x["power"]
                    if x["element"] != "neutral":
                        el = x["element"]
                    if x["id"] == "leviathans-tear":
                        s.heal(p, 2)
                    if x["id"] == "hollowmark":
                        steal = max(steal, 0.5)
                    if x["id"] == "basilisk-bile":
                        on = lambda q: q.st.__setitem__("poison", [3, 2])
            dmg = max(0, dmg + wolf - weak)
            strikes = 2 if cid in DOUBLE_STRIKE else 1
            if c["target"] == "single":
                tg = s.pick_target(p)
                for _ in range(strikes):
                    s.hit(p, tg, dmg, el, "attack", pierce=pierce, on_hit=on, steal=steal)
            elif c["target"] == "all":
                for q in s.opp(p):
                    s.hit(p, q, dmg, el, "attack", area=True, on_hit=on)
            elif c["target"] == "chance":
                for q in s.opp(p):
                    if s.rng.random() * 100 < c.get("chance", 50):
                        s.hit(p, q, dmg, el, "attack", area=True)
        elif t == "magic":
            if cid in ("lifewell-of-eridu",):
                s.heal(p, c["power"])
            elif cid == "lantern-of-mercy":
                s.heal(p, c["power"]); p.st.clear()
            elif cid == "shamal-breath":
                p.st.clear()
            elif cid == "trance-of-the-magi":
                p.mp = min(MAX_MP, p.mp + c["power"])
            elif cid == "dome-of-stars":
                p.shield, p.shield_t = c["power"], c["duration"]
            elif c["target"] == "all":
                for q in s.opp(p):
                    s.hit(p, q, c["power"], el, "magic", area=True)
            else:
                s.hit(p, s.pick_target(p), c["power"], el, "magic",
                      steal=1.0 if cid == "wraith-feast" else 0.0)
        elif t == "curse":
            tg = s.pick_target(p)
            m = {"blackasp-venom": ("poison", 4, 2), "haboobs-veil": ("fog", 2, 0),
                 "rimechains": ("freeze", 1, 0), "witherhex": ("weak", 3, 3),
                 "hellbrand": ("burn", 2, 3), "shadowleech": ("cling", 6, 2),
                 "the-final-hourglass": ("doom", 5, 0), "mutebind": ("silence", 2, 0)}[cid]
            s.curse(p, tg, *m)
        elif t == "gold":
            tg = s.pick_target(p)
            if cid == "caliphs-purse":
                p.gold += 10
            elif cid == "the-fortieth-thief":
                x = min(8, tg.gold); tg.gold -= x; p.gold += x
            elif cid == "tribute-to-the-throne":
                for q in s.opp(p):
                    x = min(3, q.gold); q.gold -= x; p.gold += x
            elif cid == "midnight-bazaar" and p.gold >= 6 and tg.hand:
                p.gold -= 6; tg.gold += 6
                x = s.rng.choice(tg.hand); s.use(tg, x)
                if len(p.hand) < MAX_HAND: p.hand.append(x)
            elif cid == "silk-road-pact" and tg.hand and p.hand:
                mine = min(p.hand, key=lambda x: x["goldPrice"]); theirs = s.rng.choice(tg.hand)
                p.hand.remove(mine); tg.hand.remove(theirs); p.hand.append(theirs); tg.hand.append(mine)
        elif t == "special":
            tg = s.pick_target(p)
            if cid == "nightfingers" and tg.hand:
                x = s.rng.choice(tg.hand); s.use(tg, x)
                if len(p.hand) < MAX_HAND: p.hand.append(x)
            elif cid == "fateweavers-bargain" and p.st:
                w = s.find(tg, lambda c: "curse" in c["blocks"])
                if w: s.use(tg, w)
                else:
                    tg.st.update(p.st)
                p.st = {}
        elif t == "guardian":
            p.guard = [cid, c["duration"]]
            if cid == "watcher-of-the-ziggurat":
                p.st.clear()
        elif t == "legendary":
            if s.nullify(p, s.opp(p)):
                return
            if cid == "the-black-sun":
                for q in s.opp(p):
                    s.hit(p, q, c["power"], "dark", "attack", area=True)
            elif cid == "crown-of-gilgamesh":
                p.hp = max(p.hp, min(MAX_HP, max(q.hp for q in s.ps if q.alive)))
            elif cid == "tablets-of-destiny":
                al = [q for q in s.ps if q.alive]
                hands = [q.hand for q in al]
                for k, q in enumerate(al):
                    q.hand = hands[k - 1]
                p.gold += 10

    def run(s, max_rounds=60):
        lead_after5 = None
        while s.round < max_rounds:
            s.round += 1
            k = (s.round - 1) % len(s.ps)          # first-player token rotates each round
            for p in s.ps[k:] + s.ps[:k]:
                if p.alive and len([q for q in s.ps if q.alive]) > 1:
                    s.turn(p)
            alive = [q for q in s.ps if q.alive]
            if s.round == max(2, s.sd // 2) and len(alive) > 1:
                hs = sorted(alive, key=lambda q: -q.hp)
                if hs[0].hp > hs[1].hp:
                    lead_after5 = hs[0].i
            if len(alive) <= 1:
                return s.round, (alive[0].i if alive else None), lead_after5
        alive = [q for q in s.ps if q.alive]
        return s.round, None, lead_after5


def main():
    games = int(sys.argv[1]) if len(sys.argv) > 1 else 200
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 7
    rng = random.Random(seed)
    lens, wins, lead_hits, lead_cnt, draws, first_mover = [], Counter(), 0, 0, 0, 0
    for _ in range(games):
        g = Game(n, rng)
        r, w, lead = g.run()
        lens.append(r)
        if w is None:
            draws += 1
        else:
            wins[w] += 1
        if lead is not None:
            lead_cnt += 1
            lead_hits += (lead == w)
    print(f"games={games} players={n} HP={START_HP} MPregen={MP_REGEN} collapse_round={sd_round(n)}")
    print(f"avg rounds={statistics.mean(lens):.2f}  median={statistics.median(lens)}  "
          f"min={min(lens)} max={max(lens)}  >25 rounds={sum(l > 25 for l in lens)}")
    print(f"ended before collapse={sum(l < sd_round(n) for l in lens)/games:.0%}")
    print(f"draws (all ascended same round)={draws}")
    print(f"win share by seat={dict(sorted(wins.items()))}")
    if lead_cnt:
        print(f"HP leader at mid-game (round collapse//2) won {lead_hits}/{lead_cnt} = {lead_hits/lead_cnt:.0%} "
              f"(fair baseline {1/n:.0%})")


if __name__ == "__main__":
    main()
