"""Realtime server: private rooms by code, authoritative game, reconnect by token.

Run:  python app.py            (dev, port 5000)
Prod: gunicorn -k gthread -w 1 --threads 50 app:app
"""
import os
import random
import secrets
import sqlite3
import string
import threading
import time

from flask import Flask, send_from_directory
from flask_socketio import SocketIO, emit, join_room

from engine import Game, GameError

DIST = os.path.join(os.path.dirname(__file__), '..', 'client', 'dist')
DB = os.environ.get('KK_DB', os.path.join(os.path.dirname(__file__), 'rooms.db'))
TIMERS = {'main': 35, 'respond': 15, 'seal': 10}

app = Flask(__name__, static_folder=None)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', secrets.token_hex(16))
sio = SocketIO(app, cors_allowed_origins='*', async_mode='threading')
LOCK = threading.RLock()


# ---------------- persistence (rooms + seats, so players can reconnect) ----------------
def db():
    c = sqlite3.connect(DB)
    c.execute('create table if not exists rooms(code text primary key, created real)')
    c.execute('create table if not exists seats(token text primary key, code text, pid text, name text, joined real)')
    return c


class Room:
    def __init__(self, code):
        self.code = code
        self.members = []          # [{pid, token, name, connected, sid}]
        self.host = None
        self.game: Game | None = None
        self.version = 0
        self.deadline = None
        self.chat = []

    def member(self, **kw):
        for m in self.members:
            if all(m.get(k) == v for k, v in kw.items()):
                return m
        return None


ROOMS: dict[str, Room] = {}
SID: dict[str, tuple[str, str]] = {}  # sid -> (code, pid)


def new_code():
    while True:
        code = ''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(5))
        if code not in ROOMS:
            return code


def lobby_payload(r: Room):
    return {'code': r.code, 'host': r.host, 'started': r.game is not None,
            'players': [{'id': m['pid'], 'name': m['name'], 'connected': m['connected']} for m in r.members]}


def push(r: Room, fx=None):
    """send lobby/state/fx to everyone in the room"""
    sio.emit('lobby', lobby_payload(r), to=r.code)
    if r.game:
        fx = fx if fx is not None else []
        for m in r.members:
            if m['sid'] and m['connected']:
                v = r.game.view_for(m['pid'])
                v['deadline'] = r.deadline
                v['now'] = time.time()
                sio.emit('state', {'view': v, 'fx': fx}, to=m['sid'])


def schedule(r: Room):
    r.version += 1
    g = r.game
    if not g or g.phase == 'over':
        r.deadline = None
        return
    secs = TIMERS.get(g.phase, 30)
    r.deadline = time.time() + secs
    ver = r.version

    def fire():
        time.sleep(secs + 0.3)
        with LOCK:
            if r.version != ver or not r.game or r.game.phase == 'over':
                return
            try:
                r.game.timeout()
            except GameError:
                pass
            fx = r.game.fx[:]; r.game.fx.clear()
            schedule(r)
            push(r, fx)
    sio.start_background_task(fire)


def err(code):
    emit('fail', {'code': code})


# ---------------- socket events ----------------
@sio.on('create')
def on_create(data):
    name = (data or {}).get('name', '').strip()[:18] or 'Player'
    with LOCK:
        r = Room(new_code())
        ROOMS[r.code] = r
        with db() as c:
            c.execute('insert into rooms values(?,?)', (r.code, time.time()))
        _seat(r, name, None)


@sio.on('join')
def on_join(data):
    data = data or {}
    code = (data.get('code') or '').strip().upper()
    name = (data.get('name') or '').strip()[:18] or 'Player'
    token = data.get('token')
    with LOCK:
        r = ROOMS.get(code)
        if not r:
            return err('no_room')
        m = r.member(token=token) if token else None
        if not m and r.game:
            return err('started')
        if not m and len(r.members) >= 6:
            return err('full')
        _seat(r, name, m)


def _seat(r: Room, name, m):
    from flask import request
    if m is None:
        m = {'pid': secrets.token_hex(4), 'token': secrets.token_urlsafe(16), 'name': name, 'connected': True, 'sid': request.sid}
        r.members.append(m)
        with db() as c:
            c.execute('insert into seats values(?,?,?,?,?)', (m['token'], r.code, m['pid'], name, time.time()))
    m['sid'], m['connected'] = request.sid, True
    if not r.host:
        r.host = m['pid']
    SID[request.sid] = (r.code, m['pid'])
    join_room(r.code)
    if r.game:
        try:
            r.game.P(m['pid']).connected = True
        except GameError:
            pass
    emit('joined', {'code': r.code, 'token': m['token'], 'you': m['pid'], 'chat': r.chat[-30:]})
    push(r)


