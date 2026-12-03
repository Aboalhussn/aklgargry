"""Spins up 3 socket clients against a running server and plays a full match."""
import random, threading, time, sys
import socketio
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5055'
rng = random.Random(4)
CARDS = None
import json; CARDS = {c['id']: c for c in json.load(open('../data/cards.json'))}
REACT = {'mirror-of-semiramis','ghostwalk','the-unmaking-seal','answering-flame','gilded-pardon'}
done = threading.Event(); code_box = {}
class Bot:
    def __init__(self, name, host=False):
        self.name, self.host = name, host
        self.s = socketio.Client(reconnection=False); self.view = None; self.me = None; self.lock = threading.Lock()
        self.s.on('joined', self.joined); self.s.on('state', self.state); self.s.on('fail', lambda d: None)
        self.s.on('lobby', self.lobby); self.fx = 0
    def joined(self, d): self.me = d['you']; code_box.setdefault('code', d['code'])
    def lobby(self, d):
        if self.host and len(d['players']) == 3 and not d['started'] and not getattr(self, 'started', False):
            self.started = True; self.s.emit('start')
    def state(self, d):
        self.view = d['view']; self.fx += len(d['fx'])
        if self.view['phase'] == 'over': done.set(); return
        threading.Thread(target=self.act, daemon=True).start()
    def act(self):
        time.sleep(0.02)
        v = self.view
        if not v or self.me not in v['waiting']: return
        if v.get('pending'):
            o = v['options']
            if o['react'] and rng.random() < .4: return self.s.emit('act', {'op':'respond','react': o['react'][0]})
            return self.s.emit('act', {'op':'respond','defend': o['defend'][:2]})
        if v.get('seal'): return self.s.emit('act', {'op':'seal'})
        if v['phase'] == 'main' and v['current'] == self.me:
            if v['me']['fog']: return self.s.emit('act', {'op':'random'})
            foes = [p['id'] for p in v['players'] if p['alive'] and p['id'] != self.me]
            for c in rng.sample(v['me']['hand'], len(v['me']['hand'])):
                t = CARDS[c['id']]['type']
                if t in ('defense','attackPlus') or c['id'] in REACT: continue
                me = next(p for p in v['players'] if p['id']==self.me)
                if CARDS[c['id']]['mpCost'] > me['mp']: continue
                return self.s.emit('act', {'op':'play','uid':c['uid'],'target':rng.choice(foes)})
            return self.s.emit('act', {'op':'pass'})
bots = [Bot('Host', True), Bot('B'), Bot('C')]
bots[0].s.connect(URL); bots[0].s.emit('create', {'name':'Host'})
for _ in range(50):
    if 'code' in code_box: break
    time.sleep(.1)
for b in bots[1:]:
    b.s.connect(URL); b.s.emit('join', {'code': code_box['code'], 'name': b.name})
ok = done.wait(120)
v = bots[0].view
print('finished' if ok else 'TIMEOUT', 'round', v and v['round'], 'winners', v and v['winners'], 'fx', bots[0].fx)
# reconnect test
for b in bots: b.s.disconnect()
