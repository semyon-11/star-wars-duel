const configuredNetworkUrl = import.meta.env.VITE_NETWORK_URL;

const deployedNetworkUrl = 'wss://star-wars-duel-network.star-wars-duel-arena-7k4m2.workers.dev';

// Local development uses the local network server unless an environment
// variable is supplied. Production builds always have a public Worker fallback.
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
    : deployedNetworkUrl;
