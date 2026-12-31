import Phaser from 'phaser';
import Fighter from './Fighter.js';

export default class DuelScene extends Phaser.Scene {
  constructor(options = {}) {
    super(options.key || 'DuelScene');
    this.performanceMode = options.performanceMode === true;
    this.localMode = options.localMode === true;
  }

  preload() {
    this.load.image('arena-background', `${import.meta.env.BASE_URL}assets/backgrounds/arena.jpg`);
    const assets = `${import.meta.env.BASE_URL}assets/characters/player1/`;
    this.load.image('player1-idle', `${assets}character.png`);
    this.load.spritesheet('player1-walk-sheet', `${assets}walk.png`, {
      frameWidth: 64,
      frameHeight: 64
    });
    this.load.spritesheet('player1-jump-sheet', `${assets}jump.png`, {
      frameWidth: 64,
      frameHeight: 64
    });
    this.load.spritesheet('player1-attack-sheet', `${assets}attack.png`, {
      frameWidth: 64,
      frameHeight: 64
    });
  }

  createCharacterAnimations() {
    const animations = [
      { key: 'player1-walk', texture: 'player1-walk-sheet', frameRate: 12, repeat: -1 },
      { key: 'player1-jump', texture: 'player1-jump-sheet', frameRate: 8, repeat: 0 },
      { key: 'player1-attack', texture: 'player1-attack-sheet', frameRate: 22, repeat: 0 }
    ];

    for (const animation of animations) {
      if (this.anims.exists(animation.key)) continue;
      this.anims.create({
        key: animation.key,
        frames: this.anims.generateFrameNumbers(animation.texture, { start: 0, end: 5 }),
        frameRate: animation.frameRate,
        repeat: animation.repeat
      });
    }
  }

  create() {
    this.createCharacterAnimations();
    this.createArenaBackground();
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

  createArenaBackground() {
    this.add.image(640, 360, 'arena-background')
      .setDisplaySize(1280, 720)
      .setDepth(-100);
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

    if (this.performanceMode) return;

    this.player1Label = this.add.text(153, 29, 'PLAYER 1', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#73c6ff',
      align: 'center'
    }).setOrigin(0.5).setDepth(20);

    this.player2Label = this.add.text(1125, 29, 'PLAYER 2', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#ff7783',
      align: 'center'
    }).setOrigin(0.5).setDepth(20);

