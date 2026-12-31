import Phaser from 'phaser';
import DuelScene from './scenes/DuelScene.js';
import { NETWORK_URL } from './config.js';
import './style.css';

const elements = {
  app: document.querySelector('#app'),
  homeCard: document.querySelector('#home-card'),
  onlineCard: document.querySelector('#online-card'),
  onlineButton: document.querySelector('#online-mode'),
  localButton: document.querySelector('#local-mode'),
  roomCard: document.querySelector('#room-card'),
  performanceButton: document.querySelector('#performance-mode'),
  gameShell: document.querySelector('#game-shell'),
  createButton: document.querySelector('#create-room'),
  joinButton: document.querySelector('#join-room'),
  roomInput: document.querySelector('#room-code-input'),
  homeStatus: document.querySelector('#home-status'),
  roomStatus: document.querySelector('#room-status'),
  roomCode: document.querySelector('#room-code-display'),
  copyButton: document.querySelector('#copy-invite'),
  leaveButton: document.querySelector('#leave-room'),
  fullscreenButton: document.querySelector('#toggle-fullscreen')
};

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INPUT_SEND_INTERVAL_MS = 50;
const HEARTBEAT_INTERVAL_MS = 25_000;
const SOCKET_CONNECT_TIMEOUT_MS = 15_000;
const ROOM_WELCOME_TIMEOUT_MS = 10_000;
const MAX_CONNECTION_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 900;
const RETRY_JITTER_MS = 500;

let socket = null;
let connectionTimer = null;
let welcomeTimer = null;
let retryTimer = null;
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
  elements.roomStatus.classList.remove('is-waiting');
}

function setWaitingRoomStatus() {
  elements.roomStatus.textContent = 'Ожидаем игрока';
  elements.roomStatus.classList.remove('error');
  elements.roomStatus.classList.add('is-waiting');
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
  elements.onlineCard.hidden = true;
  elements.roomCard.hidden = false;
  elements.leaveButton.hidden = false;
  elements.gameShell.hidden = true;
  elements.roomCode.textContent = `КОД КОМНАТЫ: ${code}`;
  setWaitingRoomStatus();
  const inviteUrl = new URL(window.location.href);
  inviteUrl.searchParams.set('room', code);
  history.replaceState(null, '', inviteUrl);
}

function isValidRoomState(state) {
  return Boolean(
    state
    && Array.isArray(state.players)
    && state.players.length === 2
    && Array.isArray(state.connected)
    && state.connected.length === 2
    && typeof state.started === 'boolean'
  );
}

function updateRoomStatus(state) {
  if (!isValidRoomState(state) || localPlayerSlot === null) return;

  const matchStarted = state.started === true && state.connected.every(Boolean);
  elements.roomCard.hidden = matchStarted;
  elements.leaveButton.hidden = matchStarted;
  elements.gameShell.hidden = !matchStarted;

  if (matchStarted) {
    if (!game) {
      startGame();
    } else {
      game.scene.resume('DuelScene');
    }
  } else {
    setWaitingRoomStatus();
    if (game) game.scene.pause('DuelScene');
  }
}

class PerformanceScene extends DuelScene {
  constructor() {
    super({ key: 'PerformanceScene', performanceMode: true });
  }
}

class LocalDuelScene extends DuelScene {
  constructor() {
    super({ key: 'LocalDuelScene', localMode: true });
  }
}

function startGame({ performanceMode = false, localMode = false } = {}) {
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
    scene: performanceMode ? [PerformanceScene] : localMode ? [LocalDuelScene] : [DuelScene],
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
  elements.onlineCard.hidden = true;
  elements.roomCard.hidden = true;
  elements.leaveButton.hidden = true;
  elements.gameShell.hidden = false;
  startGame({ performanceMode: true });
}

function startLocalGame() {
  if (game) return;

  elements.app.classList.add('in-game');
  resetInput();
  elements.homeCard.hidden = true;
  elements.onlineCard.hidden = true;
  elements.roomCard.hidden = true;
  elements.leaveButton.hidden = true;
  elements.gameShell.hidden = false;
  startGame({ localMode: true });
}

function openOnlineMenu() {
  elements.homeCard.hidden = true;
  elements.onlineCard.hidden = false;
  setHomeStatus('');
}

function returnToMainMenu() {
  elements.onlineCard.hidden = true;
  elements.homeCard.hidden = false;
  setHomeStatus('');
}

