const configuredNetworkUrl = import.meta.env.VITE_NETWORK_URL;

const deployedNetworkUrl = 'wss://star-wars-duel-network.starwars-duel-arena-7k4m2.workers.dev';

function normalizeWebSocketUrl(value) {
  return value
    .trim()
    .replace(/^https:/i, 'wss:')
    .replace(/^http:/i, 'ws:')
    .replace(/\/+$/, '');
}

// Local overrides are allowed only during development. A production build
// always connects to the deployed Worker, even if a stale .env.local exists.
export const NETWORK_URL = import.meta.env.DEV
  ? configuredNetworkUrl
    ? normalizeWebSocketUrl(configuredNetworkUrl)
    : 'ws://127.0.0.1:8787'
  : deployedNetworkUrl;