@sio.on('start')
def on_start(_=None):
    with LOCK:
        r, pid = _ctx()
        if not r:
            return
        if pid != r.host:
            return err('not_host')
        if r.game and r.game.phase != 'over':
            return err('started')
        live = [m for m in r.members if m['connected']]
        if len(live) < 2:
            return err('need_two')
        r.members = live
        r.game = Game([(m['pid'], m['name']) for m in live])
        fx = r.game.fx[:]; r.game.fx.clear()
        schedule(r)
        push(r, fx)


@sio.on('act')
def on_act(data):
    data = data or {}
    with LOCK:
        r, pid = _ctx()
        if not r or not r.game:
            return
        g = r.game
        op = data.get('op')
        try:
            if op == 'play':
                g.play(pid, data.get('uid'), plus=data.get('plus') or [], target=data.get('target'), give=data.get('give'))
            elif op == 'random':
                g.play_random(pid)
            elif op == 'buy':
                g.buy(pid)
            elif op == 'sell':
                g.sell(pid, data.get('uid'))
            elif op == 'pass':
                g.pass_turn(pid)
            elif op == 'respond':
                g.respond(pid, react=data.get('react'), defend=data.get('defend') or [])
            elif op == 'seal':
                g.seal_respond(pid, data.get('uid'))
            else:
                return err('bad_op')
        except GameError as e:
            return err(str(e))
        fx = g.fx[:]; g.fx.clear()
        if op in ('buy', 'sell'):
            push(r, fx)  # free actions keep the same deadline
        else:
            schedule(r)
            push(r, fx)


@sio.on('chat')
def on_chat(data):
    text = ((data or {}).get('text') or '').strip()[:140]
    if not text:
        return
    with LOCK:
        r, pid = _ctx()
        if not r:
            return
        m = r.member(pid=pid)
        msg = {'id': secrets.token_hex(3), 'from': pid, 'name': m['name'], 'text': text, 'emote': bool((data or {}).get('emote')),
               't': time.time()}
        r.chat.append(msg); r.chat = r.chat[-60:]
        sio.emit('chat', msg, to=r.code)


@sio.on('leave')
def on_leave(_=None):
    with LOCK:
        _drop(leaving=True)


@sio.on('disconnect')
def on_disconnect(*_):
    with LOCK:
        _drop(leaving=False)


def _drop(leaving):
    from flask import request
    code_pid = SID.pop(request.sid, None)
    if not code_pid:
        return
    r = ROOMS.get(code_pid[0])
    if not r:
        return
    m = r.member(pid=code_pid[1])
    if not m or m['sid'] != request.sid:
        return
    m['connected'] = False
    m['sid'] = None
    if r.game:
        try:
            r.game.P(m['pid']).connected = False
        except GameError:
            pass
    elif leaving:
        r.members.remove(m)
    if r.host == m['pid']:
        nxt = next((x for x in r.members if x['connected']), None)
        r.host = nxt['pid'] if nxt else r.host
    if not any(x['connected'] for x in r.members) and (not r.game or r.game.phase == 'over'):
        ROOMS.pop(r.code, None)
        return
    push(r)


def _ctx():
    from flask import request
    code_pid = SID.get(request.sid)
    if not code_pid:
        err('no_room')
        return None, None
    return ROOMS.get(code_pid[0]), code_pid[1]


# ---------------- http ----------------
@app.get('/health')
def health():
    return {'ok': True, 'rooms': len(ROOMS)}


@app.get('/')
@app.get('/<path:path>')
def static_files(path='index.html'):
    full = os.path.join(DIST, path)
    if os.path.isfile(full):
        return send_from_directory(DIST, path)
    if os.path.isfile(os.path.join(DIST, 'index.html')):
        return send_from_directory(DIST, 'index.html')
    return 'Client not built. Run: cd client && npm run build', 200


if __name__ == '__main__':
    sio.run(app, host='0.0.0.0', port=int(os.environ.get('PORT', 5000)), allow_unsafe_werkzeug=True)
