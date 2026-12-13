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

## ☁️ Chạy Bot 24/7 trên Cloud (Tắt MacBook / Terminal vẫn chạy)

### Cách A: Render (Miễn phí — bấm 1 nút)
1. Bấm link Blueprint: https://render.com/deploy?repo=https://github.com/quocdv99-ops/dieu-phoi-studio
2. Đăng nhập bằng GitHub → dán `DISCORD_BOT_TOKEN` → bấm **Deploy Blueprint**.
3. *(Tùy chọn)* Vào tab **Environment** của Service trên Render để điền `GEMINI_API_KEY` (`AIza...`) nếu muốn bật Gemini AI thật.
4. Để gói Free Render không tự ngủ sau 15 phút, tạo 1 lịch ping miễn phí mỗi 5 phút tới `https://<ten-app>.onrender.com/health` tại https://uptimerobot.com hoặc https://cron-job.org.

### Cách B: Railway (Chạy 24/7 không cần ping)
1. Vào https://railway.app → **New Project → Deploy from GitHub Repo** → chọn `quocdv99-ops/dieu-phoi-studio`.
2. Trong **Settings → Root Directory**, điền `discord-bot`.
3. Trong **Variables**, thêm `DISCORD_BOT_TOKEN` (và `GEMINI_API_KEY` nếu muốn bật AI thật).

> ⚠️ **Lưu ý quan trọng:** Khi Bot đã chạy trên Cloud, hãy **tắt Bot trên MacBook** (`Ctrl + C` hoặc `pkill -f bot.mjs`) để tránh 2 Bot dùng chung Token trả lời lặp đôi trên Discord!

## Cài đặt & Chạy trên MacBook / Linux
- **MacBook:** Nháy đúp `discord-bot/start-mac.command`.
- **Linux / thủ công:**
```bash
git clone https://github.com/quocdv99-ops/dieu-phoi-studio.git
cd dieu-phoi-studio/discord-bot
npm install
cp .env.example .env
npm start
```

> **Mẹo bảo mật:** Không bao giờ chia sẻ file `.env` hoặc đăng Token lên mạng. File `.gitignore` đã tự chặn `.env` để không bao giờ bị đẩy lên GitHub.
