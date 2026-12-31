import Phaser from 'phaser';
import Fighter from './Fighter.js';

export default class DuelScene extends Phaser.Scene {
  constructor(options = {}) {
    super(options.key || 'DuelScene');
    this.performanceMode = options.performanceMode === true;
    this.localMode = options.localMode === true;
  }

  create() {
    this.drawSpace();
    this.drawDeathStar();
    this.createPlatforms();
    this.createHud();
    this.createFighters();
    this.createControls();
    this.lastGameOverState = false;

    if (this.performanceMode) {
      this.createPerformanceMode();
    }

    if (this.localMode) {
      this.createLocalMode();
    }
  }

  drawSpace() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x071225, 0x071225, 0x02050d, 0x02050d, 1);
    g.fillRect(0, 0, 1280, 720);

    // Keep the static star field and nebula in one Graphics object instead
    // of creating more than 200 separate Game Objects.
    for (let i = 0; i < 210; i++) {
      const x = Phaser.Math.Between(0, 1280);
      const y = Phaser.Math.Between(0, 720);
      const radius = Math.random() > 0.94 ? 2 : 1;
      const alpha = Phaser.Math.FloatBetween(0.25, 0.85);
      const color = Math.random() > 0.88 ? 0x9bcfff : 0xe7f1ff;
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, radius);
    }

    g.fillStyle(0x254d7a, 0.10);
    g.fillEllipse(430, 250, 760, 320);
    g.fillStyle(0x513b78, 0.08);
    g.fillEllipse(180, 470, 560, 190);
  }

  drawDeathStar() {
    const g = this.add.graphics();
    const x = 940;
    const y = 252;

    g.fillStyle(0x263446, 0.72);
    g.fillCircle(x + 7, y + 10, 398);
    g.fillStyle(0x75889d, 1);
    g.fillCircle(x, y, 390);
    g.fillStyle(0xa6b2be, 0.95);
    g.fillCircle(x - 25, y - 24, 365);

    g.fillStyle(0x172433, 0.55);
    g.fillCircle(x + 150, y + 42, 350);
    g.lineStyle(7, 0x465b70, 0.8);
    g.strokeCircle(x, y, 382);

    g.lineStyle(5, 0x506579, 0.9);
    g.beginPath();
    g.moveTo(x - 340, y - 20);
    g.lineTo(x + 340, y - 20);
    g.strokePath();
    g.lineStyle(3, 0x344a60, 0.8);
    g.beginPath();
    g.moveTo(x - 355, y + 15);
    g.lineTo(x + 330, y + 15);
    g.strokePath();

    g.fillStyle(0x485d72, 0.9);
    g.fillCircle(x - 132, y - 170, 72);
    g.lineStyle(8, 0x34495f, 0.9);
    g.strokeCircle(x - 132, y - 170, 72);
    g.fillStyle(0x263a50, 0.7);
    g.fillCircle(x - 132, y - 170, 49);
    g.fillStyle(0x90a7bd, 0.65);
    g.fillCircle(x - 156, y - 191, 18);

    g.lineStyle(2, 0x263a50, 0.65);
    for (let i = 0; i < 7; i++) {
      const yy = y - 112 + i * 38;
      g.beginPath();
      g.moveTo(x - 310, yy);
      g.lineTo(x + 280, yy);
      g.strokePath();
    }

    g.fillStyle(0x9ccfff, 0.04);
    g.fillCircle(x - 160, y - 170, 115);
  }

  createPlatforms() {
    const definitions = [
      { x: 640, y: 655, width: 1190, height: 54 },
      { x: 260, y: 505, width: 250, height: 20 },
      { x: 930, y: 458, width: 250, height: 20 },
      { x: 640, y: 565, width: 190, height: 18 }
    ];

    this.platformDefinitions = definitions;
    const g = this.add.graphics();
    for (const p of definitions) {
      g.fillStyle(0x172638, 0.98);
      g.fillRoundedRect(p.x - p.width / 2, p.y, p.width, p.height, 5);
      g.fillStyle(0x435b73, 1);
      g.fillRoundedRect(p.x - p.width / 2, p.y, p.width, 5, 2);
      g.lineStyle(2, 0x6bbdff, 0.45);
      g.beginPath();
      g.moveTo(p.x - p.width / 2 + 8, p.y + 7);
      g.lineTo(p.x + p.width / 2 - 8, p.y + 7);
      g.strokePath();
      g.fillStyle(0x91b3d2, 0.45);
      for (let bolt = -p.width / 2 + 18; bolt < p.width / 2 - 10; bolt += 42) {
        g.fillCircle(p.x + bolt, p.y + p.height - 7, 2);
      }
    }
  }

  createHud() {
    this.p1Bar = this.add.graphics();
    this.p2Bar = this.add.graphics();
  }

  createFighters() {
    this.player1 = new Fighter(this, 300, 655, {
      name: 'PLAYER 1', color: 0x37aaff, facing: 1
    });
    this.player2 = new Fighter(this, 980, 655, {
      name: 'PLAYER 2', color: 0xff424f, facing: -1
    });
  }

  createControls() {
    const keyMap = {
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      jump: Phaser.Input.Keyboard.KeyCodes.SPACE
    };

    if (this.localMode) {
      keyMap.attack = Phaser.Input.Keyboard.KeyCodes.F;
      keyMap.escape = Phaser.Input.Keyboard.KeyCodes.ESC;
    }

    this.keys = this.input.keyboard.addKeys(keyMap);
    this.input.mouse.disableContextMenu();

    if (this.localMode) {
      this.player2Keys = this.input.keyboard.addKeys({
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        jump: Phaser.Input.Keyboard.KeyCodes.UP,
        attack: Phaser.Input.Keyboard.KeyCodes.ENTER
      });
      this.input.keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.ESC,
        Phaser.Input.Keyboard.KeyCodes.F
      ]);
      return;
    }

    this.input.on('pointerdown', (pointer) => {
      if (pointer.button === 0) window.duelInput.attackPressed = true;
    });
  }

  createLocalMode() {
    const createPlayerState = (x, facing) => ({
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
    });

    this.localState = {
      players: [createPlayerState(300, 1), createPlayerState(980, -1)],
      connected: [true, true],
      started: true,
      gameOver: false,
      winner: null
    };
  }

  updateLocalPlayer(player, opponent, dt) {
    const previousY = player.y;
    let direction = 0;
    if (player.input.left) direction -= 1;
    if (player.input.right) direction += 1;
    player.vx = direction * 285;

    if (direction !== 0) {
      player.facing = Math.sign(direction);
    } else {
      player.facing = opponent.x >= player.x ? 1 : -1;
    }

    if (player.input.jumpPressed && player.onGround) {
      player.vy = -640;
      player.onGround = false;
    }

    if (player.input.attackPressed && player.attackTimer <= 0) {
      player.attackTimer = 0.28;
      player.attackHasHit = false;
    }

    player.x += (player.vx + player.knockbackX) * dt;
    player.knockbackX *= Math.exp(-7 * dt);
    player.vy += 1550 * dt;
    player.y += player.vy * dt;
    player.onGround = false;

    for (const platform of this.platformDefinitions) {
      const left = platform.x - platform.width / 2;
      const right = platform.x + platform.width / 2;
      const crossedTop = previousY <= platform.y && player.y >= platform.y;
      const overlapsX = player.x + 17 > left && player.x - 17 < right;
      if (player.vy >= 0 && crossedTop && overlapsX) {
        player.y = platform.y;
        player.vy = 0;
        player.onGround = true;
      }
    }

    player.x = Phaser.Math.Clamp(player.x, 32, 1248);
    if (player.y > 820) {
      player.y = 570;
      player.vy = 0;
      player.health = Math.max(0, player.health - 20);
    }

    player.attackTimer = Math.max(0, player.attackTimer - dt);
    player.hitFlash = Math.max(0, player.hitFlash - dt);
  }

  checkLocalAttack(attacker, target) {
    const active = attacker.attackTimer < 0.28 - 0.07 && attacker.attackTimer > 0.07;
    if (!active || attacker.attackHasHit) return;

    const dx = target.x - attacker.x;
    const inFront = dx * attacker.facing > -8;
    const inRange = Math.abs(dx) < 100 && Math.abs(target.y - attacker.y) < 82;

    if (inFront && inRange) {
      target.health = Math.max(0, target.health - 14);
      target.knockbackX = attacker.facing * 360;
      target.vy = -210;
      target.onGround = false;
      target.hitFlash = 0.12;
      attacker.attackHasHit = true;
    }
  }

  updateLocalSimulation(delta, inputs) {
    const state = this.localState;
    if (state.gameOver) return;

    const dt = Math.min(Math.max(delta / 1000, 0), 0.05);
    const [player1, player2] = state.players;
    player1.input = inputs[0];
    player2.input = inputs[1];

    this.updateLocalPlayer(player1, player2, dt);
    this.updateLocalPlayer(player2, player1, dt);
    this.checkLocalAttack(player1, player2);
    this.checkLocalAttack(player2, player1);

    for (const player of state.players) {
      player.input.jumpPressed = false;
      player.input.attackPressed = false;
    }

    if (player1.health <= 0) {
      state.gameOver = true;
      state.winner = 1;
    } else if (player2.health <= 0) {
      state.gameOver = true;
      state.winner = 0;
    }
  }

  createPerformanceMode() {
    this.performanceState = {
      players: [
        { x: 300, y: 655, vy: 0, grounded: true, facing: 1, health: 100, attackTimer: 0, hitFlash: 0 },
        { x: 980, y: 655, facing: -1, health: 100, attackTimer: 0, hitFlash: 0 }
      ],
      connected: [true, true],
      started: true,
      gameOver: false,
      winner: null
    };

    this.performanceElapsed = 0;
    this.performanceHudElapsed = 0;
    this.botAttackCooldown = 1.0;

    this.add.rectangle(70, 28, 112, 38, 0x030a15, 0.82)
      .setDepth(19);
    this.performanceText = this.add.text(70, 28, '0 fps', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#d9efff',
      align: 'center'
    }).setOrigin(0.5).setDepth(20);
  }

  updatePerformanceCharacterPhysics(character, dt) {
    const previousY = character.y;
    character.vy += 1750 * dt;
    const nextY = character.y + character.vy * dt;
    character.grounded = false;

    let landingPlatform = null;
    for (const platform of this.platformDefinitions) {
      const platformLeft = platform.x - platform.width / 2;
      const platformRight = platform.x + platform.width / 2;
      const overlapsPlatform = character.x + 18 > platformLeft
        && character.x - 18 < platformRight;
      const crossesPlatformTop = character.vy >= 0
        && previousY <= platform.y
        && nextY >= platform.y;

      if (overlapsPlatform && crossesPlatformTop
        && (!landingPlatform || platform.y < landingPlatform.y)) {
        landingPlatform = platform;
      }
    }

    if (landingPlatform) {
      character.y = landingPlatform.y;
      character.vy = 0;
      character.grounded = true;
    } else {
      character.y = nextY;
    }
  }

  updatePerformanceSimulation(time, delta) {
    const dt = Math.min(Math.max(delta / 1000, 0), 0.05);
    const [player, bot] = this.performanceState.players;
    const input = window.duelInput;

    const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    player.x = Phaser.Math.Clamp(player.x + direction * 285 * dt, 32, 1248);
    if (direction !== 0) {
      player.facing = direction;
    } else {
      player.facing = bot.x >= player.x ? 1 : -1;
    }

    if (input.jumpPressed && player.grounded) {
      player.vy = -760;
      player.grounded = false;
    }
    if (input.attackPressed && player.attackTimer <= 0) {
      player.attackTimer = 0.28;
    }
    input.jumpPressed = false;
    input.attackPressed = false;

    this.updatePerformanceCharacterPhysics(player, dt);
    player.attackTimer = Math.max(0, player.attackTimer - dt);

    this.performanceElapsed += dt;
    bot.x = 980 + Math.sin(this.performanceElapsed * 1.15) * 145;
    bot.facing = player.x >= bot.x ? 1 : -1;
    const botJumpPhase = (this.performanceElapsed % 3.2) / 3.2;
    bot.y = 655 - (botJumpPhase < 0.24
      ? Math.sin((botJumpPhase / 0.24) * Math.PI) * 90
      : 0);

    this.botAttackCooldown -= dt;
    if (this.botAttackCooldown <= 0) {
      bot.attackTimer = 0.28;
      this.botAttackCooldown = 1.45;
    } else {
      bot.attackTimer = Math.max(0, bot.attackTimer - dt);
    }

    this.performanceHudElapsed += dt;
    if (this.performanceHudElapsed >= 0.25) {
      this.performanceHudElapsed = 0;
      const fps = Math.round(this.game.loop.actualFps || 0);
      this.performanceText.setText(`${fps} fps`);
    }
  }

  updateHealthBars() {
    const barWidth = 250;
    const barHeight = 13;
    const y = 62;

    if (this.lastP1Health !== this.player1.health) {
      this.p1Bar.clear();
      this.p1Bar.fillStyle(0x17263a, 0.95);
      this.p1Bar.fillRoundedRect(28, y, barWidth, barHeight, 5);
      this.p1Bar.fillStyle(0x39aaff, 1);
      this.p1Bar.fillRoundedRect(28, y, barWidth * (this.player1.health / 100), barHeight, 5);
      this.lastP1Health = this.player1.health;
    }

    if (this.lastP2Health !== this.player2.health) {
      this.p2Bar.clear();
      this.p2Bar.fillStyle(0x17263a, 0.95);
      this.p2Bar.fillRoundedRect(1000, y, barWidth, barHeight, 5);
      this.p2Bar.fillStyle(0xff4859, 1);
      const p2Width = barWidth * (this.player2.health / 100);
      this.p2Bar.fillRoundedRect(1000 + barWidth - p2Width, y, p2Width, barHeight, 5);
      this.lastP2Health = this.player2.health;
    }
  }

  update(time, delta) {
    let state;

    if (this.localMode) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.escape)) {
        window.dispatchEvent(new Event('duel:exit-local'));
        return;
      }

      const inputs = [
        {
          left: this.keys.left.isDown,
          right: this.keys.right.isDown,
          jumpPressed: Phaser.Input.Keyboard.JustDown(this.keys.jump),
          attackPressed: Phaser.Input.Keyboard.JustDown(this.keys.attack)
        },
        {
          left: this.player2Keys.left.isDown,
          right: this.player2Keys.right.isDown,
          jumpPressed: Phaser.Input.Keyboard.JustDown(this.player2Keys.jump),
          attackPressed: Phaser.Input.Keyboard.JustDown(this.player2Keys.attack)
        }
      ];

      this.updateLocalSimulation(delta, inputs);
      state = this.localState;
    } else {
      const input = window.duelInput;
      input.left = this.keys.left.isDown;
      input.right = this.keys.right.isDown;
      if (Phaser.Input.Keyboard.JustDown(this.keys.jump)) input.jumpPressed = true;

      if (this.performanceMode) {
        this.updatePerformanceSimulation(time, delta);
      }

      const network = window.duelNetwork;
      state = this.performanceMode ? this.performanceState : network?.state;
    }

    if (!state) return;

    if (state.players?.[0]) this.player1.receiveState(state.players[0]);
    if (state.players?.[1]) this.player2.receiveState(state.players[1]);
    this.player1.render(delta);
    this.player2.render(delta);
    this.updateHealthBars();

    this.lastGameOverState = state.gameOver;
  }
}
