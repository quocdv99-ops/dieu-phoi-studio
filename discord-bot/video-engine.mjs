/**
 * DIEU-PHOI STUDIO — Engine Tự Động Dựng Video TikTok 9:16 (.mp4)
 * - Xuất video dọc 720x1280 H.264 + AAC chuẩn TikTok Content Posting API
 * - Tự chia 5 cảnh (Hook 3s -> 3 Ý chính -> CTA Giỏ hàng) + phụ đề tiếng Việt rõ nét
 * - Hỗ trợ ghép ảnh sản phẩm (nếu có) + giọng đọc AI tiếng Việt (TTS) + nhạc nền synth nhẹ
 * - Tối ưu RAM < 150MB để chạy mượt trên Render Free (512MB RAM)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RENDERS_DIR = path.join(__dirname, 'renders');

function ensureRendersDir() {
  if (!fs.existsSync(RENDERS_DIR)) fs.mkdirSync(RENDERS_DIR, { recursive: true });
}

export function getFfmpegPath() {
  const candidate = ffmpegInstaller?.path;
  if (candidate && fs.existsSync(candidate)) {
    try { fs.chmodSync(candidate, 0o755); } catch {}
    return candidate;
  }
  return 'ffmpeg';
}

function findVietnameseFont() {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/System/Library/Fonts/Helvetica.ttc'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return '';
}

function stripVietnameseIfNoFont(str, hasFont) {
  if (hasFont) return str;
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

function wrapLines(text, maxChars = 22, maxLines = 4) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.join('\n');
}

function escapeDrawtext(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

function extractScenes({ topic, script, hook, cta }) {
  const cleanTopic = String(topic || 'Review Công Nghệ Hot 2026').trim();
  const rawLines = String(script || '')
    .replace(/[*#`>_]/g, '')
    .split('\n')
    .map((l) => l.replace(/^[-•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 16 && !/^\[/.test(l) && !/DUYỆT|PASS|Phòng \d/i.test(l));

  const s1Text = hook?.trim() || rawLines[0] || `Khoan đã! Đừng mua ${cleanTopic} trước khi xem 15 giây này!`;
  const s2Text = rawLines[1] || `Điểm ăn tiền nhất: hiệu năng & trải nghiệm thực tế vượt tầm giá.`;
  const s3Text = rawLines[2] || `So kèo trực diện với đối thủ cùng phân khúc — ai thắng?`;
  const s4Text = rawLines[3] || `Điểm trừ cần biết trước khi xuống tiền để không hối hận.`;
  const s5Text = cta?.trim() || `Chốt deal hời ở Giỏ Hàng góc trái màn hình nhé!`;

  return [
    { badge: 'HOOK 3 GIAY DAU', title: cleanTopic, body: s1Text, bg: '0x090f24', accent: '0x06b6d4', dur: 3.6 },
    { badge: 'PHONG 1 • SO KEO GIA', title: 'THONG SO & THUC TE', body: s2Text, bg: '0x111827', accent: '0x8b5cf6', dur: 3.8 },
    { badge: 'PHONG 2 • REVIEW NHANH', title: 'DIEM AN TIEN NHAT', body: s3Text, bg: '0x0c192c', accent: '0xf59e0b', dur: 3.8 },
    { badge: 'PHONG 4 • CHOT DEAL', title: 'LUU Y TRUOC KHI MUA', body: s4Text, bg: '0x161229', accent: '0xec4899', dur: 3.6 },
    { badge: 'GIO HANG GOC TRAI', title: 'CHOT NGAY KÉO HET SALE', body: s5Text, bg: '0x062019', accent: '0x10b981', dur: 3.6 }
  ];
}

async function fetchVietnameseTTS(text, outMp3Path) {
  try {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    if (!clean) return false;

    const elevenKey = (process.env.ELEVENLABS_API_KEY || '').trim();
    const elevenVoice = (process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM').trim();
    if (elevenKey) {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elevenVoice)}`, {
        method: 'POST',
        headers: { 'xi-api-key': elevenKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, model_id: 'eleven_multilingual_v2' }),
        signal: AbortSignal.timeout(12000)
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 800) {
          fs.writeFileSync(outMp3Path, buf);
          return true;
        }
      }
    }

    // Free Vietnamese TTS fallback (zero API key required)
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return false;
    fs.writeFileSync(outMp3Path, buf);
    return true;
  } catch {
    return false;
  }
}

async function downloadOptionalMedia(mediaUrl, outPath) {
  if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) return '';
  try {
    const res = await fetch(mediaUrl, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 8 * 1024 * 1024) return '';
    fs.writeFileSync(outPath, buf);
    return outPath;
  } catch {
    return '';
  }
}

function pruneOldRenders(maxFiles = 15) {
  try {
    const files = fs.readdirSync(RENDERS_DIR)
      .filter((f) => f.endsWith('.mp4'))
      .map((f) => ({ name: f, mtime: fs.statSync(path.join(RENDERS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const old of files.slice(maxFiles)) {
      fs.unlinkSync(path.join(RENDERS_DIR, old.name));
    }
  } catch {}
}

/**
 * Renders a real 9:16 vertical TikTok MP4 video (720x1280 H.264 + AAC)
 */
