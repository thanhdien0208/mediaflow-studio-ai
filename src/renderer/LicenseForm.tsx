import { useState, type FormEvent } from 'react';
import { CalendarDays, Check, Clock3, Copy, KeyRound, LifeBuoy, ShieldCheck, ShieldOff, Tag } from 'lucide-react';
import type { LicenseStatus } from '../shared/types';

const planNames: Readonly<Record<string, string>> = {
  TRIAL_7D: 'Dùng thử 7 ngày',
  M01: '1 tháng',
  M03: '3 tháng',
  M06: '6 tháng',
  M12: '12 tháng',
  M24: '24 tháng',
  M36: '36 tháng',
  LIFETIME: 'Vĩnh viễn',
};

const expiryFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium', timeStyle: 'short',
});

export function LicenseForm({ status, onActivated }: {
  status: LicenseStatus;
  onActivated: (status: LicenseStatus) => void;
}) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const owner = status.licensedTo?.trim();
  const expiry = status.expiresAt ? expiryFormat.format(new Date(status.expiresAt)) : 'Vĩnh viễn';
  const days = status.daysRemaining;
  const showWarning = status.active && days !== undefined && days <= 30;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!key.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const activated = await window.mediaflow.activateLicense(key.trim());
      setKey('');
      onActivated(activated);
    } catch (reason) {
      setError(reason instanceof Error
        ? reason.message.replace(/^Error invoking remote method '[^']+': (?:Error|ZodError): /, '')
        : 'Không thể kích hoạt bản quyền.');
    } finally {
      setBusy(false);
    }
  }

  async function copyRequest() {
    setError('');
    try {
      await window.mediaflow.copyLicenseRequest();
      setCopied(true);
    } catch {
      setError('Không thể sao chép. Bạn có thể chọn và sao chép mã yêu cầu trong ô bên dưới.');
    }
  }

  return <div className="license-page">
    <section className={`license-summary${status.active ? ' is-active' : ''}`} aria-label="Trạng thái bản quyền">
      <div className="license-identity">
        <div className="license-shield" aria-hidden="true">{status.active ? <ShieldCheck /> : <ShieldOff />}</div>
        <div className="license-identity-text">
          <span className="license-badge">{status.active ? 'Đã kích hoạt' : status.plan ? 'Đã hết hạn' : 'Chưa kích hoạt'}</span>
          {owner ? <><p className="license-owner-label">Được cấp cho</p><h3>{owner}</h3></>
            : <h3>{status.active ? 'MediaFlow Studio AI' : 'Cần key bản quyền'}</h3>}
        </div>
      </div>
      {status.plan && <dl className="license-details">
        <div><dt><Tag aria-hidden="true" /> Gói bản quyền</dt>
          <dd>{Object.hasOwn(planNames, status.plan) ? planNames[status.plan] : status.plan}</dd></div>
        <div><dt><CalendarDays aria-hidden="true" /> {status.expiresAt ? 'Hết hạn lúc' : 'Thời hạn'}</dt>
          <dd>{status.expiresAt ? <time dateTime={status.expiresAt}>{expiry}</time> : expiry}</dd></div>
      </dl>}
      {!status.active && <p className="license-inactive-message" role="status">{status.message}</p>}
    </section>
    {showWarning && <div className={`license-warning${days <= 7 ? ' is-urgent' : ''}`} role="status">
      <Clock3 aria-hidden="true" />
      <div><strong>{days === 1 ? 'Bản quyền hết hạn trong 24 giờ' : `Bản quyền còn ${days} ngày`}</strong>
        <p>Nhập key gia hạn trước thời điểm hết hạn để tiếp tục sử dụng.</p></div>
    </div>}
    {status.requestCode && <section className="license-renewal" aria-label={status.active ? 'Gia hạn bản quyền' : 'Nhập key kích hoạt'}>
      <div className="license-request">
        <label htmlFor="license-request-code">Mã yêu cầu của máy</label>
        <p>Dùng mã LRQ1 trên trang đơn hàng hoặc gửi cho nhà phát hành để nhận key.</p>
        <textarea id="license-request-code" rows={2} value={status.requestCode} readOnly spellCheck={false} />
        <button className="secondary-button" type="button" onClick={() => void copyRequest()}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Đã sao chép mã' : 'Sao chép mã'}</span>
        </button>
      </div>
      <form className="license-key-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="license-key">{status.active ? 'Key gia hạn' : 'Key bản quyền'}</label>
        <p>Dán đầy đủ key bắt đầu bằng LIC1.</p>
        <textarea id="license-key" rows={2} maxLength={32768} value={key} placeholder="LIC1.…"
          onChange={(event) => setKey(event.target.value)} spellCheck={false} />
        <button className="primary-button" type="submit" disabled={busy || !key.trim()}>
          <KeyRound aria-hidden="true" /> {busy ? 'Đang kiểm tra…' : status.active ? 'Cập nhật key' : 'Kích hoạt'}
        </button>
      </form>
    </section>}
    {error && <p className="management-error" role="alert">{error}</p>}
    <footer className="license-support"><LifeBuoy aria-hidden="true" /> Hỗ trợ bản quyền <span>ĐiềnNT · 0933934123</span></footer>
  </div>;
}
