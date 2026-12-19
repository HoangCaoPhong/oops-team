# B2B · Phạm vi và điều kiện mở điều phối

## Dùng được trong bản build

Trang chủ giới thiệu hai gói B2B. Vào `/b2b` để xem quyền lợi đề xuất và so sánh dự toán 3, 6 hoặc 12 tháng. Tổng trả trước chỉ hiển thị khi khoảng thời gian gồm các kỳ trọn vẹn, giả định giá mỗi kỳ giữ nguyên.

`/b2b/login` cho phép vào tài khoản demo Enterprise hoặc Professional Organizer. Khi đi từ nút chọn gói, trang đăng nhập giữ lại gói và kỳ đã chọn. Phiên demo lưu trong `sessionStorage`, còn lựa chọn gói lưu theo mã tổ chức demo trong `localStorage` và giữ lại sau khi đăng xuất. Liên kết Hustly Space vẫn mở trang đăng nhập bên ngoài. Bản demo chưa bán gói, cấp tích xanh, phân phối quảng cáo, tuyển dụng, thu tiền hay thay đổi O-Rank.

**Điều phối chuyên gia đang đóng.** Nút kiểm tra quyền gọi `POST /api/expert-requests` cùng nguồn. Node mặc định, Vite và hàm Vercel trả `503` và `Cache-Control: no-store`. Không có biến môi trường để mở quyền, không đọc hồ sơ demo làm danh tính. Bản sao tĩnh dùng memory router không gọi API này.

## Hai trang thử tính năng

- `/enterprise` dùng mã xác minh mẫu để mở bộ lọc ứng viên và thử lời mời tuyển dụng với hồ sơ demo.
- `/organizer` cho phép chọn tổ chức mẫu, thử mã xác minh, bật chiến dịch mẫu và mô phỏng kết nối chuyên gia.

Mở hai trang từ thẻ gói trên `/b2b`. Mỗi trang có trạng thái thử riêng và đặt lại khi rời trang hoặc tải lại. Thao tác trên các trang này không gọi API B2B.

## WIP · Gói theo tổ chức, chưa thu tiền

Bản WIP lấy nền điều phối và phiên `6f740ce`. Bản vá Claude `0001-feat-b2b-luu-goi-theo-to-chuc.patch` có đầu thư `ac0e205`. Ghi chú `ghi-chu-ban-va.md` ngày 19/12/2026 nêu nền `6d0712b`. Bản vá áp sạch trên cả hai nền, chỉ thêm [module gói](../src/features/b2b-plans/orgPlans.ts) và [12 kiểm thử](../scripts/b2b-org-plans.test.mjs). Commit local `05f9763` giữ nguyên hai tệp. Không có object gốc `ac0e205` để xác minh trực tiếp quan hệ cha.

| Phần                            | Trạng thái bàn giao                                                                                                                                                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trang `/b2b`                    | So sánh dự toán, đăng nhập demo và lưu lựa chọn gói. Nút 3/6/12 tháng chỉ đổi khoảng tính.                                                                                                                                                          |
| Mock gói Enterprise             | `business`, 499.000 ₫/tháng hoặc 4.990.000 ₫/năm.                                                                                                                                                                                                   |
| Mock gói Professional Organizer | `organizer`, 199.000 ₫/tháng hoặc 499.000 ₫/3 tháng.                                                                                                                                                                                                |
| Phiên và quyền                  | Lựa chọn luôn có `billing: 'not-charged'`. Không gọi thanh toán, cấp quyền, thay đổi O-Rank hoặc mở API. [Điều kiện giao dịch](b2b-auth.md) vẫn còn hiệu lực.                                                                                       |
| Tìm/lọc                         | [API tìm ứng viên](talent-search.md) mặc định trả `503` cho POST. Chỉ dùng hồ sơ và phiên giả trong test. Lọc theo tiêu chí người dùng chọn, sắp theo `handle`. Không chấm điểm, xếp hạng hay quyết định tuyển dụng. Chưa nối giao diện Enterprise. |