export async function renderTikTokVideo({ jobId = 'VIDEO', topic, script = '', hook = '', cta = '', mediaUrl = '' }) {
  ensureRendersDir();
  const ffmpeg = getFfmpegPath();
  const fontPath = findVietnameseFont();
  const hasFont = Boolean(fontPath);
  const safeId = String(jobId).replace(/[^a-zA-Z0-9_-]/g, '') || 'VIDEO';
  const stamp = Date.now().toString(36);
  const workDir = path.join(RENDERS_DIR, `tmp_${safeId}_${stamp}`);
  fs.mkdirSync(workDir, { recursive: true });

  const finalFilename = `${safeId}_${stamp}.mp4`;
  const finalPath = path.join(RENDERS_DIR, finalFilename);

  try {
    const scenes = extractScenes({ topic, script, hook, cta });
    const bgImgPath = await downloadOptionalMedia(mediaUrl, path.join(workDir, 'product.img'));
    const segmentPaths = [];
    let ttsSuccessCount = 0;
    const totalDur = scenes.reduce((s, x) => s + x.dur, 0);

    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      const segPath = path.join(workDir, `seg_${i}.mp4`);
      const ttsPath = path.join(workDir, `tts_${i}.mp3`);
      const hasTts = await fetchVietnameseTTS(sc.body, ttsPath);
      if (hasTts) ttsSuccessCount++;

      const fontArg = hasFont ? `fontfile='${fontPath}':` : '';
      const badgeText = escapeDrawtext(stripVietnameseIfNoFont(sc.badge, hasFont));
      const titleText = escapeDrawtext(wrapLines(stripVietnameseIfNoFont(sc.title, hasFont), 20, 2));
      const bodyText = escapeDrawtext(wrapLines(stripVietnameseIfNoFont(sc.body, hasFont), 23, 5));
      const footerText = escapeDrawtext(`DIEU-PHOI SPACE STUDIO • CANH ${i + 1}/${scenes.length}`);

      // Animated progress bar width expression across the scene
      const progressW = Math.round(((i + 1) / scenes.length) * 640);

      const drawFilters = [
        // Top accent bar & progress track
        `drawbox=x=40:y=68:w=640:h=10:color=0xffffff@0.18:t=fill`,
        `drawbox=x=40:y=68:w=${progressW}:h=10:color=${sc.accent}@0.95:t=fill`,
        // Header badge pill
        `drawbox=x=40:y=118:w=640:h=58:color=${sc.accent}@0.22:t=fill`,
        `drawtext=${fontArg}text='${badgeText}':fontcolor=0x38bdf8:fontsize=26:x=(w-text_w)/2:y=134`,
        // Main glass card behind subtitles
        `drawbox=x=36:y=360:w=648:h=560:color=0x000000@0.58:t=fill`,
        `drawbox=x=36:y=360:w=648:h=6:color=${sc.accent}@0.95:t=fill`,
        // Title
        `drawtext=${fontArg}text='${titleText}':fontcolor=0xfef08a:fontsize=40:line_spacing=10:x=(w-text_w)/2:y=404`,
        // Body kinetic caption
        `drawtext=${fontArg}text='${bodyText}':fontcolor=0xffffff:fontsize=36:line_spacing=14:x=(w-text_w)/2:y=560`,
        // Bottom TikTok Safe-Zone Channel Watermark
        `drawtext=${fontArg}text='${footerText}':fontcolor=0x94a3b8:fontsize=22:x=(w-text_w)/2:y=1140`
      ];

      const args = ['-y'];
      if (bgImgPath) {
        args.push('-loop', '1', '-t', String(sc.dur), '-i', bgImgPath);
      } else {
        args.push('-f', 'lavfi', '-i', `color=c=${sc.bg}:s=720x1280:d=${sc.dur}:r=24`);
      }

      if (hasTts) {
        args.push('-i', ttsPath);
      } else {
        // Gentle pleasant tech chord bed so TikTok never rejects silent tracks
        const freq = 220 + i * 32;
        args.push('-f', 'lavfi', '-i', `aevalsrc=0.06*sin(2*PI*${freq}*t)+0.03*sin(2*PI*${freq * 1.5}*t):s=44100:d=${sc.dur}`);
      }

      const vFilter = bgImgPath
        ? `scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,eq=brightness=-0.12:contrast=1.08,${drawFilters.join(',')}`
        : drawFilters.join(',');

      args.push(
        '-vf', vFilter,
        '-t', String(sc.dur),
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '27',
        '-threads', '1',
        '-pix_fmt', 'yuv420p',
        '-r', '24',
        '-c:a', 'aac',
        '-ar', '44100',
        '-ac', '2',
        '-b:a', '128k',
        '-shortest',
        segPath
      );

      await execFileAsync(ffmpeg, args, { timeout: 30000 });
      segmentPaths.push(segPath);
    }

    const listPath = path.join(workDir, 'concat.txt');
    fs.writeFileSync(listPath, segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');

    await execFileAsync(ffmpeg, [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listPath,
      '-c', 'copy',
      '-movflags', '+faststart',
      finalPath
    ], { timeout: 25000 });

    const stat = fs.statSync(finalPath);
    pruneOldRenders(15);

    return {
      ok: true,
      videoPath: finalPath,
      filename: finalFilename,
      sizeBytes: stat.size,
      durationSec: Math.round(totalDur),
      hasVoiceover: ttsSuccessCount > 0,
      usedProductImage: Boolean(bgImgPath)
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