    this.scoreText = this.add.text(640, 29, 'СЧЁТ 0 : 0', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#e8f4ff',
      align: 'center'
    }).setOrigin(0.5).setDepth(20);

    this.resultPanel = this.add.rectangle(640, 356, 560, 150, 0x030a15, 0.94)
      .setDepth(39)
      .setVisible(false);

    this.resultTitle = this.add.text(640, 336, '', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '32px',
      fontStyle: 'bold',
      color: '#ffffff',
      align: 'center'
    }).setOrigin(0.5).setDepth(40).setVisible(false);

    this.resultHint = this.add.text(640, 385, 'Нажми R, чтобы начать новый бой', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: '#b9d8f0',
      align: 'center'
    }).setOrigin(0.5).setDepth(40).setVisible(false);

    this.lastMatchScore = null;
    this.lastResultWinner = null;
  }

  createFighters() {
    this.player1 = new Fighter(this, 300, 655, {
      name: 'PLAYER 1', color: 0x37aaff, facing: 1, character: 'player1'
    });
    this.player2 = new Fighter(this, 980, 655, {
      name: 'PLAYER 2', color: 0xff424f, facing: -1
    });
  }

  createControls() {
    const keyMap = {
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      jump: this.localMode
        ? Phaser.Input.Keyboard.KeyCodes.W
        : Phaser.Input.Keyboard.KeyCodes.SPACE,
      rematch: Phaser.Input.Keyboard.KeyCodes.R
    };

    if (this.localMode) {
      keyMap.attack = Phaser.Input.Keyboard.KeyCodes.F;
    }

    this.keys = this.input.keyboard.addKeys(keyMap);
    this.input.mouse.disableContextMenu();

    if (this.localMode) {
      this.player2Keys = this.input.keyboard.addKeys({
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        jump: Phaser.Input.Keyboard.KeyCodes.UP,
        attack: Phaser.Input.Keyboard.KeyCodes.ENTER
      });
      this.input.keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.W,
        Phaser.Input.Keyboard.KeyCodes.A,
        Phaser.Input.Keyboard.KeyCodes.S,
        Phaser.Input.Keyboard.KeyCodes.D,
        Phaser.Input.Keyboard.KeyCodes.F,
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.DOWN,
        Phaser.Input.Keyboard.KeyCodes.ENTER,
        Phaser.Input.Keyboard.KeyCodes.R
      ]);
      return;
    }

    this.input.on('pointerdown', (pointer) => {
      if (pointer.button === 0) window.duelInput.attackPressed = true;
    });
  }

  createLocalPlayerState(x, facing) {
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
      input: { left: false, right: false, downPressed: false, jumpPressed: false, attackPressed: false }
    };
  }

  createLocalMode() {
    this.localState = {
      players: [
        this.createLocalPlayerState(300, 1),
        this.createLocalPlayerState(980, -1)
      ],
      connected: [true, true],
      started: true,
      gameOver: false,
      winner: null,
      scores: [0, 0]
    };
  }

  resetLocalRound() {
    this.localState.players = [
      this.createLocalPlayerState(300, 1),
      this.createLocalPlayerState(980, -1)
    ];
    this.localState.started = true;
    this.localState.gameOver = false;
    this.localState.winner = null;
  }

  updateLocalPlayer(player, opponent, dt) {
    const previousY = player.y;
    const dropThroughY = player.input.downPressed && player.onGround && player.y < 655
      ? player.y
      : null;
    if (dropThroughY !== null) {
      player.vy = 180;
      player.onGround = false;
    }

    let direction = 0;
    if (player.input.left) direction -= 1;
    if (player.input.right) direction += 1;
    player.vx = direction * 285;

    if (direction !== 0) {
      player.facing = Math.sign(direction);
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
      if (dropThroughY === platform.y) continue;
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
      player.input.downPressed = false;
      player.input.jumpPressed = false;
      player.input.attackPressed = false;
    }

    if (player1.health <= 0) {
      state.gameOver = true;
      state.winner = 1;
      state.scores[1] += 1;
    } else if (player2.health <= 0) {
      state.gameOver = true;
      state.winner = 0;
      state.scores[0] += 1;
    }
  }

  createPerformanceMode() {
    this.performanceState = {
      players: [
        { x: 300, y: 655, vx: 0, vy: 0, grounded: true, facing: 1, health: 100, attackTimer: 0, hitFlash: 0 },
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
    player.vx = direction * 285;
    player.x = Phaser.Math.Clamp(player.x + player.vx * dt, 32, 1248);
    if (direction !== 0) {
      player.facing = direction;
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

  updateMatchHud(state) {
    if (this.performanceMode || !this.scoreText) return;

    const scores = Array.isArray(state.scores) ? state.scores : [0, 0];
    const scoreText = `СЧЁТ ${scores[0] ?? 0} : ${scores[1] ?? 0}`;
    if (scoreText !== this.lastMatchScore) {
      this.scoreText.setText(scoreText);
      this.lastMatchScore = scoreText;
    }

    const winner = state.gameOver && (state.winner === 0 || state.winner === 1)
      ? state.winner
      : null;
    this.resultPanel.setVisible(winner !== null);
    this.resultTitle.setVisible(winner !== null);
    this.resultHint.setVisible(winner !== null);

    if (winner !== null && winner !== this.lastResultWinner) {
      this.resultTitle.setText(`ПОБЕДИТЕЛЬ: PLAYER ${winner + 1}`);
      this.lastResultWinner = winner;
    } else if (winner === null) {
      this.lastResultWinner = null;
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
      const inputs = [
        {
          left: this.keys.left.isDown,
          right: this.keys.right.isDown,
          downPressed: Phaser.Input.Keyboard.JustDown(this.keys.down),
          jumpPressed: Phaser.Input.Keyboard.JustDown(this.keys.jump),
          attackPressed: Phaser.Input.Keyboard.JustDown(this.keys.attack)
        },
        {
          left: this.player2Keys.left.isDown,
          right: this.player2Keys.right.isDown,
          downPressed: Phaser.Input.Keyboard.JustDown(this.player2Keys.down),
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

    const rematchPressed = Phaser.Input.Keyboard.JustDown(this.keys.rematch);
    if (!this.performanceMode && state.gameOver && rematchPressed) {
      if (this.localMode) {
        this.resetLocalRound();
      } else {
        window.dispatchEvent(new Event('duel:rematch-online'));
      }
      state = this.localMode ? this.localState : state;
    }

    if (state.players?.[0]) this.player1.receiveState(state.players[0]);
    if (state.players?.[1]) this.player2.receiveState(state.players[1]);
    this.player1.render(delta);
    this.player2.render(delta);
    this.updateHealthBars();
    this.updateMatchHud(state);

    this.lastGameOverState = state.gameOver;
  }
}