Trang dùng chung danh mục giá với module lưu gói. `getOrgPlan` và `chooseOrgPlan` chỉ nhận hai mã tổ chức demo trong luồng này.

Mock lưu theo cặp loại và mã tổ chức trong `localStorage` tại `hustly-b2b-org-plans-v1`. Dữ liệu nằm trong cùng trình duyệt và origin, có thể bị sửa hoặc xóa, không đồng bộ giữa thiết bị. Không dùng nó làm bằng chứng thanh toán, danh tính hay tư cách thành viên. `business` trong mock và `enterprise` trong bộ xác minh thuộc hai giao diện khác nhau. Phiên demo độc lập với phiên xác thực và quyền tổ chức ở máy chủ.

## WIP · Lời mời tuyển dụng (E4)

`POST /api/recruitment-invitations` mặc định trả `503 not_enabled` và `Cache-Control: no-store` cho cả tạo và xem. [Hợp đồng E4](recruitment-invitations.md) chỉ cho phép ghi nhận và liệt kê lời mời của chính tổ chức. Trạng thái luôn là `recorded`, `delivery: "not-sent"`. Không gửi tin, chấm điểm, chọn ứng viên hay quyết định tuyển dụng.

**Dữ liệu giả.** Chỉ kiểm thử mới truyền phiên, hồ sơ, kho trong bộ nhớ và hạn mức giả vào E4. Trang Enterprise chưa nối API. Lựa chọn gói trong trình duyệt không cấp quyền. E4 và tìm ứng viên dựng `verify` từ cùng cổng phiên với điều phối qua [phiên và thành viên dùng chung](b2b-access.md), nhưng chưa có nguồn thật nên vẫn đóng.

**Quy tắc chặt tạm thời, chờ nhóm chốt.** Mỗi tổ chức chỉ có một lời mời cho mỗi ứng viên. Thử lại cùng nội dung trả bản cũ, đổi nội dung trả `409`. Chưa mở mời lại sau từ chối. Bộ lọc chặn các mẫu email và số điện thoại nhận diện được. Tổ chức chưa xác minh hoặc bị thu hồi không được tạo hoặc xem lời mời cũ.

**Trước khi mở** cần xác minh doanh nghiệp, quyền thành viên và quyền theo gói, nguồn hồ sơ có sự đồng ý của ứng viên, kho lưu bền và chính sách giữ/xóa. Cần bảo đảm quyền và sự đồng ý còn hiệu lực khi ghi, chốt hạn mức và kiểm duyệt, hoàn thiện giao diện hai phía và quy trình phản hồi. Việc gửi thông báo thuộc phạm vi riêng.

## Phần đã triển khai sau cổng quyền

Ban tổ chức chọn đối tác đã duyệt, cuộc thi, vai trò, kỹ năng và hạn. Doanh nghiệp đề xuất chuyên gia và giờ. Ban tổ chức có thể đổi giờ. Đổi chuyên gia hoặc giờ sẽ hủy cả hai xác nhận cũ. Chỉ chốt khi hai người được chỉ định xác nhận riêng trên cùng đề xuất. Mỗi bên có thể từ chối trước khi chốt. Giờ phải ở tương lai, đến hết ngày hạn theo giờ Hà Nội. Chốt lịch chỉ ghi trạng thái, không gửi tin hay thêm vào lịch ngoài.

## Phiên, người đang hiển thị và ghi dữ liệu

