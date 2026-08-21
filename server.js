const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const TICK_MS = 50;
const DT = TICK_MS / 1000;
const ISLAND_RADIUS = 12;
const CROWN_RADIUS = 2.2;
const PLAYER_RADIUS = 0.55;
const SPEED = 8.5;
const DASH_SPEED = 24;
const DASH_DURATION = 0.32;
const DASH_COOLDOWN = 1.2;
const DASH_KNOCKBACK = 16;
const DASH_HIT_SCALE = 1.15;
const BUMP_KNOCKBACK = 3.5;
const FRICTION = 7;
const MATCH_SECONDS = 180;
const COUNTDOWN_SECONDS = 3;
const SCORE_INTERVAL = 0.25;
const FALL_STUN = 1;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const ROTATE_PLAYING = (18 * Math.PI) / 180;
const ROTATE_IDLE = (5 * Math.PI) / 180;
const ITEM_TYPES = ['cerveja', 'cigarro', 'cachaca', 'rolha'];
const ITEM_MAX = 2;
const ITEM_SPAWN_EVERY = 8;
const ITEM_PICK_RADIUS = PLAYER_RADIUS + 0.45;
const BUFF_DURATION = 6;
const BEER_SPEED = 1.4;
const SMOKE_RADIUS = 3.2;
const SMOKE_SLOW = 0.5;
const DRUNK_DURATION = 3;
const CORK_SPEED = 28;
const CORK_RADIUS = 0.8;
const CORK_KNOCKBACK = DASH_KNOCKBACK * 3.25;
const CORK_COOLDOWN = 0.8;
const CORK_LIFE = 1.1;
const COLORS = ['#f43f5e', '#22d3ee', '#a3e635', '#fbbf24', '#c084fc', '#fb923c', '#38bdf8', '#f472b6'];

const app = express();
const players = new Map();
const items = [];
const projectiles = [];
const port = Number(process.env.PORT || 8080);

const match = {
  phase: 'waiting',
  countdownEndsAt: 0,
  endsAt: 0,
  angle: 0,
  hostId: null,
  nextItemAt: 0,
  itemSeq: 0,
  projSeq: 0
};

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_request, response) => response.json({ ok: true }));

const httpServer = app.listen(port, '0.0.0.0', () => {
  console.log(`Jogo disponível em http://localhost:${port}`);
});
const io = new Server(httpServer);

function hypot(x, z) {
  return Math.hypot(x, z);
}

function rotateVec(x, z, da) {
  const c = Math.cos(da);
  const s = Math.sin(da);
  return { x: x * c - z * s, z: x * s + z * c };
}

function rotateEntity(entity, da) {
  const pos = rotateVec(entity.x, entity.z, da);
  entity.x = pos.x;
  entity.z = pos.z;
  if (entity.vx != null) {
    const vel = rotateVec(entity.vx, entity.vz, da);
    entity.vx = vel.x;
    entity.vz = vel.z;
  }
}

function activeBuff(player, now) {
  if (!player.buffType || now >= player.buffUntil) return null;
  return player.buffType;
}

function facingDir(player) {
  const inputMag = hypot(player.ix, player.iz);
  if (inputMag > 0.1) return { x: player.ix / inputMag, z: player.iz / inputMag };
  const faceMag = hypot(player.fx, player.fz);
  if (faceMag > 0.1) return { x: player.fx / faceMag, z: player.fz / faceMag };
  return { x: 0, z: -1 };
}

function moveSpeed(player, now) {
  let speed = SPEED;
  if (activeBuff(player, now) === 'cerveja') speed *= BEER_SPEED;
  if (player.slowed) speed *= SMOKE_SLOW;
  return speed;
}

function clampToIsland(player) {
  const dist = hypot(player.x, player.z);
  if (dist <= ISLAND_RADIUS) return;
  const scale = ISLAND_RADIUS / dist;
  player.x *= scale;
  player.z *= scale;
}

