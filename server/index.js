import { DurableObject } from 'cloudflare:workers';

const WORLD = {
  width: 1280,
  height: 720,
  platforms: [
    { left: 45, right: 1235, top: 655 },
    { left: 135, right: 385, top: 505 },
    { left: 805, right: 1055, top: 458 },
    { left: 545, right: 735, top: 565 }
  ]
};

const ATTACK_DURATION = 0.28;
const ROOM_IDLE_TIMEOUT_MS = 3 * 60 * 1000;
const ROOM_EXPIRED_CLOSE_CODE = 4001;
const PLAYER_SPEED = 285;
const JUMP_SPEED = 640;
const GRAVITY = 1550;

function createPlayer(x, facing) {
  return {
    x,
    y: 655,
    vx: 0,
    vy: 0,
    knockbackX: 0,
    facing,
    health: 100,
    onGround: true,
    attackTimer: 0,
    attackHasHit: false,
    hitFlash: 0,
    input: { left: false, right: false, jumpPressed: false, attackPressed: false }
  };
}

function createGameState() {
  return {
    players: [createPlayer(300, 1), createPlayer(980, -1)],
    connected: [false, false],
    started: false,
    gameOver: false,
    winner: null,
    scores: [0, 0],
    lastTick: Date.now()
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function updatePlayer(player, opponent, dt) {
  const previousY = player.y;
  let direction = 0;
  if (player.input.left) direction -= 1;
  if (player.input.right) direction += 1;
  player.vx = direction * PLAYER_SPEED;

  if (direction !== 0) {
    player.facing = Math.sign(direction);
  }

  if (player.input.jumpPressed && player.onGround) {
    player.vy = -JUMP_SPEED;
    player.onGround = false;
  }

  if (player.input.attackPressed && player.attackTimer <= 0) {
    player.attackTimer = ATTACK_DURATION;
    player.attackHasHit = false;
  }

  player.x += (player.vx + player.knockbackX) * dt;
  player.knockbackX *= Math.exp(-7 * dt);
  player.vy += GRAVITY * dt;
  player.y += player.vy * dt;
  player.onGround = false;

  for (const platform of WORLD.platforms) {
    const crossedTop = previousY <= platform.top && player.y >= platform.top;
    const overlapsX = player.x + 17 > platform.left && player.x - 17 < platform.right;
    if (player.vy >= 0 && crossedTop && overlapsX) {
      player.y = platform.top;
      player.vy = 0;
      player.onGround = true;
    }
  }

  player.x = clamp(player.x, 32, 1248);
  if (player.y > 820) {
    player.y = 570;
    player.vy = 0;
    player.health = Math.max(0, player.health - 20);
  }

  player.attackTimer = Math.max(0, player.attackTimer - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
}

function applyHit(target, direction) {
  target.health = Math.max(0, target.health - 14);
  target.knockbackX = direction * 360;
  target.vy = -210;
  target.onGround = false;
  target.hitFlash = 0.12;
}

function checkAttack(attacker, target) {
  const active = attacker.attackTimer < ATTACK_DURATION - 0.07 && attacker.attackTimer > 0.07;
  if (!active || attacker.attackHasHit) return;

  const dx = target.x - attacker.x;
  const inFront = dx * attacker.facing > -8;
  const inRange = Math.abs(dx) < 100 && Math.abs(target.y - attacker.y) < 82;

  if (inFront && inRange) {
    applyHit(target, attacker.facing);
    attacker.attackHasHit = true;
  }
}

function advanceGame(state, dt) {
  if (!state.started || state.gameOver || dt <= 0) return;

  updatePlayer(state.players[0], state.players[1], dt);
  updatePlayer(state.players[1], state.players[0], dt);
  checkAttack(state.players[0], state.players[1]);
  checkAttack(state.players[1], state.players[0]);

  for (const player of state.players) {
    player.input.jumpPressed = false;
    player.input.attackPressed = false;
  }

  if (state.players[0].health <= 0) {
    state.gameOver = true;
    state.winner = 1;
    state.scores[1] += 1;
  } else if (state.players[1].health <= 0) {
    state.gameOver = true;
    state.winner = 0;
    state.scores[0] += 1;
  }
}

function makePublicState(state) {
  return {
    players: state.players.map((player) => ({
      x: player.x,
      y: player.y,
      vx: player.vx + player.knockbackX,
      vy: player.vy,
      onGround: player.onGround,
      facing: player.facing,
      health: player.health,
      attackTimer: player.attackTimer,
      hitFlash: player.hitFlash
    })),
    connected: [...state.connected],
    started: state.started,
    gameOver: state.gameOver,
    winner: state.winner,
    scores: [...state.scores]
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'star-wars-duel-network' });
    }

    const match = url.pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{6})$/);
    if (!match) {
      if (url.pathname.startsWith('/room/')) {
        return Response.json({ error: 'Use /room/{6-character-code} or /health.' }, { status: 404 });
      }

      // Serve the app shell and any static files not matched before Worker routing.
      return env.ASSETS.fetch(request);
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return Response.json({ error: 'A WebSocket connection is required.' }, { status: 426 });
    }

    const roomId = env.GAME_ROOMS.idFromName(match[1]);
    return env.GAME_ROOMS.get(roomId).fetch(request);
  }
};

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.gameState = createGameState();
    this.roomCode = null;

    // A hibernated Durable Object is reconstructed. Restore the latest snapshot
    // from the attachments kept on its open WebSocket connections.
    for (const webSocket of this.ctx.getWebSockets()) {
      const attachment = webSocket.deserializeAttachment();
      if (attachment?.snapshot) {
        this.gameState = attachment.snapshot;
        break;
      }
    }

    // Older rooms may have snapshots created before match scores were added.
    if (!Array.isArray(this.gameState.scores)) {
      this.gameState.scores = [0, 0];
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{6})$/);
    this.roomCode = match?.[1] ?? 'UNKNOWN';

    const activeSockets = this.ctx.getWebSockets();
    if (activeSockets.length >= 2) {
      return new Response('Room is full.', { status: 409 });
    }

    // A player rejoined before the expiry deadline, so keep this room alive.
    await this.ctx.storage.deleteAlarm();

    const occupiedSlots = new Set(activeSockets.map((webSocket) => webSocket.deserializeAttachment()?.slot));
    const slot = occupiedSlots.has(0) ? 1 : 0;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [`player:${slot}`]);
    server.serializeAttachment({ slot, snapshot: this.gameState, lastMessageAt: 0 });

    this.gameState.connected[slot] = true;
    this.gameState.started = this.gameState.connected.every(Boolean);
    this.gameState.lastTick = Date.now();
    this.syncAttachments();

    server.send(JSON.stringify({
      type: 'welcome',
      slot,
      room: this.roomCode,
      state: makePublicState(this.gameState)
    }));
    this.broadcastState();

    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(webSocket, message) {
    if (typeof message !== 'string' || message.length > 1024) return;

    let packet;
    try {
      packet = JSON.parse(message);
    } catch {
      return;
    }

    const attachment = webSocket.deserializeAttachment() ?? {};
    const slot = attachment.slot;
    if (slot !== 0 && slot !== 1) return;

    const now = Date.now();

    // Keep otherwise idle room connections alive while players wait for an opponent.
    if (packet.type === 'ping') {
      attachment.lastMessageAt = now;
      webSocket.serializeAttachment(attachment);
      try {
        webSocket.send(JSON.stringify({ type: 'pong', timestamp: now }));
      } catch {
        // The socket may close while replying to a heartbeat.
      }
      return;
    }

    if (packet.type === 'rematch') {
      if (!this.gameState.gameOver || !this.gameState.connected.every(Boolean)) return;

      this.gameState.players = [
        createPlayer(300, 1),
        createPlayer(980, -1)
      ];
      this.gameState.started = true;
      this.gameState.gameOver = false;
      this.gameState.winner = null;
      this.gameState.lastTick = now;
      this.broadcastState();
      return;
    }

    if (now - (attachment.lastMessageAt ?? 0) < 20) return;
    attachment.lastMessageAt = now;
    webSocket.serializeAttachment(attachment);

    if (packet.type !== 'input') return;

    const player = this.gameState.players[slot];
    if (!this.gameState.started) {
      player.input = { left: false, right: false, jumpPressed: false, attackPressed: false };
      return;
    }
    player.input.left = packet.left === true;
    player.input.right = packet.right === true;
    player.input.jumpPressed = packet.jumpPressed === true;
    player.input.attackPressed = packet.attackPressed === true;

    const dt = clamp((now - this.gameState.lastTick) / 1000, 0, 0.05);
    this.gameState.lastTick = now;
    advanceGame(this.gameState, dt);
    this.syncAttachments();
    this.broadcastState();
  }

  async webSocketClose(webSocket, code, reason) {
    // Complete the close handshake for hibernatable WebSockets when needed.
    try {
      webSocket.close();
    } catch {
      // The outgoing side may already be closed by the runtime.
    }

    this.refreshConnected(webSocket);
    this.broadcastState();

    // Expiration closes must not schedule another expiration alarm.
    if (code !== ROOM_EXPIRED_CLOSE_CODE) {
      await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TIMEOUT_MS);
    }
  }

  async webSocketError(webSocket) {
    this.refreshConnected(webSocket);
    this.broadcastState();
    await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TIMEOUT_MS);
  }

  async alarm() {
    const activeSockets = this.ctx.getWebSockets();
    const payload = JSON.stringify({ type: 'room-expired' });

    for (const webSocket of activeSockets) {
      try {
        webSocket.send(payload);
      } catch {
        // A disconnected socket may no longer be able to receive the notice.
      }

      try {
        webSocket.close(ROOM_EXPIRED_CLOSE_CODE, 'Room expired');
      } catch {
        // The socket may already be closing.
      }
    }

    // Clear the logical room state. A later connection using this code starts
    // a completely new room, even if the Durable Object instance is reused.
    this.gameState = createGameState();
    this.roomCode = null;
    await this.ctx.storage.deleteAlarm();
  }

  refreshConnected(closedSocket = null) {
    const closedSlot = closedSocket?.deserializeAttachment()?.slot;
    if (closedSlot === 0 || closedSlot === 1) {
      this.gameState.players[closedSlot].input = { left: false, right: false, jumpPressed: false, attackPressed: false };
    }
    const slots = new Set(
      this.ctx.getWebSockets()
        .filter((webSocket) => webSocket !== closedSocket)
        .map((webSocket) => webSocket.deserializeAttachment()?.slot)
    );
    this.gameState.connected = [slots.has(0), slots.has(1)];
    this.gameState.started = this.gameState.connected.every(Boolean) && !this.gameState.gameOver;
    this.gameState.lastTick = Date.now();
    this.syncAttachments(closedSocket);
  }

  syncAttachments(skipSocket = null) {
    for (const webSocket of this.ctx.getWebSockets()) {
      if (webSocket === skipSocket) continue;
      const previous = webSocket.deserializeAttachment() ?? {};
      webSocket.serializeAttachment({
        ...previous,
        snapshot: this.gameState
      });
    }
  }

  broadcastState() {
    const payload = JSON.stringify({ type: 'state', state: makePublicState(this.gameState) });
    for (const webSocket of this.ctx.getWebSockets()) {
      try {
        webSocket.send(payload);
      } catch {
        // A socket may close between getWebSockets() and send().
      }
    }
    this.syncAttachments();
  }
}
