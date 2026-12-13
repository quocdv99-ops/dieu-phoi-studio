# 🤖 DIEU-PHOI Discord Bot — Giao việc, Duyệt bằng nút bấm & Báo hoàn thành

Bot Discord 2 chiều kết nối trực tiếp đội ngũ **5 Phòng ban — 19 Agent AI** của Trụ sở Tầng 20 với server Discord của bạn.

## Tính năng chính
- **`/giaoviec chude:<chủ đề>`**: Giao video công nghệ mới ngay trong Discord.
- **Duyệt từng phòng bằng nút bấm thật:**
  - `✅ Duyệt & Chuyển phòng tiếp`
  - `🔄 Yêu cầu sửa lại` *(mở hộp nhập góp ý để Trưởng phòng viết lại ngay)*
  - `⚡ Tự động chạy hết 5 phòng`
- **Báo cáo hoàn thành tự động:** Khi đủ 5/5 Trưởng phòng duyệt, CEO `dieu-phoi` tag `@bạn` và đính kèm file `.md` trọn bộ **Trend Brief + Kịch bản 3 Hook + Affiliate CTA + Kiểm duyệt Từ cấm + Prompt AI + CapCut 9:16 + SEO**.
- **`/trangthai`** & **`/sodophong`**: Xem tiến độ dự án và cơ cấu 19 Agent ngay trên Discord.

## Cài đặt & Chạy trên máy Linux Mint trong 4 lệnh
```bash
git clone https://github.com/quocdv99-ops/dieu-phoi-studio.git
cd dieu-phoi-studio/discord-bot
npm install
cp .env.example .env
```
Sau đó mở file `.env` điền `DISCORD_BOT_TOKEN` và `GEMINI_API_KEY` của bạn rồi chạy:
```bash
npm start
```

> **Mẹo bảo mật:** Không bao giờ chia sẻ file `.env` hoặc đăng Token lên mạng. File `.gitignore` đã tự chặn `.env` để không bao giờ bị đẩy lên GitHub.
