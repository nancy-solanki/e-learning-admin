import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { api, authTransport, resetCsrf } from '../../src/api/axios';
import {
  auditActions,
  auditCategories,
  formatAuditValue,
  getAuditEntry,
  listAuditEntries,
} from '../../src/api/services/audit';
import { clearSessionCache } from '../../src/state/session';

const originalAdapter = api.defaults.adapter;

function response(data: unknown, config: InternalAxiosRequestConfig) {
  return {
    data,
    config,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
  };
}

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  clearSessionCache();
  resetCsrf();
  authTransport.defaults.adapter = async (config) =>
    response({ csrfToken: 'csrf' }, config);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  clearSessionCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('audit API', () => {
  it('lists entries with every filter, the page, and cancellation', async () => {
    const filters = {
      category: 'moderation' as const,
      action: 'course.rejected',
      outcome: 'failure' as const,
      actor: 'user-1',
      target_type: 'course',
      target_id: 'course-1',
      created_at_after: '2026-12-01',
      created_at_before: '2026-12-07',
      search: 'python',
      ordering: 'created_at' as const,
    };
    const page = { count: 0, next: null, previous: null, results: [] };
    const signal = new AbortController().signal;
    api.defaults.adapter = async (config) => {
      expect(config.method).toBe('get');
      expect(config.url).toBe('/api/v1/audit/');
      expect(config.params).toEqual({ ...filters, page: 3 });
      expect(config.signal).toBe(signal);
      return response(page, config);
    };
    await expect(listAuditEntries(filters, 3, signal)).resolves.toEqual(page);
  });

  it('reads one entry with an encoded id', async () => {
    const entry = { id: 'a/b' };
    api.defaults.adapter = async (config) => {
      expect(config.url).toBe('/api/v1/audit/a%2Fb/');
      return response(entry, config);
    };
    await expect(getAuditEntry('a/b')).resolves.toEqual(entry);
  });

  it('groups each action under a known category without duplicates', () => {
    const values = Object.values(auditActions)
      .flat()
      .map((action) => action.value);
    expect(new Set(values).size).toBe(values.length);
    expect(Object.keys(auditActions).sort()).toEqual(
      auditCategories.map((category) => category.value).sort(),
    );
    expect(auditActions.auth.map((action) => action.value)).toContain(
      'auth.login_failed',
    );
    expect(auditActions.moderation.map((action) => action.value)).toContain(
      'course.rejected',
    );
  });

  it('formats recorded values for display', () => {
    expect(formatAuditValue(null)).toBe('—');
    expect(formatAuditValue(undefined)).toBe('—');
    expect(formatAuditValue('')).toBe('—');
    expect(formatAuditValue(true)).toBe('Yes');
    expect(formatAuditValue(false)).toBe('No');
    expect(formatAuditValue(12.5)).toBe('12.5');
    expect(formatAuditValue('[redacted]')).toBe('[redacted]');
    expect(formatAuditValue(['admin', 'instructor'])).toBe(
      '["admin","instructor"]',
    );
    expect(formatAuditValue({ id: 1 })).toBe('{"id":1}');
  });
});
