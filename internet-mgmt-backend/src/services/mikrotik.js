import { Agent, fetch as undiciFetch } from 'undici';
import { env } from '../config/env.js';
import { toRouterTime } from '../utils/time.js';

// Talks to the RouterOS v7 REST API (https://<router>/rest). No third-party RouterOS client needed.
const base = `${env.MIKROTIK_URL.replace(/\/$/, '')}/rest`;
const auth = 'Basic ' + Buffer.from(`${env.MIKROTIK_USER}:${env.MIKROTIK_PASSWORD}`).toString('base64');
const dispatcher = new Agent({ connect: { rejectUnauthorized: !env.MIKROTIK_INSECURE_TLS } });

export class MikrotikError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'MikrotikError';
    this.status = status;
  }
}

async function rest(method, path, body) {
  let res;
  try {
    res = await undiciFetch(`${base}${path}`, {
      method,
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      dispatcher,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    throw new MikrotikError(`Router unreachable: ${err.cause?.code || err.message}`, 503);
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || res.statusText;
    throw new MikrotikError(`RouterOS ${res.status}: ${msg}`, res.status);
  }
  return data;
}

const enc = encodeURIComponent;

export async function routerStatus() {
  const [identity, resource] = await Promise.all([rest('GET', '/system/identity'), rest('GET', '/system/resource')]);
  return { identity: identity?.name, version: resource?.version, uptime: resource?.uptime, cpuLoad: resource?.['cpu-load'] };
}

export async function findHotspotUser(name) {
  const rows = await rest('GET', `/ip/hotspot/user?name=${enc(name)}`);
  return Array.isArray(rows) ? rows[0] : null;
}

export async function createHotspotUser({ name, password, profile, minutes, dataLimitMb, mac, comment }) {
  const body = {
    name,
    password,
    profile: profile || env.MIKROTIK_DEFAULT_PROFILE,
    'limit-uptime': toRouterTime(minutes),
    comment: comment || '',
  };
  if (dataLimitMb) body['limit-bytes-total'] = String(Math.round(dataLimitMb * 1024 * 1024));
  if (mac) body['mac-address'] = mac;
  return rest('PUT', '/ip/hotspot/user', body);
}

export async function listActiveSessions() {
  return rest('GET', '/ip/hotspot/active');
}

export async function kickUser(name) {
  const rows = await rest('GET', `/ip/hotspot/active?user=${enc(name)}`);
  for (const row of Array.isArray(rows) ? rows : []) {
    await rest('DELETE', `/ip/hotspot/active/${enc(row['.id'])}`);
  }
}

// Disconnect any live session and delete the account so it cannot log in again.
export async function removeHotspotUser(name) {
  await kickUser(name);
  const user = await findHotspotUser(name);
  if (user) await rest('DELETE', `/ip/hotspot/user/${enc(user['.id'])}`);
}
