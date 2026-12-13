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
  echo "   • Khi dan ma bao mat, ky tu se TU DONG AN (khong hien ra man hinh) de tranh lo khi chup anh/copy!"
  echo "   • Ban chi can Cmd+V roi nhan Enter binh thuong."
  echo ""

  while true; do
    read -r -s -p "👉 Dan DISCORD_BOT_TOKEN (Lay tai Discord Developer Portal -> Bot -> Reset Token): " RAW_DISCORD_TOKEN
    echo ""
    INPUT_DISCORD_TOKEN="$(printf '%s' "$RAW_DISCORD_TOKEN" | tr -d '[:space:]')"
    if [ "${#INPUT_DISCORD_TOKEN}" -ge 50 ] && [[ "$INPUT_DISCORD_TOKEN" == *.*.* ]]; then
      echo "   ✅ Da nhan DISCORD_BOT_TOKEN (da an de bao mat)."
      break
    fi
    echo "   ⚠️ Token chua dung dinh dang Discord Bot Token (phai dai >=50 ky tu, co 2 dau cham '.'). Hay copy lai tu Bot -> Reset Token!"
  done

  echo ""
  while true; do
    read -r -s -p "👉 Dan GEMINI_API_KEY bat dau bang 'AIza...' (hoac nhan Enter de chay Demo): " RAW_GEMINI_KEY
    echo ""
    INPUT_GEMINI_KEY="$(printf '%s' "$RAW_GEMINI_KEY" | tr -d '[:space:]')"
    if [ -z "$INPUT_GEMINI_KEY" ]; then
      echo "   ℹ️ Bo trong -> Bot se chay o che do Demo."
      break
    elif [[ "$INPUT_GEMINI_KEY" == AIza* ]]; then
      echo "   ✅ Da nhan GEMINI_API_KEY hop le (bat dau bang AIza..., da an de bao mat)."
      break
    else
      echo "   ⚠️ Ma ban vua dan KHONG phai Gemini API Key (API Key that luon bat dau bang 'AIza...')."
      echo "   💡 Neu ban thay 'gen-lang-client-...' thi do chi la ten Project! Hay bam vao dong Key o cot ben trai tai https://aistudio.google.com/apikey roi bam nut Copy (hinh 2 to giay) de lay chuoi 'AIza...'."
    fi
  done

  echo ""
  while true; do
    read -r -p "👉 Dan ID kenh #hoan-thanh (chi gom so, tuy chon — nhan Enter de bo qua): " RAW_DONE_CH
    INPUT_DONE_CH="$(printf '%s' "$RAW_DONE_CH" | tr -d '[:space:]')"
    if [ -z "$INPUT_DONE_CH" ] || [[ "$INPUT_DONE_CH" =~ ^[0-9]+$ ]]; then
      break
    fi
    echo "   ⚠️ ID kenh Discord chi gom chu so (vi du: 1234567890123456789). Neu chua can, hay nhan Enter de bo qua!"
  done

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
