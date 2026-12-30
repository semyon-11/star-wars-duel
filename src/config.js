const configuredNetworkUrl = import.meta.env.VITE_NETWORK_URL;

function normalizeWebSocketUrl(value) {
  return value
    .trim()
    .replace(/^https:/i, 'wss:')
    .replace(/^http:/i, 'ws:')
    .replace(/\/+$/, '');
}

export const NETWORK_URL = configuredNetworkUrl
  ? normalizeWebSocketUrl(configuredNetworkUrl)
  : import.meta.env.DEV
    ? 'ws://127.0.0.1:8787'
    : '';
