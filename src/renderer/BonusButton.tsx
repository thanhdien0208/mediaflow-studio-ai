import { useEffect, useRef } from 'react';
import { Coffee, X } from 'lucide-react';

export function BonusButton() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coveredYouTube = useRef(false);

  function setYouTubeCovered(covered: boolean) {
    coveredYouTube.current = covered;
    void window.mediaflow.setYouTubeCovered(covered).catch(() => {});
  }

  useEffect(() => () => {
    if (coveredYouTube.current) {
      void window.mediaflow.setYouTubeCovered(false).catch(() => {});
    }
  }, []);

  return <>
    <button className="bonus-chip" type="button" aria-haspopup="dialog"
      onClick={() => {
        const dialog = dialogRef.current;
        if (!dialog || dialog.open) return;
        dialog.showModal();
        setYouTubeCovered(true);
      }}>
      <Coffee aria-hidden="true" /><span>Bonus</span>
    </button>
    <dialog ref={dialogRef} className="bonus-dialog" aria-labelledby="bonus-title" aria-describedby="bonus-intro"
      onClose={() => setYouTubeCovered(false)}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="bonus-card">
        <button className="icon-button bonus-close" type="button" aria-label="Đóng hộp thoại Bonus"
          onClick={() => dialogRef.current?.close()}><X aria-hidden="true" /></button>
        <div className="bonus-icon"><Coffee aria-hidden="true" /></div>
        <h2 id="bonus-title">Mời mình một ly cà phê nhé?</h2>
        <p id="bonus-intro">Mình bắt đầu làm MediaFlow như một dự án chia sẻ miễn phí. Nếu app giúp bạn xem và sắp xếp video tiện hơn, bạn có thể tặng mình vài đồng cà phê để có thêm động lực chăm chút bản sau.</p>
        <figure className="bonus-qr">
          <img src="./brand/bonus-vietqr.svg" width="225" height="225" alt="Mã VietQR chuyển khoản đến Nguyễn Thành Điền tại Vietcombank" />
          <figcaption>
            <strong>Nguyễn Thành Điền</strong>
            <span>Vietcombank · <span className="bonus-account">0511000404170</span></span>
          </figcaption>
        </figure>
        <p className="bonus-footer">Cà phê tùy tâm. Một lời góp ý cũng đủ làm mình vui cả buổi!</p>
      </div>
    </dialog>
  </>;
}
