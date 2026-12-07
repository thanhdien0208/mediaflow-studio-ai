# Hướng dẫn tích hợp API License Studio — MediaFlow Studio AI

Mục tiêu: sau khi khách hàng thanh toán xong trên web bán hàng của bạn, hiển thị một ô nhập
"Mã yêu cầu từ máy khách (LRQ1...)" — khách dán mã do phần mềm desktop của họ sinh ra, web của
bạn gọi API dưới đây để lấy ngay key bản quyền đã ký, chỉ cho phép lấy **đúng một lần** cho mỗi
đơn hàng/gói đã mua.

## 1. Thông tin kết nối

- Endpoint: `POST https://license-studio.diennt.com/api/v1/licenses/issue`
- Client Key: `buysoft_prod`
- Client Secret: đã cấp riêng lúc tạo client này — lưu vào biến môi trường phía server của bạn
  (vd. `LICENSE_STUDIO_CLIENT_SECRET`), **không hiện lại được lần thứ hai**, không hard-code vào code.
- ProductId cần cấp: `diennt.app_mediaflow`

Ngoài ra có `GET https://license-studio.diennt.com/api/v1/products` (ký HMAC như mục 2, body rỗng) trả về đúng danh sách
ProductId mà client này được cấp quyền — dùng để hiển thị dropdown chọn ProductId trong trang quản
trị sản phẩm của bạn thay vì gõ tay.

## 2. Cách ký request (bắt buộc, chống giả mạo)

Mỗi request cần 4 header, tính chữ ký bằng HMAC-SHA256 trên chuỗi ghép theo đúng thứ tự sau
(phân cách bằng `\n`):

```
METHOD (luôn là "POST")
PATH (luôn là "/api/v1/licenses/issue")
TIMESTAMP (unix time hiện tại, dạng chuỗi số)
NONCE (chuỗi ngẫu nhiên, hex, tối thiểu 16 ký tự — sinh mới mỗi request)
RAW_BODY (chuỗi JSON body, y hệt bytes sẽ gửi đi)
```

```php
$timestamp = (string) time();
$nonce = bin2hex(random_bytes(16));
$body = json_encode($payload); // giữ nguyên biến này, đừng json_encode lại lần 2 trước khi gửi
$stringToSign = "POST\n/api/v1/licenses/issue\n{$timestamp}\n{$nonce}\n{$body}";
$signature = hash_hmac('sha256', $stringToSign, $clientSecret);

$headers = [
    'Content-Type: application/json',
    'X-Client-Key: buysoft_prod',
    'X-Timestamp: ' . $timestamp,
    'X-Nonce: ' . $nonce,
    'X-Signature: ' . $signature,
];
```

Request quá 5 phút lệch giờ, hoặc nonce bị dùng lại, hoặc chữ ký sai đều bị từ chối — không cần
tự dò lỗi thêm, API sẽ trả `status` tương ứng (xem bảng lỗi bên dưới).

## 3. Nội dung request (JSON body)

```json
{
  "product_id": "diennt.app_mediaflow",
  "plan_code": "M12",
  "licensed_to": "Tên hoặc email khách hàng",
  "machine_request": "LRQ1....",
  "external_order_ref": "ma-don-hang-hoac-id-duy-nhat-cua-ban",
  "note": "tuỳ chọn"
}
```

- `plan_code`: đúng gói khách đã mua — dùng mã bạn đã bán (TRIAL_7D, M01, M03, M06, M12, M24, M36,
  LIFETIME), **không để khách tự chọn**, lấy từ đơn hàng đã thanh toán phía bạn.
- `machine_request`: dán nguyên văn mã khách đưa (bắt đầu bằng `LRQ1.`).
- `external_order_ref`: **bắt buộc phải duy nhất cho từng lượt được phép lấy key** (vd. id dòng
  license/order-item trong hệ thống bạn) — đây là chốt chặn "chỉ cho tạo 1 lần duy nhất". Gọi lại
  với đúng `external_order_ref` cũ sẽ nhận lại CÙNG một key (`already_issued: true`), không tạo key mới.