function spawnOnRim(index, total) {
  const count = Math.max(total, 1);
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  const radius = ISLAND_RADIUS * 0.72;
  return {
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius
  };
}

function clearBuff(player) {
  player.buffType = null;
  player.buffUntil = 0;
}

function resetPlayerCombat(player, index, total) {
  const spawn = spawnOnRim(index, total);
  player.x = spawn.x;
  player.z = spawn.z;
  player.vx = 0;
  player.vz = 0;
  player.fx = -spawn.x;
  player.fz = -spawn.z;
  player.score = 0;
  player.scoreAcc = 0;
  player.lastScoreAt = 0;
  player.dashUntil = 0;
  player.dashCooldownUntil = 0;
  player.dashDx = 0;
  player.dashDz = -1;
  player.stunnedUntil = 0;
  player.drunkUntil = 0;
  player.shootCooldownUntil = 0;
  player.onCrown = false;
  player.dashing = false;
  player.slowed = false;
  clearBuff(player);
}

function ensureHost() {
  if (match.hostId && players.has(match.hostId)) return;
  match.hostId = players.size ? [...players.keys()][0] : null;
}

function clearWorldPickups() {
  items.length = 0;
  projectiles.length = 0;
}

function resetMatchToWaiting() {
  match.phase = 'waiting';
  match.countdownEndsAt = 0;
  match.endsAt = 0;
  match.nextItemAt = 0;
  clearWorldPickups();
}

function startCountdown() {
  match.phase = 'countdown';
  match.countdownEndsAt = Date.now() + COUNTDOWN_SECONDS * 1000;
  match.endsAt = 0;
  clearWorldPickups();
}

function startPlaying() {
  const now = Date.now();
  for (const player of players.values()) {
    player.score = 0;
    player.scoreAcc = 0;
    player.lastScoreAt = 0;
    player.stunnedUntil = 0;
    player.drunkUntil = 0;
    player.slowed = false;
    clearBuff(player);
  }
  clearWorldPickups();
  match.phase = 'playing';
  match.countdownEndsAt = 0;
  match.endsAt = now + MATCH_SECONDS * 1000;
  match.nextItemAt = now + 2500;
}

function endMatch() {
  match.phase = 'ended';
  clearWorldPickups();
}

function rankingList() {
  return [...players.values()]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.onCrown !== b.onCrown) return a.onCrown ? -1 : 1;
      return b.lastScoreAt - a.lastScoreAt;
    })
    .map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      score: player.score,
      isHost: player.id === match.hostId
    }));
}

function playerDebuff(player, now) {
  if (now < player.drunkUntil) {
    return { type: 'bebado', remaining: (player.drunkUntil - now) / 1000 };
  }
  if (player.slowed) return { type: 'lento', remaining: 0.25 };
  return null;
}

function snapshot() {
  const now = Date.now();
  let timerRemaining = 0;
  let countdownRemaining = 0;
  if (match.phase === 'playing') {
    timerRemaining = Math.max(0, (match.endsAt - now) / 1000);
  } else if (match.phase === 'countdown') {
    countdownRemaining = Math.max(0, (match.countdownEndsAt - now) / 1000);
    timerRemaining = MATCH_SECONDS;
  } else if (match.phase === 'waiting') {
    timerRemaining = MATCH_SECONDS;
  }

  return {
    phase: match.phase,
    hostId: match.hostId,
    angle: match.angle,
    timerRemaining,
    countdownRemaining,
    playerCount: players.size,
    minPlayers: MIN_PLAYERS,
    islandRadius: ISLAND_RADIUS,
    crownRadius: CROWN_RADIUS,
    items: items.map((item) => ({ id: item.id, type: item.type, x: item.x, z: item.z })),
    projectiles: projectiles.map((shot) => ({ id: shot.id, x: shot.x, z: shot.z })),
    players: [...players.values()].map((player) => {
      const buff = activeBuff(player, now);
      return {
        id: player.id,
        name: player.name,
        color: player.color,
        x: player.x,
        z: player.z,
        fx: player.fx,
        fz: player.fz,
        dashing: player.dashing,
        onCrown: player.onCrown,
        smoking: buff === 'cigarro',
        stunned: now < player.stunnedUntil,
        score: player.score,
        isHost: player.id === match.hostId,
        buff: buff ? { type: buff, remaining: Math.max(0, (player.buffUntil - now) / 1000) } : null,
        debuff: playerDebuff(player, now)
      };
    }),
    ranking: rankingList()
  };
}

