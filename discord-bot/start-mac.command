#!/bin/bash
set -e

echo "============================================================"
echo "  DIEU-PHOI SPACE STUDIO — Cai dat & Chay Discord Bot (Mac)"
echo "============================================================"
echo ""

# 1. Kiem tra Node.js tren MacBook
if ! command -v node >/dev/null 2>&1; then
  echo "❌ MacBook cua ban chua cai Node.js!"
  echo "👉 Hay tai ban LTS tai: https://nodejs.org/ (bam cai dat .pkg xong chay lai file nay)"
  if command -v open >/dev/null 2>&1; then
    open "https://nodejs.org/"
  fi
  exit 1
fi

echo "✅ Da tim thay Node.js: $(node -v)"

APP_DIR="$HOME/dieu-phoi-studio"
BOT_DIR="$APP_DIR/discord-bot"

# 2. Tai ma nguon moi nhat tu GitHub (ho tro ca Mac chua cai git/Xcode!)
if [ -d "$APP_DIR/.git" ] && command -v git >/dev/null 2>&1; then
  echo "🔄 Dang cap nhat ma nguon moi nhat tu GitHub..."
  git -C "$APP_DIR" pull --ff-only origin main || true
elif [ ! -d "$BOT_DIR" ]; then
  echo "⬇️ Dang tai DIEU-PHOI Discord Bot ve $APP_DIR ..."
  if command -v git >/dev/null 2>&1 && git --version >/dev/null 2>&1; then
    git clone https://github.com/quocdv99-ops/dieu-phoi-studio.git "$APP_DIR"
  else
    TMP_ZIP="/tmp/dieu-phoi-studio.zip"
    curl -fsSL "https://github.com/quocdv99-ops/dieu-phoi-studio/archive/refs/heads/main.zip" -o "$TMP_ZIP"
    rm -rf "/tmp/dieu-phoi-studio-main"
    unzip -q "$TMP_ZIP" -d /tmp
    mkdir -p "$APP_DIR"
    cp -R /tmp/dieu-phoi-studio-main/* "$APP_DIR/"
    rm -f "$TMP_ZIP"
  fi
fi

cd "$BOT_DIR"

# 3. Cai thu vien discord.js neu chua co
if [ ! -d "node_modules" ]; then
  echo "📦 Dang cai dat thu vien Discord Bot (npm install)..."
  npm install --no-audit --no-fund
fi

# 4. Hoi Token & API Key lan dau va luu vao .env rieng tren MacBook
if [ ! -f ".env" ] || ! grep -q "DISCORD_BOT_TOKEN=." ".env"; then
  echo ""
  echo "🔐 THIET LAP LAN DAU (Thong tin chi luu rieng tren MacBook cua ban)"
  echo "   - Lay DISCORD_BOT_TOKEN tai: https://discord.com/developers/applications -> Bot -> Reset Token"
  echo "   - Lay GEMINI_API_KEY mien phi tai: https://aistudio.google.com/apikey"
  echo ""
  read -r -p "👉 Dan DISCORD_BOT_TOKEN cua ban roi nhan Enter: " INPUT_DISCORD_TOKEN
  read -r -p "👉 Dan GEMINI_API_KEY cua ban (bo trong de chay Demo): " INPUT_GEMINI_KEY
  read -r -p "👉 Dan ID kenh #hoan-thanh (tuy chon, nhan Enter de bo qua): " INPUT_DONE_CH

  cat > .env <<EOF
DISCORD_BOT_TOKEN=${INPUT_DISCORD_TOKEN}
GEMINI_API_KEY=${INPUT_GEMINI_KEY}
GEMINI_MODEL=gemini-2.5-flash
DISCORD_DONE_CHANNEL_ID=${INPUT_DONE_CH}
EOF
  chmod 600 .env
  echo "✅ Da luu cau hinh an toan vao $BOT_DIR/.env"
fi

echo ""
echo "🚀 Dang khoi dong DIEU-PHOI Discord Bot (5 Phong ban - 19 Agent)..."
echo "   (Giu cua so Terminal nay mo khi dung Bot; bam Ctrl + C de tat)"
echo ""
node bot.mjs
