import Phaser from 'phaser';
import DuelScene from './scenes/DuelScene.js';
import { NETWORK_URL } from './config.js';
import './style.css';

const elements = {
  app: document.querySelector('#app'),
  homeCard: document.querySelector('#home-card'),
  roomCard: document.querySelector('#room-card'),
  performanceCard: document.querySelector('#performance-card'),
  performanceButton: document.querySelector('#performance-mode'),
  exitPerformanceButton: document.querySelector('#exit-performance'),
  gameShell: document.querySelector('#game-shell'),
  createButton: document.querySelector('#create-room'),
  joinButton: document.querySelector('#join-room'),
  roomInput: document.querySelector('#room-code-input'),
  homeStatus: document.querySelector('#home-status'),
  roomStatus: document.querySelector('#room-status'),
  roomCode: document.querySelector('#room-code-display'),
  playerRole: document.querySelector('#player-role'),
  copyButton: document.querySelector('#copy-invite'),
  leaveButton: document.querySelector('#leave-room'),
  fullscreenButton: document.querySelector('#toggle-fullscreen')
};

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INPUT_SEND_INTERVAL_MS = 50;
const HEARTBEAT_INTERVAL_MS = 25_000;
const SOCKET_CONNECT_TIMEOUT_MS = 12_000;
const ROOM_WELCOME_TIMEOUT_MS = 10_000;

let socket = null;
let connectionTimer = null;
let welcomeTimer = null;
let connectionFailureMessage = null;
let game = null;
let currentRoomCode = null;
let localPlayerSlot = null;
let inputTimer = null;
let heartbeatTimer = null;
let hasEnteredRoom = false;

window.duelNetwork = { slot: null, state: null };
window.duelInput = {
  left: false,
  right: false,
  jumpPressed: false,
  attackPressed: false
};

function setHomeStatus(message, isError = false) {
  elements.homeStatus.textContent = message;
  elements.homeStatus.classList.toggle('error', isError);
}

function setRoomStatus(message, isError = false) {
  elements.roomStatus.textContent = message;
  elements.roomStatus.classList.toggle('error', isError);
}

function makeRoomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((value) => ROOM_ALPHABET[value % ROOM_ALPHABET.length]).join('');
}

function setButtonsDisabled(disabled) {
  elements.createButton.disabled = disabled;
  elements.joinButton.disabled = disabled;
  elements.roomInput.disabled = disabled;
}

function showRoomInterface(code) {
  elements.app.classList.add('in-game');
  elements.homeCard.hidden = true;
  elements.roomCard.hidden = false;
  elements.gameShell.hidden = false;
  elements.roomCode.textContent = code;
  const inviteUrl = new URL(window.location.href);
  inviteUrl.searchParams.set('room', code);
  history.replaceState(null, '', inviteUrl);
}

function updateRoomStatus(state) {
  if (!state || localPlayerSlot === null) return;

  const connectedCount = state.connected.filter(Boolean).length;
  const role = localPlayerSlot === 0 ? 'Игрок 1 · СИНИЙ МЕЧ' : 'Игрок 2 · КРАСНЫЙ МЕЧ';
  elements.playerRole.textContent = `Ты подключён как ${role}.`;

  if (state.gameOver) {
    const result = state.winner === localPlayerSlot ? 'Ты победил! Можно сыграть ещё раз.' : 'Ты проиграл. Можно сыграть ещё раз.';
    setRoomStatus(result);
  } else if (connectedCount === 2 && state.started) {
    setRoomStatus('Оба игрока подключены. Бой начался!');
  } else {
    setRoomStatus('Ожидаем второго игрока… Отправь ему код или ссылку комнаты.');
  }
}

class PerformanceScene extends DuelScene {
  constructor() {
    super({ key: 'PerformanceScene', performanceMode: true });
  }
}

function startGame({ performanceMode = false } = {}) {
  if (game) return;

  const config = {
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: '#050914',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 1280,
      height: 720
    },
    scene: performanceMode ? [PerformanceScene] : [DuelScene],
    render: {
      antialias: true,
      pixelArt: false,
      roundPixels: false,
      powerPreference: 'high-performance'
    }
  };

  game = new Phaser.Game(config);
}

function startPerformanceTest() {
  if (game) return;

  elements.app.classList.add('in-game');
  resetInput();
  elements.homeCard.hidden = true;
  elements.roomCard.hidden = true;
  elements.performanceCard.hidden = false;
  elements.gameShell.hidden = false;
  startGame({ performanceMode: true });
}

function exitPerformanceTest() {
  exitGameFullscreen();
  if (game) {
    game.destroy(true);
    game = null;
  }

  resetInput();
  elements.performanceCard.hidden = true;
  elements.gameShell.hidden = true;
  elements.app.classList.remove('in-game');
  elements.homeCard.hidden = false;
}


