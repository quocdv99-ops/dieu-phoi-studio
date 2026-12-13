/**
 * DIEU-PHOI STUDIO — Official TikTok OAuth2 v2 (PKCE) & Content Posting API + Webhook + Telegram Bridge
 * - Kết nối tài khoản TikTok chính chủ qua OAuth2 (không bao giờ hỏi mật khẩu TikTok!)
 * - Hỗ trợ 2 chế độ đăng:
 *     1) "inbox" (Khuyên dùng): Đẩy .mp4 vào Bản nháp / Hộp thư app TikTok để bạn bấm 5s gắn Giỏ hàng Affiliate
 *     2) "direct": Đăng thẳng lên kênh TikTok qua Content Posting API v2
 * - Hỗ trợ thêm Webhook trung gian (Make.com / n8n / Zapier / Blotato / Upload-Post) nếu chưa tạo App TikTok Developer
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(__dirname, 'tiktok_tokens.json');

// Temporary PKCE verifier map keyed by OAuth state (expires in 15m)
const pendingStates = new Map();

export function getPublicBaseUrl(req) {
  const configured = (process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (req) {
    const proto = (req.headers['x-forwarded-proto'] || 'https').toString().split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    if (host) return `${proto}://${host}`;
  }
  return '';
}

export function getTikTokConfig(req) {
  const clientKey = (process.env.TIKTOK_CLIENT_KEY || '').trim();
  const clientSecret = (process.env.TIKTOK_CLIENT_SECRET || '').trim();
  const publicBaseUrl = getPublicBaseUrl(req);
  const redirectUri = (process.env.TIKTOK_REDIRECT_URI || (publicBaseUrl ? `${publicBaseUrl}/auth/tiktok/callback` : '')).trim();
  const webhookUrl = (process.env.TIKTOK_PUBLISH_WEBHOOK_URL || '').trim();
  return { clientKey, clientSecret, publicBaseUrl, redirectUri, webhookUrl };
}

export function loadTikTokTokens() {
  try {
    if (fs.existsSync(TOKEN_FILE)) {
      return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
    }
  } catch {}
  // Persist across Render Free redeploys via TIKTOK_REFRESH_TOKEN env var!
  const envRefresh = (process.env.TIKTOK_REFRESH_TOKEN || '').trim();
  if (envRefresh) {
    return {
      refresh_token: envRefresh,
      access_token: '',
      expires_at: 0,
      user: { display_name: process.env.TIKTOK_DISPLAY_NAME || 'TikTok Account (Env)' }
    };
  }
  return null;
}

export function saveTikTokTokens(data) {
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(data, null, 2), 'utf8');
  try { fs.chmodSync(TOKEN_FILE, 0o600); } catch {}
}

export function clearTikTokTokens() {
  try { if (fs.existsSync(TOKEN_FILE)) fs.unlinkSync(TOKEN_FILE); } catch {}
}

export function createTikTokAuthUrl(req) {
  const { clientKey, redirectUri } = getTikTokConfig(req);
  if (!clientKey || !redirectUri) {
    throw new Error('Chưa cấu hình TIKTOK_CLIENT_KEY trên Render Environment!');
  }
  const state = crypto.randomBytes(16).toString('hex');
  // TikTok OAuth v2 PKCE: code_verifier (43-128 chars) + SHA256 hex digest!
  const codeVerifier = crypto.randomBytes(32).toString('hex');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('hex');

  pendingStates.set(state, { codeVerifier, redirectUri, createdAt: Date.now() });
  // Cleanup stale states > 15m
  for (const [k, v] of pendingStates.entries()) {
    if (Date.now() - v.createdAt > 15 * 60 * 1000) pendingStates.delete(k);
  }

  const scopes = (process.env.TIKTOK_SCOPES || 'user.info.basic,video.upload,video.publish').trim();
  const params = new URLSearchParams({
    client_key: clientKey,
    scope: scopes,
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

export async function exchangeTikTokCode(code, state, req) {
  const { clientKey, clientSecret, redirectUri: fallbackRedirect } = getTikTokConfig(req);
  if (!clientKey || !clientSecret) {
    throw new Error('Thiếu TIKTOK_CLIENT_KEY hoặc TIKTOK_CLIENT_SECRET trên Render!');
  }
  const entry = pendingStates.get(state);
  pendingStates.delete(state);
  const redirectUri = entry?.redirectUri || fallbackRedirect;

  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri
  });
  if (entry?.codeVerifier) body.set('code_verifier', entry.codeVerifier);

  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`TikTok OAuth thất bại (${res.status}): ${data.error_description || data.error || JSON.stringify(data).slice(0, 180)}`);
  }

  // Fetch basic user display name & avatar
  let user = { open_id: data.open_id, display_name: 'Tài khoản TikTok' };
  try {
    const uRes = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url', {
      headers: { Authorization: `Bearer ${data.access_token}` }
    });
    const uData = await uRes.json().catch(() => ({}));
    if (uData?.data?.user) user = uData.data.user;
  } catch {}

  const record = {
    open_id: data.open_id,
    access_token: data.access_token,
    refresh_token: data.refresh_token || '',
    scope: data.scope || '',
    expires_at: Date.now() + Math.max(60, (data.expires_in || 86400) - 120) * 1000,
    user,
    connected_at: new Date().toISOString()
  };
  saveTikTokTokens(record);
  return record;
}

export async function ensureTikTokAccessToken(req) {
  const stored = loadTikTokTokens();
  if (!stored) {
    throw new Error('Chưa kết nối tài khoản TikTok! Hãy bấm "Kết nối TikTok" trên Web Tầng 20 hoặc gõ /tiktok trên Discord.');
  }
  if (stored.access_token && stored.expires_at > Date.now() + 30000) {
    return stored;
  }
  if (!stored.refresh_token) {
    throw new Error('Phiên TikTok đã hết hạn. Hãy bấm "Kết nối lại TikTok" để cấp quyền mới.');
  }
  const { clientKey, clientSecret } = getTikTokConfig(req);
  if (!clientKey || !clientSecret) {
    throw new Error('Thiếu TIKTOK_CLIENT_KEY hoặc TIKTOK_CLIENT_SECRET để làm mới phiên TikTok.');
  }

  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: stored.refresh_token
  });
  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Không làm mới được TikTok token: ${data.error_description || data.error || res.status}`);
  }
  const updated = {
    ...stored,
    access_token: data.access_token,
    refresh_token: data.refresh_token || stored.refresh_token,
    expires_at: Date.now() + Math.max(60, (data.expires_in || 86400) - 120) * 1000
  };
  saveTikTokTokens(updated);
  return updated;
}

/**
 * Publishes an MP4 video to TikTok via Official Content Posting API v2
 * OR via user's Automation Webhook (Make.com / n8n / Blotato / Upload-Post)
 */