function broadcast() {
  io.emit('snapshot', snapshot());
}

function respawnOnEdge(player) {
  const dist = hypot(player.x, player.z) || 1;
  const radius = ISLAND_RADIUS * 0.82;
  player.x = (player.x / dist) * radius;
  player.z = (player.z / dist) * radius;
  player.vx = 0;
  player.vz = 0;
  player.dashing = false;
  player.dashUntil = 0;
  player.stunnedUntil = Date.now() + FALL_STUN * 1000;
  player.onCrown = false;
}

function spawnItem() {
  if (items.length >= ITEM_MAX) return;
  const angle = Math.random() * Math.PI * 2;
  const inner = CROWN_RADIUS + 1.5;
  const outer = ISLAND_RADIUS - 2.4;
  const radius = inner + Math.random() * (outer - inner);
  items.push({
    id: `item-${(match.itemSeq += 1)}`,
    type: ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)],
    x: Math.cos(angle) * radius,
    z: Math.sin(angle) * radius
  });
}

function collectItems(now) {
  for (const player of players.values()) {
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index];
      if (hypot(player.x - item.x, player.z - item.z) > ITEM_PICK_RADIUS) continue;
      player.buffType = item.type;
      player.buffUntil = now + BUFF_DURATION * 1000;
      items.splice(index, 1);
    }
    if (player.buffType && now >= player.buffUntil) clearBuff(player);
  }
}

function applySmoke(now) {
  for (const player of players.values()) player.slowed = false;
  for (const smoker of players.values()) {
    if (activeBuff(smoker, now) !== 'cigarro') continue;
    for (const other of players.values()) {
      if (other.id === smoker.id) continue;
      if (hypot(other.x - smoker.x, other.z - smoker.z) <= SMOKE_RADIUS) other.slowed = true;
    }
  }
}

function applyDrunk(target, now) {
  target.drunkUntil = now + DRUNK_DURATION * 1000;
}

function resolveCollisions(now) {
  const list = [...players.values()];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = hypot(dx, dz) || 0.0001;
      const radiusA = PLAYER_RADIUS * (a.dashing ? DASH_HIT_SCALE : 1);
      const radiusB = PLAYER_RADIUS * (b.dashing ? DASH_HIT_SCALE : 1);
      const overlap = radiusA + radiusB - dist;
      if (overlap <= 0) continue;
      const nx = dx / dist;
      const nz = dz / dist;
      a.x -= nx * overlap * 0.5;
      a.z -= nz * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.z += nz * overlap * 0.5;

      if (a.dashing && !b.dashing) {
        b.vx += nx * DASH_KNOCKBACK;
        b.vz += nz * DASH_KNOCKBACK;
        if (activeBuff(a, now) === 'cachaca') applyDrunk(b, now);
      } else if (b.dashing && !a.dashing) {
        a.vx -= nx * DASH_KNOCKBACK;
        a.vz -= nz * DASH_KNOCKBACK;
        if (activeBuff(b, now) === 'cachaca') applyDrunk(a, now);
      } else {
        a.vx -= nx * BUMP_KNOCKBACK;
        a.vz -= nz * BUMP_KNOCKBACK;
        b.vx += nx * BUMP_KNOCKBACK;
        b.vz += nz * BUMP_KNOCKBACK;
      }
    }
  }

  for (const player of list) {
    if (hypot(player.x, player.z) > ISLAND_RADIUS + 0.15) {
      respawnOnEdge(player);
      continue;
    }
    if (!player.dashing) clampToIsland(player);
    player.onCrown = hypot(player.x, player.z) <= CROWN_RADIUS;
  }
}

