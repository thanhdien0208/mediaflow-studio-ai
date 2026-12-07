import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { crc32 } from 'node:zlib';
import { z } from 'zod';
import type { LicenseStatus } from '../shared/types';

export const LICENSE_PRODUCT_ID = 'diennt.app_mediaflow';
export const MAX_LICENSE_LENGTH = 32768;

// License Studio issuer public key, shared with the other desktop products.
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEbFG5lnVL5h3TgejBD6hbwcosaVPX
fXuAGFYMOhISek7stoKAlg0i2mEiokZf+SRFR538yR28olz7RfBYCO7wNg==
-----END PUBLIC KEY-----`;

const utc = z.iso.datetime({ precision: 0 });
const payloadSchema = z.object({
  version: z.literal(1),
  product_id: z.string(),
  machine_hash: z.string().regex(/^[a-f0-9]{64}$/i),
  licensed_to: z.string(),
  plan_code: z.string().min(1),
  not_before_utc: utc,
  expires_at_utc: utc.nullable(),
});

export function readMachineHash(): string {
  const options = { encoding: 'utf8' as const, windowsHide: true, timeout: 5000 };
  let machineId: string | undefined;
  if (process.platform === 'win32') {
    const output = execFileSync('reg.exe', [
      'query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64',
    ], options);
    machineId = /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(output)?.[1];
  } else if (process.platform === 'darwin') {
    const output = execFileSync('/usr/sbin/ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], options);
    machineId = /"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(output)?.[1];
  } else {
    machineId = readFileSync('/etc/machine-id', 'utf8');
  }
  if (!machineId?.trim()) throw new Error('Không đọc được mã định danh thiết bị.');
  return createHash('sha256')
    .update(`${LICENSE_PRODUCT_ID}\0${process.platform}\0${machineId.trim().toLowerCase()}`)
    .digest('hex');
}

export function buildMachineRequest(machineHash: string, version: string): string {
  const payload = Buffer.from(JSON.stringify({
    version: 1,
    request_id: randomBytes(8).toString('hex'),
    product_id: LICENSE_PRODUCT_ID,
    machine_hash: machineHash,
    machine_label: hostname(),
    created_at_utc: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    runtime_version: version,
  }));
  const checksum = crc32(payload).toString(16).padStart(8, '0');
  return `LRQ1.${payload.toString('base64url')}.${checksum}`;
}

export function evaluateLicense(text: string, machineHash: string, requestCode: string,
  now = Date.now(), publicKey = PUBLIC_KEY): LicenseStatus {
  const base = { requestCode };
  if (!text) return { ...base, active: false, message: 'Hãy sao chép mã yêu cầu để nhận key bản quyền cho máy này.' };

  let payload: z.infer<typeof payloadSchema>;
  try {
    const parts = /^LIC1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(text);
    if (text.length > MAX_LICENSE_LENGTH || !parts) throw new Error('Format');
    const bytes = Buffer.from(parts[1], 'base64url');
    const signature = Buffer.from(parts[2], 'base64url');
    if (bytes.toString('base64url') !== parts[1] || signature.toString('base64url') !== parts[2] ||
      !verify('sha256', bytes, { key: publicKey, dsaEncoding: 'der' }, signature)) {
      throw new Error('Signature');
    }
    payload = payloadSchema.parse(JSON.parse(bytes.toString('utf8')));
  } catch {
    return { ...base, active: false, message: 'Key bản quyền sai định dạng hoặc chữ ký không hợp lệ.' };
  }

  if (payload.product_id !== LICENSE_PRODUCT_ID) {
    return { ...base, active: false, message: 'Key này không được cấp cho MediaFlow Studio AI.' };
  }
  if (payload.machine_hash.toLowerCase() !== machineHash) {
    return { ...base, active: false, message: 'Key này được cấp cho thiết bị khác.' };
  }
  if (now < Date.parse(payload.not_before_utc)) {
    return { ...base, active: false, message: 'Key chưa đến ngày hiệu lực. Hãy kiểm tra ngày giờ của máy.' };
  }

  const expiresAt = payload.expires_at_utc;
  const details = { licensedTo: payload.licensed_to, plan: payload.plan_code, expiresAt };
  if (expiresAt && now >= Date.parse(expiresAt)) {
    return { ...base, ...details, active: false, message: 'Bản quyền đã hết hạn. Hãy nhập key gia hạn.' };
  }
  const daysRemaining = expiresAt ? Math.ceil((Date.parse(expiresAt) - now) / 86400000) : undefined;
  return {
    ...base, ...details, active: true, daysRemaining,
    message: 'Bản quyền đang hoạt động.',
  };
}