export async function publishVideoToTikTok({
  videoPath,
  videoUrl = '',
  title = '',
  caption = '',
  mode = 'inbox',
  privacyLevel = 'SELF_ONLY',
  overrideWebhookUrl = ''
}, req) {
  const cleanTitle = String(caption || title || 'Video Review Công Nghệ #reviewcongnghe #tiktokshop').trim().slice(0, 2200);
  const cfg = getTikTokConfig(req);
  const webhookUrl = (overrideWebhookUrl || cfg.webhookUrl || '').trim();
  const stored = loadTikTokTokens();

  // Route 1: Official TikTok OAuth2 Content Posting API (preferred when connected!)
  if (stored && cfg.clientKey && cfg.clientSecret) {
    if (!videoPath || !fs.existsSync(videoPath)) {
      throw new Error('Không tìm thấy file video .mp4 để đăng lên TikTok!');
    }
    const tokenRecord = await ensureTikTokAccessToken(req);
    const mp4Buffer = fs.readFileSync(videoPath);
    const videoSize = mp4Buffer.length;

    const isDirect = mode === 'direct';
    const initEndpoint = isDirect
      ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
      : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';

    const payload = isDirect
      ? {
          post_info: {
            title: cleanTitle,
            privacy_level: privacyLevel || 'SELF_ONLY',
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false
          },
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoSize,
            chunk_size: videoSize,
            total_chunk_count: 1
          }
        }
      : {
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoSize,
            chunk_size: videoSize,
            total_chunk_count: 1
          }
        };

    const initRes = await fetch(initEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenRecord.access_token}`,
        'Content-Type': 'application/json; charset=UTF-8'
      },
      body: JSON.stringify(payload)
    });
    const initData = await initRes.json().catch(() => ({}));
    const uploadUrl = initData?.data?.upload_url;
    const publishId = initData?.data?.publish_id;
    if (!initRes.ok || !uploadUrl || (initData?.error?.code && initData.error.code !== 'ok')) {
      const errMsg = initData?.error?.message || initData?.error?.code || JSON.stringify(initData).slice(0, 220);
      throw new Error(`TikTok API init lỗi (${initRes.status}): ${errMsg}`);
    }

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(videoSize),
        'Content-Range': `bytes 0-${videoSize - 1}/${videoSize}`
      },
      body: mp4Buffer
    });
    if (!putRes.ok) {
      const txt = await putRes.text().catch(() => '');
      throw new Error(`Upload file MP4 lên TikTok lỗi (${putRes.status}): ${txt.slice(0, 160)}`);
    }

    return {
      ok: true,
      channel: 'tiktok_official_api',
      mode: isDirect ? 'direct' : 'inbox',
      publish_id: publishId,
      account: tokenRecord.user?.display_name || 'TikTok',
      message: isDirect
        ? `🚀 Đã đăng thẳng video lên TikTok (${tokenRecord.user?.display_name || 'kênh của bạn'})! Mã publish_id: ${publishId}`
        : `📥 Đã đẩy video vào Bản nháp / Hộp thư trên app TikTok (${tokenRecord.user?.display_name || 'kênh của bạn'})! Bạn mở app TikTok → Hộp thư để gắn Giỏ hàng Affiliate và bấm Đăng.`
    };
  }

  // Route 2: Automation Webhook (Make.com / n8n / Zapier / Blotato / Upload-Post)
  if (webhookUrl) {
    const whRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'dieu-phoi-space-studio',
        action: 'publish_tiktok',
        mode,
        title,
        caption: cleanTitle,
        video_url: videoUrl,
        timestamp: new Date().toISOString()
      })
    });
    if (!whRes.ok) {
      const txt = await whRes.text().catch(() => '');
      throw new Error(`Webhook tự động đăng trả về lỗi HTTP ${whRes.status}: ${txt.slice(0, 160)}`);
    }
    return {
      ok: true,
      channel: 'automation_webhook',
      mode,
      message: `🔗 Đã gửi lệnh + link video .mp4 sang Webhook tự động đăng TikTok thành công!`
    };
  }

  throw new Error('Bạn chưa kết nối TikTok (OAuth) hoặc Webhook tự động đăng! Hãy mở Web Tầng 20 → "⚙️ Kết nối AI, Discord & TikTok" hoặc gõ /tiktok trên Discord để kết nối trong 1 phút.');
}

/**
 * Optional Telegram notification helper (when TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID are set)
 */
export async function notifyTelegram(text, overrideToken = '', overrideChatId = '') {
  const token = (overrideToken || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (overrideChatId || process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return { ok: false, skipped: true };
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000), parse_mode: 'HTML' })
    });
    return { ok: res.ok };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
