import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { RouterLog } from '../models/index.js';

const BASE_URL = config.MIKROTIK_URL.replace(/\/$/, '');
const AUTH = Buffer.from(`${config.MIKROTIK_USER}:${config.MIKROTIK_PASSWORD}`).toString('base64');

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const start = Date.now();
  let success = false;
  let response = null;
  let error = null;

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Authorization': `Basic ${AUTH}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...options.headers,
      },
      // RouterOS REST API often uses self-signed certs
      ...(config.NODE_ENV !== 'production' && { agent: false }),
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    response = { status: res.status, data };
    success = res.ok;

    if (!res.ok) {
      error = `HTTP ${res.status}: ${text}`;
      logger.warn({ path, status: res.status, response: data }, 'MikroTik API error');
    }

    return { success, data, status: res.status, error };
  } catch (err) {
    error = err.message;
    logger.error({ err, path }, 'MikroTik request failed');
    return { success: false, data: null, status: 0, error };
  } finally {
    const durationMs = Date.now() - start;
    await RouterLog.create({
      action: options.method?.toLowerCase() || 'get',
      targetType: 'system',
      targetId: path,
      payload: options.body ? JSON.parse(options.body) : undefined,
      response,
      success,
      error,
      durationMs,
      initiatedBy: 'system',
    }).catch(() => {}); // Fire and forget logging
  }
}

export const mikrotik = {
  async testConnection() {
    return request('/rest/system/resource');
  },

  async getIdentity() {
    return request('/rest/system/identity');
  },

  async getHotspotUsers(profile) {
    const query = profile ? `?profile=${encodeURIComponent(profile)}` : '';
    return request(`/rest/ip/hotspot/user${query}`);
  },

  async getActiveUsers() {
    return request('/rest/ip/hotspot/active');
  },

  async getUserProfiles() {
    return request('/rest/ip/hotspot/user/profile');
  },

  async createHotspotUser(userData) {
    return request('/rest/ip/hotspot/user/add', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  },

  async updateHotspotUser(username, userData) {
    return request(`/rest/ip/hotspot/user/set`, {
      method: 'POST',
      body: JSON.stringify({ '.id': username, ...userData }),
    });
  },

  async removeHotspotUser(username) {
    return request('/rest/ip/hotspot/user/remove', {
      method: 'POST',
      body: JSON.stringify({ '.id': username }),
    });
  },

  async disableHotspotUser(username) {
    return request('/rest/ip/hotspot/user/disable', {
      method: 'POST',
      body: JSON.stringify({ '.id': username }),
    });
  },

  async enableHotspotUser(username) {
    return request('/rest/ip/hotspot/user/enable', {
      method: 'POST',
      body: JSON.stringify({ '.id': username }),
    });
  },

  async getActiveUserByName(username) {
    const res = await request(`/rest/ip/hotspot/active?user=${encodeURIComponent(username)}`);
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      return { success: true, data: res.data[0] };
    }
    return { success: false, data: null, error: 'User not active' };
  },

  async logoutActiveUser(username) {
    const active = await this.getActiveUserByName(username);
    if (active.success && active.data?.['.id']) {
      return request('/rest/ip/hotspot/active/remove', {
        method: 'POST',
        body: JSON.stringify({ '.id': active.data['.id'] }),
      });
    }
    return { success: false, error: 'User not found in active sessions' };
  },

  async createUserProfile(profileData) {
    return request('/rest/ip/hotspot/user/profile/add', {
      method: 'POST',
      body: JSON.stringify(profileData),
    });
  },
};

export async function syncHotspotUserToRouter(hotspotUser) {
  const userData = {
    name: hotspotUser.username,
    password: hotspotUser.password,
    profile: hotspotUser.profile,
    'limit-uptime': formatUptime(hotspotUser.limitUptime),
    'shared-users': '1',
  };

  if (hotspotUser.macAddress) {
    userData['mac-address'] = hotspotUser.macAddress;
  }

  // Check if user exists
  const existing = await mikrotik.getHotspotUsers(hotspotUser.profile);
  const exists = existing.success && Array.isArray(existing.data) &&
    existing.data.some(u => u.name === hotspotUser.username);

  let result;
  if (exists) {
    result = await mikrotik.updateHotspotUser(hotspotUser.username, userData);
  } else {
    result = await mikrotik.createHotspotUser(userData);
  }

  return result;
}

export async function removeHotspotUserFromRouter(username) {
  return mikrotik.removeHotspotUser(username);
}

export async function disableHotspotUserOnRouter(username) {
  return mikrotik.disableHotspotUser(username);
}

export async function enableHotspotUserOnRouter(username) {
  return mikrotik.enableHotspotUser(username);
}

export async function logoutUserFromRouter(username) {
  return mikrotik.logoutActiveUser(username);
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (secs || parts.length === 0) parts.push(`${secs}s`);

  return parts.join(' ');
}