function updateFullscreenButton() {
  const isFullscreen = document.fullscreenElement === elements.gameShell;
  elements.fullscreenButton.setAttribute('aria-label', isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран');
  elements.fullscreenButton.title = isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран';
  elements.fullscreenButton.setAttribute('aria-pressed', String(isFullscreen));
  elements.fullscreenButton.innerHTML = isFullscreen
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v4H4M16 4v4h4M4 16h4v4M20 16h-4v4"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H4v4M16 4h4v4M4 16v4h4M20 16v4h-4"/></svg>';
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement === elements.gameShell) {
      await document.exitFullscreen();
      return;
    }

    if (!elements.gameShell.requestFullscreen) {
      throw new Error('Fullscreen API is not supported');
    }

    if (document.fullscreenElement) await document.exitFullscreen();
    await elements.gameShell.requestFullscreen();
  } catch {
    const message = 'Не удалось включить полноэкранный режим. Попробуй клавишу F11 браузера.';
    if (!elements.roomCard.hidden) setRoomStatus(message, true);
    else elements.homeStatus.textContent = message;
  }
}

function refreshGameScale() {
  if (game?.scale) {
    window.requestAnimationFrame(() => game?.scale?.refresh());
  }
}

function exitGameFullscreen() {
  if (document.fullscreenElement === elements.gameShell) {
    document.exitFullscreen().catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  updateFullscreenButton();
  refreshGameScale();
});
window.addEventListener('resize', refreshGameScale);

function stopInputLoop() {
  if (inputTimer !== null) {
    window.clearInterval(inputTimer);
    inputTimer = null;
  }
}

function stopHeartbeat() {
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function stopConnectionTimers() {
  if (connectionTimer !== null) {
    window.clearTimeout(connectionTimer);
    connectionTimer = null;
  }
  if (welcomeTimer !== null) {
    window.clearTimeout(welcomeTimer);
    welcomeTimer = null;
  }
}

function startHeartbeat(targetSocket) {
  stopHeartbeat();

  const sendPing = () => {
    if (socket !== targetSocket || targetSocket.readyState !== WebSocket.OPEN) return;

    try {
      targetSocket.send(JSON.stringify({ type: 'ping' }));
    } catch {
      setRoomStatus('Проверка соединения не удалась. Переподключись к комнате.', true);
    }
  };

  sendPing();
  heartbeatTimer = window.setInterval(sendPing, HEARTBEAT_INTERVAL_MS);
}

function startInputLoop() {
  stopInputLoop();
  inputTimer = window.setInterval(() => {
    if (!socket || socket.readyState !== WebSocket.OPEN || localPlayerSlot === null) return;
    const currentState = window.duelNetwork.state;
    if (!currentState?.started || currentState.gameOver) return;

    const input = window.duelInput;
    const packet = {
      type: 'input',
      left: input.left,
      right: input.right,
      jumpPressed: input.jumpPressed,
      attackPressed: input.attackPressed
    };

    try {
      socket.send(JSON.stringify(packet));
      input.jumpPressed = false;
      input.attackPressed = false;
    } catch {
      setRoomStatus('Потеряно соединение. Попробуй подключиться снова.', true);
    }
  }, INPUT_SEND_INTERVAL_MS);
}

function resetInput() {
  window.duelInput.left = false;
  window.duelInput.right = false;
  window.duelInput.jumpPressed = false;
  window.duelInput.attackPressed = false;
}

window.addEventListener('blur', resetInput);

function connectToRoom(code) {
  if (!NETWORK_URL) {
    setHomeStatus('Сначала нужно указать адрес опубликованного Cloudflare Worker в переменной VITE_NETWORK_URL.', true);
    return;
  }

  stopHeartbeat();
  stopConnectionTimers();
  connectionFailureMessage = null;
  if (socket) socket.close();
  stopInputLoop();
  resetInput();
  localPlayerSlot = null;
  currentRoomCode = code;
  hasEnteredRoom = false;
  setButtonsDisabled(true);
  setHomeStatus('Подключаемся к комнате…');

  let nextSocket;
  try {
    nextSocket = new WebSocket(`${NETWORK_URL}/room/${encodeURIComponent(code)}`);
  } catch {
    setHomeStatus('Не удалось создать соединение. Проверь адрес сетевого сервера.', true);
    setButtonsDisabled(false);
    return;
  }

  socket = nextSocket;

  connectionTimer = window.setTimeout(() => {
    if (socket !== nextSocket || hasEnteredRoom) return;
    connectionFailureMessage = 'Сервер не ответил за 12 секунд. Проверьте интернет, VPN или блокировку соединения и попробуйте снова.';
    setHomeStatus(connectionFailureMessage, true);
    setButtonsDisabled(false);
    nextSocket.close();
  }, SOCKET_CONNECT_TIMEOUT_MS);

  nextSocket.addEventListener('open', () => {
    if (socket !== nextSocket) return;
    if (connectionTimer !== null) {
      window.clearTimeout(connectionTimer);
      connectionTimer = null;
    }
    setHomeStatus('Соединение установлено. Получаем место в комнате…');
    welcomeTimer = window.setTimeout(() => {
      if (socket !== nextSocket || hasEnteredRoom) return;
      connectionFailureMessage = 'Соединение с сервером есть, но комната не ответила. Создайте новую комнату и попробуйте снова.';
      setHomeStatus(connectionFailureMessage, true);
      setButtonsDisabled(false);
      nextSocket.close();
    }, ROOM_WELCOME_TIMEOUT_MS);
    startHeartbeat(nextSocket);
  });

  nextSocket.addEventListener('message', (event) => {
    if (socket !== nextSocket) return;
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }

    if (message.type === 'pong') return;

    if (message.type === 'error') {
      setRoomStatus(message.message || 'Ошибка комнаты.', true);
      return;
    }

    if (message.type === 'welcome') {
      stopConnectionTimers();
      connectionFailureMessage = null;
      localPlayerSlot = message.slot;
      window.duelNetwork.slot = message.slot;
      window.duelNetwork.state = message.state;
      hasEnteredRoom = true;
      setButtonsDisabled(false);
      showRoomInterface(code);
      startGame();
      startInputLoop();
      updateRoomStatus(message.state);
      return;
    }

    if (message.type === 'state') {
      window.duelNetwork.state = message.state;
      if (hasEnteredRoom) updateRoomStatus(message.state);
    }
  });

  nextSocket.addEventListener('error', () => {
    if (socket !== nextSocket) return;
    stopConnectionTimers();
    if (!hasEnteredRoom) {
      setHomeStatus(connectionFailureMessage || 'Не удалось подключиться. Проверь адрес сервера и попробуй ещё раз.', true);
      setButtonsDisabled(false);
    }
  });

  nextSocket.addEventListener('close', (event) => {
    if (socket !== nextSocket) return;
    socket = null;
    stopConnectionTimers();
    stopHeartbeat();
    stopInputLoop();
    resetInput();
    if (hasEnteredRoom) {
      setRoomStatus(event.code === 4409
        ? 'Комната уже заполнена. Попроси друга проверить код.'
        : 'Соединение закрыто. Нажми «Выйти» и подключись снова.', true);
    } else {
      setHomeStatus(connectionFailureMessage || 'Не удалось подключиться к комнате. Она может быть заполнена; проверь код и доступность сервера.', true);
      connectionFailureMessage = null;
      setButtonsDisabled(false);
    }
  });
}