function tickProjectiles(now) {
  for (let index = projectiles.length - 1; index >= 0; index -= 1) {
    const shot = projectiles[index];
    if (now >= shot.until) {
      projectiles.splice(index, 1);
      continue;
    }
    shot.x += shot.vx * DT;
    shot.z += shot.vz * DT;
    if (hypot(shot.x, shot.z) > ISLAND_RADIUS) {
      projectiles.splice(index, 1);
      continue;
    }
    let hit = false;
    for (const player of players.values()) {
      if (player.id === shot.owner) continue;
      if (hypot(player.x - shot.x, player.z - shot.z) > PLAYER_RADIUS + CORK_RADIUS) continue;
      const dist = hypot(player.x - shot.x, player.z - shot.z) || 0.0001;
      player.vx += ((player.x - shot.x) / dist) * CORK_KNOCKBACK;
      player.vz += ((player.z - shot.z) / dist) * CORK_KNOCKBACK;
      hit = true;
      break;
    }
    if (hit) projectiles.splice(index, 1);
  }
}

function tick() {
  const now = Date.now();
  const connected = players.size;
  ensureHost();

  if (match.phase === 'countdown') {
    if (connected < MIN_PLAYERS) resetMatchToWaiting();
    else if (now >= match.countdownEndsAt) startPlaying();
  } else if (match.phase === 'playing') {
    if (connected === 0) resetMatchToWaiting();
    else if (now >= match.endsAt) endMatch();
  } else if (match.phase === 'ended' && connected === 0) {
    resetMatchToWaiting();
  }

  const spinning = match.phase !== 'ended';
  const da = spinning ? (match.phase === 'waiting' ? ROTATE_IDLE : ROTATE_PLAYING) * DT : 0;
  if (da) {
    match.angle += da;
    for (const player of players.values()) rotateEntity(player, da);
    for (const item of items) rotateEntity(item, da);
    for (const shot of projectiles) rotateEntity(shot, da);
  }

  applySmoke(now);

  for (const player of players.values()) {
    player.dashing = now < player.dashUntil;
    if (!player.dashing) {
      const decay = Math.exp(-FRICTION * DT);
      player.vx *= decay;
      player.vz *= decay;
    }

    if (match.phase === 'ended') continue;

    if (player.dashing) {
      player.x += player.dashDx * DASH_SPEED * DT;
      player.z += player.dashDz * DASH_SPEED * DT;
    } else {
      let ix = player.ix;
      let iz = player.iz;
      if (now < player.drunkUntil) {
        ix = -ix;
        iz = -iz;
      }
      const speed = moveSpeed(player, now);
      player.x += ix * speed * DT;
      player.z += iz * speed * DT;
    }
    player.x += player.vx * DT;
    player.z += player.vz * DT;
  }

  tickProjectiles(now);
  resolveCollisions(now);

  if (match.phase === 'playing') {
    if (now >= match.nextItemAt) {
      spawnItem();
      match.nextItemAt = now + ITEM_SPAWN_EVERY * 1000;
    }
    collectItems(now);
    applySmoke(now);
    for (const player of players.values()) {
      if (player.onCrown && now >= player.stunnedUntil) {
        player.scoreAcc += DT;
        while (player.scoreAcc >= SCORE_INTERVAL) {
          player.scoreAcc -= SCORE_INTERVAL;
          player.score += 1;
          player.lastScoreAt = now;
        }
      } else {
        player.scoreAcc = 0;
      }
    }
  }

  broadcast();
}

