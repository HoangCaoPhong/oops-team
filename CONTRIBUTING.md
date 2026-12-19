# Quy ước đóng góp

## Nhánh và pull request

Tạo nhánh công việc từ `dev` mới nhất. Dùng `<type>/<slug>`. Slug gồm chữ thường ASCII, số và dấu gạch ngang giữa các từ.

| Type       | Ví dụ                                                          |
| ---------- | -------------------------------------------------------------- |
| `feat`     | `feat/contest-map`, `feat/search-summary`, `feat/user-profile` |
| `fix`      | `fix/contest-filter`                                           |
| `chore`    | `chore/project-setup`                                          |
| `docs`     | `docs/demo-guide`                                              |
| `refactor` | `refactor/contest-card`                                        |
| `test`     | `test/contest-ranking`                                         |
| `ci`       | `ci/vercel-preview`                                            |

- **Tích hợp** qua PR từ nhánh công việc vào `dev`. Mỗi PR tập trung vào một thay đổi, ghi cách kiểm tra và đính kèm Preview nếu có. Chờ một người trong nhóm review và job **Project checks** xanh, sau đó squash merge.
- **Phát hành** qua PR từ `dev` của repo này vào `main`. Chờ review và **Project checks** xanh, sau đó chọn **Create a merge commit** để giữ lịch sử chung với `dev`. Mọi thay đổi trước khi lên `main` đều đi qua `dev`.
- Dùng tiêu đề dạng `type(scope): mô tả`, ví dụ `feat(search): thêm tổng quan cuộc thi`.

## Mã nguồn

- Component viết dạng hàm và dùng PascalCase cho tên file. Hook đặt tên `useSomething`. Dùng TypeScript strict và xử lý các trạng thái tải, rỗng và lỗi khi gọi dữ liệu.
- Đặt mã riêng theo tính năng trong `src/features/<tinh-nang>/`. Chỉ chuyển component sang `src/components/` khi có nơi dùng chung.
- Giữ logic xếp hạng O-Rank tách khỏi JSX. Dùng dữ liệu công khai phù hợp hoặc dữ liệu giả lập cho demo. Chỉ tích hợp API của dự án hoặc API được cấp quyền.
- Đặt secret trên backend. Chỉ dùng biến `VITE_*` cho cấu hình công khai.
- Chạy `npm run check` trước khi mở PR. Chạy `npm run format` để sửa định dạng. Nếu đổi dependency, commit cả `package.json` và `package-lock.json`.
