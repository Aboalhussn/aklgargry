"""Random-bot stress test: plays many full games through the public engine API."""
import random, sys
from engine import Game, CARDS, GameError, REACTIONS

def bot_turn(g, rng):
    pid = g.current
    p = g.P(pid)
    v = g.view_for(pid)
    if rng.random() < 0.2 and p.gold >= 8 and not p.bought:
        try: g.buy(pid)
        except GameError: pass
    hand = v['me']['hand']
    foes = [q for q in g.living() if q.id != pid]
    if v['me']['fog']:
        return g.play_random(pid)
    rng.shuffle(hand)
    for c in hand:
        card = CARDS[c['id']]
        if card['type'] in ('defense', 'attackPlus') or c['id'] in REACTIONS:
            continue
        plus = [x['uid'] for x in hand if CARDS[x['id']]['type'] == 'attackPlus'][:rng.randint(0, 2)] if card['type'] == 'attack' else []
        tgt = rng.choice(foes).id
        if rng.random() < 0.1 and g.P(tgt).guardian: tgt = 'g:' + tgt
        try:
            return g.play(pid, c['uid'], plus=plus, target=tgt, give=rng.choice(hand)['uid'])
        except GameError:
            continue
    if not p.sold and p.hand:
        g.sell(pid, p.hand[0]['uid']); return
    g.pass_turn(pid)

def bot_respond(g, rng):
    pid = g.waiting_on()[0]
    o = g.options(pid)
    if o['react'] and rng.random() < 0.5:
        return g.respond(pid, react=rng.choice(o['react']))
    return g.respond(pid, defend=rng.sample(o['defend'], min(len(o['defend']), rng.randint(0, 2))))

def run(n_games=300, seed=1):
    rng = random.Random(seed); rounds = []
    for gi in range(n_games):
        n = rng.randint(2, 6)
        g = Game([(f'p{i}', f'P{i}') for i in range(n)], seed=gi)
        steps = 0
        while g.phase != 'over':
            steps += 1
            if steps > 5000: raise SystemExit(f'stuck game {gi} phase {g.phase}')
            if rng.random() < 0.03:
                g.timeout(); continue
            if g.phase == 'main': bot_turn(g, rng)
            elif g.phase == 'respond': bot_respond(g, rng)
            elif g.phase == 'seal':
                pid = g.seal['waiting'][0]; uids = g.view_for(pid)['seal']['uids']
                g.seal_respond(pid, uids[0] if uids and rng.random() < .5 else None)
            for q in g.players:
                assert 0 <= q.hp <= 40 and q.mp <= 20 and q.gold >= 0, (q.hp, q.mp, q.gold)
                if q.alive: assert len(q.hand) <= 12, len(q.hand)
            g.fx.clear()
        rounds.append(g.round)
    print('games', n_games, 'avg rounds', sum(rounds)/len(rounds), 'max', max(rounds))

if __name__ == '__main__':
    run(int(sys.argv[1]) if len(sys.argv) > 1 else 300)