io.on('connection', (socket) => {
  if (players.size >= MAX_PLAYERS) {
    socket.emit('room-full');
    socket.disconnect(true);
    return;
  }

  const index = players.size;
  const spawn = spawnOnRim(index, Math.max(players.size + 1, 4));
  const player = {
    id: socket.id,
    name: `Jogador ${index + 1}`,
    color: COLORS[index % COLORS.length],
    x: spawn.x,
    z: spawn.z,
    vx: 0,
    vz: 0,
    ix: 0,
    iz: 0,
    fx: -spawn.x,
    fz: -spawn.z,
    dashDx: 0,
    dashDz: -1,
    score: 0,
    scoreAcc: 0,
    lastScoreAt: 0,
    dashUntil: 0,
    dashCooldownUntil: 0,
    stunnedUntil: 0,
    drunkUntil: 0,
    shootCooldownUntil: 0,
    onCrown: false,
    dashing: false,
    slowed: false,
    buffType: null,
    buffUntil: 0
  };
  players.set(socket.id, player);
  if (!match.hostId) match.hostId = socket.id;
  socket.emit('snapshot', snapshot());

  socket.on('input', (payload) => {
    const current = players.get(socket.id);
    if (!current || match.phase === 'ended') return;
    const x = Number(payload?.x);
    const z = Number(payload?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const mag = Math.min(1, hypot(x, z));
    if (mag < 0.05) {
      current.ix = 0;
      current.iz = 0;
      return;
    }
    current.ix = (x / hypot(x, z)) * mag;
    current.iz = (z / hypot(x, z)) * mag;
    current.fx = current.ix;
    current.fz = current.iz;
  });

  socket.on('dash', () => {
    const current = players.get(socket.id);
    const now = Date.now();
    if (!current || match.phase === 'ended') return;
    if (now < current.dashCooldownUntil) return;
    const dir = facingDir(current);
    current.dashDx = dir.x;
    current.dashDz = dir.z;
    current.fx = dir.x;
    current.fz = dir.z;
    current.dashUntil = now + DASH_DURATION * 1000;
    current.dashCooldownUntil = now + DASH_COOLDOWN * 1000;
    current.dashing = true;
    current.vx += dir.x * DASH_SPEED * 0.35;
    current.vz += dir.z * DASH_SPEED * 0.35;
  });

  socket.on('shoot', () => {
    const current = players.get(socket.id);
    const now = Date.now();
    if (!current || match.phase === 'ended' || match.phase === 'waiting') return;
    if (activeBuff(current, now) !== 'rolha') return;
    if (now < current.shootCooldownUntil) return;
    const dir = facingDir(current);
    current.shootCooldownUntil = now + CORK_COOLDOWN * 1000;
    projectiles.push({
      id: `cork-${(match.projSeq += 1)}`,
      x: current.x + dir.x * 0.85,
      z: current.z + dir.z * 0.85,
      vx: dir.x * CORK_SPEED,
      vz: dir.z * CORK_SPEED,
      owner: current.id,
      until: now + CORK_LIFE * 1000
    });
  });

  socket.on('rename', (name) => {
    const current = players.get(socket.id);
    if (!current || typeof name !== 'string') return;
    current.name = name.trim().slice(0, 18) || current.name;
  });

  socket.on('start-match', () => {
    if (socket.id !== match.hostId || match.phase !== 'waiting') return;
    if (players.size < MIN_PLAYERS) return;
    startCountdown();
  });

  socket.on('restart', () => {
    if (socket.id !== match.hostId || match.phase !== 'ended') return;
    const list = [...players.values()];
    list.forEach((item, itemIndex) => resetPlayerCombat(item, itemIndex, list.length));
    resetMatchToWaiting();
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    if (match.hostId === socket.id) {
      match.hostId = null;
      ensureHost();
    }
    if (players.size === 0) resetMatchToWaiting();
    else if (match.phase === 'countdown' && players.size < MIN_PLAYERS) {
      resetMatchToWaiting();
    }
  });
});

setInterval(tick, TICK_MS);