## 4. Phản hồi thành công

```json
{
  "status": "success",
  "already_issued": false,
  "license_id": "...",
  "license_text": "LIC1....",
  "plan_code": "M12",
  "expires_at_utc": "2027-09-18 00:00:00",
  "machine_hash": "a50dd2bc1eecb5b17ca797c4d5c2196035f519a791b40b16a526b9fc578c8683",
  "receipt_text": "================================================
BIÊN NHẬN CẤP KEY BẢN QUYỀN
================================================
..."
}
```

`machine_hash` là mã máy đã được giải mã từ `machine_request` gửi lên — lưu lại và hiển thị cho
khách (vd. mục "Mã máy đã kích hoạt" trên trang quản lý license của bạn) để họ biết key đang gắn
với thiết bị nào, vì đây là license desktop (kích hoạt theo máy), không phải theo domain.

`receipt_text` là nội dung file .txt "biên nhận cấp key" sẵn sàng để lưu/tải cho khách — lưu lại
nguyên văn (không cần tự dựng lại định dạng) và cho khách tải làm file .txt khi cần, ví dụ ngay
cạnh nút tải key trên trang quản lý license của bạn.

Lưu `license_text` vào hệ thống của bạn và hiển thị cho khách — đó chính là key để họ dán vào
phần mềm desktop.

## 5. Các mã lỗi (`status`)

| status | Ý nghĩa | Việc cần làm |
|---|---|---|
| `unknown_client` / `invalid_signature` | Sai Client Key/Secret hoặc ký sai | Kiểm tra lại secret và cách ghép chuỗi ký |
| `invalid_timestamp` | Lệch giờ server > 5 phút | Đồng bộ NTP server của bạn |
| `replay_detected` | Nonce bị gửi lại | Sinh nonce mới cho mỗi lần gọi, không cache/replay request cũ |
| `rate_limited` | Gọi quá tần suất cho phép | Thêm độ trễ/retry backoff |
| `product_not_allowed` | ProductId không thuộc quyền của client này | Liên hệ để cấp thêm quyền, hoặc kiểm tra product_id gửi lên |
| `invalid_machine_request` | Mã LRQ1 sai định dạng/hỏng | Yêu cầu khách dán lại đúng nguyên văn mã |
| `product_mismatch` | Mã máy khách sinh cho sản phẩm khác | Báo khách kiểm tra đúng phần mềm |
| `automation_disabled` / `automation_not_configured` / `automation_key_outdated` | API tự động đang tắt hoặc cần cấu hình lại phía License Studio | Liên hệ quản trị License Studio |

## 6. Prompt cho AI lập trình (sao chép và dán cho Claude/ChatGPT/Copilot)

> Hãy thêm vào hệ thống bán hàng của tôi một chức năng: sau khi đơn hàng của khách đã thanh toán
> và sản phẩm là "MediaFlow Studio AI", hiển thị cho khách một ô nhập "Mã yêu cầu từ máy khách (LRQ1...)".
> Khi khách bấm gửi, gọi API `POST https://license-studio.diennt.com/api/v1/licenses/issue` với chữ ký HMAC-SHA256 như mô tả
> ở phần 2, `product_id = "diennt.app_mediaflow"`, `plan_code` lấy từ gói khách đã mua trong đơn hàng,
> `licensed_to` là tên/email khách, `machine_request` là nội dung ô nhập, `external_order_ref` là
> id duy nhất của dòng license/đơn hàng đó trong hệ thống của tôi (để đảm bảo mỗi đơn chỉ lấy được
> key đúng một lần — gọi lại cùng id phải trả về cùng key, không tạo key mới). Lưu `license_text`
> trả về vào CSDL và hiển thị cho khách kèm nút sao chép. Nếu API trả lỗi, hiển thị thông báo dễ
> hiểu tương ứng (xem bảng mã lỗi) thay vì để khách bấm gửi lại nhiều lần. Không lưu Client Secret
> trong code, chỉ đọc từ biến môi trường.

---
Sinh tự động từ trang "Quản lý API" của License Studio — có thể tạo lại bất cứ lúc nào.