function updateFullscreenButton() {
  const isFullscreen = document.fullscreenElement === elements.gameShell;
  elements.fullscreenButton.setAttribute('aria-label', isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран');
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
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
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

function handleConnectionFailure(targetSocket, code, attempt, message) {
  if (socket !== targetSocket || hasEnteredRoom) return;

  stopConnectionTimers();
  stopHeartbeat();
  stopInputLoop();
  resetInput();
  socket = null;

  if (targetSocket.readyState === WebSocket.CONNECTING || targetSocket.readyState === WebSocket.OPEN) {
    try {
      targetSocket.close();
    } catch {
      // The socket may already be closing.
    }
  }

  if (attempt < MAX_CONNECTION_ATTEMPTS) {
    const delay = Math.round(
      RETRY_BASE_DELAY_MS * (2 ** (attempt - 1)) + Math.random() * RETRY_JITTER_MS
    );
    setHomeStatus(`${message} Повторная попытка ${attempt + 1} из ${MAX_CONNECTION_ATTEMPTS}…`);
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      connectToRoom(code, attempt + 1);
    }, delay);
    return;
  }

  setHomeStatus(`${message} Не удалось подключиться после ${MAX_CONNECTION_ATTEMPTS} попыток.`, true);
  setButtonsDisabled(false);
}

