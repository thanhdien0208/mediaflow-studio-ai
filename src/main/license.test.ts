import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildMachineRequest, evaluateLicense, LICENSE_PRODUCT_ID } from './license';
import { MediaStore } from './store';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const trustedKey = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const machineHash = 'a'.repeat(64);
const now = Date.parse('2026-12-07T00:00:00Z');
const payload = {
  version: 1,
  product_id: LICENSE_PRODUCT_ID,
  machine_hash: machineHash,
  licensed_to: 'Khách thử nghiệm',
  plan_code: 'M01',
  not_before_utc: '2026-12-01T00:00:00Z',
  expires_at_utc: '2027-01-01T00:00:00Z' as string | null,
};

const encode = (data: typeof payload) => Buffer.from(JSON.stringify(data)).toString('base64url');
function issue(fields: Partial<typeof payload> = {}) {
  const encoded = encode({ ...payload, ...fields });
  const signature = sign('sha256', Buffer.from(encoded, 'base64url'), privateKey);
  return `LIC1.${encoded}.${signature.toString('base64url')}`;
}
const status = (key: string, at = now) => evaluateLicense(key, machineHash, 'LRQ1.test', at, trustedKey);

describe('License Studio desktop activation', () => {
  it('generates the request with the required product and machine hash', () => {
    const [prefix, encoded, checksum] = buildMachineRequest(machineHash, '0.2.2').split('.');
    expect(prefix).toBe('LRQ1');
    expect(checksum).toMatch(/^[a-f0-9]{8}$/);
    expect(JSON.parse(Buffer.from(encoded, 'base64url').toString())).toMatchObject({
      version: 1, product_id: LICENSE_PRODUCT_ID, machine_hash: machineHash, runtime_version: '0.2.2',
    });
  });

  it('accepts a matching signed license and stores the original key for revalidation', () => {
    const db = new MediaStore(':memory:');
    try {
      expect(status(db.getLicense()).active).toBe(false);
      const key = issue();
      db.saveLicense(key);
      expect(status(db.getLicense())).toMatchObject({ active: true, plan: 'M01', licensedTo: payload.licensed_to, daysRemaining: 25 });
      const lifetime = status(issue({ expires_at_utc: null }), Date.parse('2050-01-01T00:00:00Z'));
      expect(lifetime.active).toBe(true);
      expect(lifetime.daysRemaining).toBeUndefined();
    } finally { db.close(); }
  });

  it('rejects tampered keys and valid signatures issued for another machine or product', () => {
    const signature = issue().split('.')[2];
    expect(status(`LIC1.${encode({ ...payload, plan_code: 'LIFETIME' })}.${signature}`).active).toBe(false);
    expect(status(issue({ machine_hash: 'b'.repeat(64) })).message).toContain('thiết bị khác');
    expect(status(issue({ product_id: 'other.app' })).message).toContain('không được cấp');
  });

  it('blocks future activation and locks an existing license at the expiry instant', () => {
    expect(status(issue({ not_before_utc: '2026-12-08T00:00:00Z' })).active).toBe(false);
    expect(status(issue(), Date.parse(payload.expires_at_utc!))).toMatchObject({ active: false, expiresAt: payload.expires_at_utc });
  });
});