1. Node nhận `createServer({ auth, store })`. Handler dựng bộ xác minh từ [hợp đồng phiên và quyền](b2b-auth.md). Truyền thẳng `verifyOrganization`, kho cũ chỉ có `create/update` hoặc SQLite đơn lẻ đều không mở được API. Không có cấu hình mặc định cho phiên hoặc kho.
2. Mỗi lần ghi, client gửi `expectedSubject` cùng `expectedOrganizer` khi tạo, hoặc `expectedOrganization` khi đề xuất, xác nhận và từ chối. Các giá trị lấy từ danh sách đang hiển thị, chỉ để đối chiếu. Máy chủ xác định danh tính từ phiên và từ chối nếu lệch hoặc thiếu. Hai người đều được đọc cùng đề xuất vẫn không thể xác nhận thay nhau bằng cách đổi phiên trong tab cũ.
3. Khi tải lại, nếu doanh nghiệp đang chọn không còn trong danh sách, biểu mẫu bỏ chọn và yêu cầu chọn lại. Khi đổi tổ chức hoặc người dùng, nội dung biểu mẫu cũ được xóa. Dữ liệu trong trang được gỡ khi hết hạn hoặc có lỗi quyền. Thu hồi sớm được nhận biết ở lần gọi kế tiếp.
4. Chỉ người tạo và người được chỉ định ở phía đối tác có quyền đọc hay sửa khi cả hai phân công vẫn hợp lệ. Chưa có chuyển giao. Kho lọc theo tổ chức và người. Handler đối chiếu thêm quan hệ, hai người phụ trách và phiên bản bản ghi. Xung đột trả `409`.
5. Khi mất phản hồi tạo, trình duyệt tự thử lại tối đa một lần với cùng nội dung và `submissionId` trong phiên hiển thị còn hạn. Tạo mới sau khi tải lại dùng mã khác. **Nếu vừa gửi thay đổi rồi gặp 401 hoặc mất phản hồi, đăng nhập lại nếu cần và kiểm tra danh sách trước khi thử tiếp.** Giao dịch có thể đã commit trước khi máy chủ kiểm hạn lần cuối.

## Kiểm tra cục bộ

Dùng Node 24 có `DatabaseSync.setAuthorizer` (từ 24.10). Chạy `npm run check`, `node --test --test-concurrency=1 scripts/*.test.mjs` và `npm run test:ui`. Để kiểm riêng sau build, chạy `node --test scripts/b2b-org-plans.test.mjs scripts/b2b-auth.test.mjs scripts/expert-requests.test.mjs scripts/talent-search.test.mjs scripts/recruitment.test.mjs` và `node scripts/ui-expert-requests.mjs`.

[scripts/expert-fixture.mjs](../scripts/expert-fixture.mjs) chỉ cấp dữ liệu giả cho test. Playwright dùng hai ngữ cảnh trình duyệt, chặn nguồn ngoài và ánh xạ đúng origin HTTP loopback sang origin HTTPS giả trong test. API test dùng hai luồng Node và tệp SQLite tạm, kiểm ghi đồng thời, thử lại, lỗi sau UPDATE và khóa cản COMMIT. Kiểm lại dữ liệu lưu sau mỗi ca hết hạn ở ranh giới commit. **Quyền thử nằm trong bộ nhớ, ngoài giao dịch SQLite.** Chưa chứng minh thu hồi nguyên tử hoặc độ bền đa máy.

## Trước khi mở trên website

1. Duyệt nội dung, cách so sánh giá và chính sách giới hạn một người điều phối mỗi bên. Chốt đích GitHub và môi trường website theo quy trình trong [CONTRIBUTING](../CONTRIBUTING.md).
2. Nối phiên máy chủ, chống giả mạo yêu cầu, kiểm thành viên và đối tác hai chiều. Kiểm hết hạn, thu hồi và đổi người phụ trách trên môi trường thử có cách ly.
3. Cung cấp kho dữ liệu bền vững dùng chung có giao dịch, kiểm quyền cùng thao tác ghi đến khi commit, ràng buộc duy nhất, kiểm phiên bản, sao lưu và phục hồi. `server/expert-sqlite.mjs` chỉ được nối trong test. Không dựa vào tệp local của Vercel. Danh sách hiện xét tối đa 100 bản mới nhất của người dùng trước khi lọc đối tác, cần phân trang khi mở rộng.
4. Chỉ thay hàm Vercel đang đóng khi có đủ hai phụ thuộc. Kiểm lại trên nhiều instance, kể cả khi khởi động lại, mất kết nối và lỗi commit. Duyệt chính sách lưu dữ liệu, kiểm toán và giới hạn lưu lượng trước khi tiếp nhận dữ liệu thật.