function connectToRoom(code, attempt = 1) {
  if (!NETWORK_URL) {
    setHomeStatus('Сначала нужно указать адрес опубликованного Cloudflare Worker в переменной VITE_NETWORK_URL.', true);
    return;
  }

  stopHeartbeat();
  stopConnectionTimers();
  if (socket) {
    const previousSocket = socket;
    socket = null;
    previousSocket.close();
  }
  stopInputLoop();
  resetInput();
  localPlayerSlot = null;
  currentRoomCode = code;
  hasEnteredRoom = false;
  setButtonsDisabled(true);
  setHomeStatus(attempt === 1
    ? 'Подключаемся к комнате…'
    : `Повторная попытка подключения ${attempt} из ${MAX_CONNECTION_ATTEMPTS}…`);

  let nextSocket;
  try {
    nextSocket = new WebSocket(`${NETWORK_URL}/room/${encodeURIComponent(code)}`);
  } catch {
    if (attempt < MAX_CONNECTION_ATTEMPTS) {
      const delay = Math.round(RETRY_BASE_DELAY_MS * (2 ** (attempt - 1)) + Math.random() * RETRY_JITTER_MS);
      setHomeStatus(`Не удалось создать соединение. Повторная попытка ${attempt + 1} из ${MAX_CONNECTION_ATTEMPTS}…`, true);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        connectToRoom(code, attempt + 1);
      }, delay);
    } else {
      setHomeStatus('Не удалось создать соединение после нескольких попыток.', true);
      setButtonsDisabled(false);
    }
    return;
  }

  socket = nextSocket;

  connectionTimer = window.setTimeout(() => {
    handleConnectionFailure(nextSocket, code, attempt, 'Сервер не ответил за 15 секунд.');
  }, SOCKET_CONNECT_TIMEOUT_MS);

  nextSocket.addEventListener('open', () => {
    if (socket !== nextSocket) return;
    if (connectionTimer !== null) {
      window.clearTimeout(connectionTimer);
      connectionTimer = null;
    }
    setHomeStatus('Соединение установлено. Получаем место в комнате…');
    welcomeTimer = window.setTimeout(() => {
      handleConnectionFailure(nextSocket, code, attempt, 'Сервер не прислал ответ комнаты за 10 секунд.');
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

    if (message.type === 'room-expired') {
      socket = null;
      leaveRoom('Комната удалена после выхода игрока.');
      return;
    }

    if (message.type === 'error') {
      if (hasEnteredRoom) {
        setRoomStatus(message.message || 'Ошибка комнаты.', true);
      } else {
        handleConnectionFailure(nextSocket, code, attempt, message.message || 'Сервер отклонил подключение.');
      }
      return;
    }

    if (message.type === 'welcome') {
      if ((message.slot !== 0 && message.slot !== 1) || !isValidRoomState(message.state)) {
        handleConnectionFailure(nextSocket, code, attempt, 'Сервер прислал некорректный ответ комнаты.');
        return;
      }

      stopConnectionTimers();
      localPlayerSlot = message.slot;
      window.duelNetwork.slot = message.slot;
      window.duelNetwork.state = message.state;
      hasEnteredRoom = true;
      setButtonsDisabled(false);
      showRoomInterface(code);
      startInputLoop();
      updateRoomStatus(message.state);
      return;
    }

    if (message.type === 'state') {
      if (!isValidRoomState(message.state)) return;
      window.duelNetwork.state = message.state;
      if (hasEnteredRoom) updateRoomStatus(message.state);
    }
  });

  nextSocket.addEventListener('error', () => {
    if (socket !== nextSocket || hasEnteredRoom) return;
    handleConnectionFailure(nextSocket, code, attempt, 'Соединение с сервером было прервано.');
  });

  nextSocket.addEventListener('close', (event) => {
    if (socket !== nextSocket) return;
    if (!hasEnteredRoom) {
      const detail = event.code === 1006
        ? 'Соединение было сброшено до входа в комнату (код 1006).'
        : `Соединение закрыто до входа в комнату (код ${event.code}).`;
      handleConnectionFailure(nextSocket, code, attempt, detail);
      return;
    }

    socket = null;
    stopConnectionTimers();
    stopHeartbeat();
    stopInputLoop();
    resetInput();
    setRoomStatus(event.code === 4409
      ? 'Комната уже заполнена. Попроси друга проверить код.'
      : 'Соединение закрыто. Нажми «Выйти» и подключись снова.', true);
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
  } catch {
    window.prompt('Скопируй ссылку-приглашение:', inviteUrl.toString());
  }
}

function leaveRoom(homeMessage = '') {
  const socketToClose = socket;
  socket = null;

  try {
    exitGameFullscreen();
  } catch {
    // Leaving the room must work even if fullscreen exit fails.
  }

  stopConnectionTimers();
  stopHeartbeat();
  stopInputLoop();
  resetInput();

  currentRoomCode = null;
  localPlayerSlot = null;
  hasEnteredRoom = false;
  window.duelNetwork = { slot: null, state: null };

  elements.roomCard.hidden = true;
  elements.onlineCard.hidden = true;
  elements.gameShell.hidden = true;
  elements.leaveButton.hidden = false;
  elements.app.classList.remove('in-game');
  elements.homeCard.hidden = false;
  elements.roomInput.value = '';
  setButtonsDisabled(false);
  setHomeStatus(homeMessage, Boolean(homeMessage));

  if (game) {
    try {
      game.destroy(true);
    } catch {
      // The lobby is restored even if Phaser cleanup fails.
    }
    game = null;
  }

  if (socketToClose && (
    socketToClose.readyState === WebSocket.CONNECTING
    || socketToClose.readyState === WebSocket.OPEN
  )) {
    try {
      socketToClose.close(1000, 'Player left room');
    } catch {
      // The server also expires rooms when a connection is lost unexpectedly.
    }
  }

  try {
    history.replaceState(null, '', window.location.pathname);
  } catch {
    // URL cleanup must not prevent returning to the lobby.
  }
}

elements.onlineButton.addEventListener('click', openOnlineMenu);
elements.localButton.addEventListener('click', startLocalGame);
elements.createButton.addEventListener('click', createRoom);
elements.performanceButton.addEventListener('click', startPerformanceTest);
elements.joinButton.addEventListener('click', joinRoom);
window.addEventListener('duel:rematch-online', () => {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;

  try {
    socket.send(JSON.stringify({ type: 'rematch' }));
  } catch {
    setRoomStatus('Не удалось начать новый бой. Проверь соединение.', true);
  }
});
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;

  if (game || currentRoomCode || hasEnteredRoom || !elements.roomCard.hidden) {
    event.preventDefault();
    leaveRoom();
    return;
  }

  if (!elements.onlineCard.hidden) {
    event.preventDefault();
    returnToMainMenu();
  }
});
elements.roomInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') joinRoom();
});
elements.roomInput.addEventListener('input', () => {
  elements.roomInput.value = elements.roomInput.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6);
});
elements.copyButton.addEventListener('click', copyInvite);
elements.leaveButton.addEventListener('click', (event) => {
  event.preventDefault();

  if (hasEnteredRoom || currentRoomCode || localPlayerSlot !== null || !elements.roomCard.hidden || game) {
    leaveRoom();
    return;
  }

  if (!elements.onlineCard.hidden) {
    returnToMainMenu();
    return;
  }

  window.close();
  if (!window.closed && window.history.length > 1) window.history.back();
});
elements.fullscreenButton.addEventListener('click', toggleFullscreen);
updateFullscreenButton();

const inviteCode = new URLSearchParams(window.location.search).get('room');
if (inviteCode && /^[A-HJ-NP-Z2-9]{6}$/i.test(inviteCode)) {
  elements.roomInput.value = inviteCode.toUpperCase();
  openOnlineMenu();
  setHomeStatus('Друг отправил тебе приглашение. Нажми «Войти».');
}