function createRoom() {
  connectToRoom(makeRoomCode());
}

function joinRoom() {
  const code = elements.roomInput.value.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    setHomeStatus('Введи шестизначный код комнаты.', true);
    return;
  }
  connectToRoom(code);
}

async function copyInvite() {
  if (!currentRoomCode) return;
  const inviteUrl = new URL(window.location.href);
  inviteUrl.searchParams.set('room', currentRoomCode);
  try {
    await navigator.clipboard.writeText(inviteUrl.toString());
    setRoomStatus('Ссылка скопирована. Отправь её другу!');
  } catch {
    window.prompt('Скопируй ссылку-приглашение:', inviteUrl.toString());
  }
}

function leaveRoom() {
  exitGameFullscreen();
  stopConnectionTimers();
  connectionFailureMessage = null;
  stopHeartbeat();
  stopInputLoop();
  resetInput();
  if (socket) {
    socket.close(1000, 'Player left room');
    socket = null;
  }
  if (game) {
    game.destroy(true);
    game = null;
  }
  currentRoomCode = null;
  localPlayerSlot = null;
  hasEnteredRoom = false;
  window.duelNetwork = { slot: null, state: null };
  elements.roomCard.hidden = true;
  elements.gameShell.hidden = true;
  elements.app.classList.remove('in-game');
  elements.homeCard.hidden = false;
  elements.roomInput.value = '';
  setButtonsDisabled(false);
  setHomeStatus('');
  history.replaceState(null, '', window.location.pathname);
}

elements.createButton.addEventListener('click', createRoom);
elements.performanceButton.addEventListener('click', startPerformanceTest);
elements.exitPerformanceButton.addEventListener('click', exitPerformanceTest);
elements.joinButton.addEventListener('click', joinRoom);
elements.roomInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') joinRoom();
});
elements.roomInput.addEventListener('input', () => {
  elements.roomInput.value = elements.roomInput.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);
});
elements.copyButton.addEventListener('click', copyInvite);
elements.leaveButton.addEventListener('click', leaveRoom);
elements.fullscreenButton.addEventListener('click', toggleFullscreen);
updateFullscreenButton();

const inviteCode = new URLSearchParams(window.location.search).get('room');
if (inviteCode && /^[A-HJ-NP-Z2-9]{6}$/i.test(inviteCode)) {
  elements.roomInput.value = inviteCode.toUpperCase();
  setHomeStatus('Друг отправил тебе приглашение. Нажми «Войти».');
}
