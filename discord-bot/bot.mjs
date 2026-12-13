#!/usr/bin/env node
/**
 * DIEU-PHOI SPACE STUDIO — Discord Bot 2 chiều (5 Phòng ban • 19 Agent AI)
 * - Giao việc từ Discord:  /giaoviec chude:<chủ đề video>
 * - Duyệt bằng nút bấm:    [✅ Duyệt & Chuyển phòng tiếp] [🔄 Yêu cầu sửa lại] [⚡ Chạy hết 5 phòng]
 * - Nhận báo cáo hoàn tất: Tự động tag bạn + đính kèm file .md trọn bộ 5 phòng & ghi events.jsonl
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  AttachmentBuilder,
  Events
} from 'discord.js';
import { renderTikTokVideo, RENDERS_DIR, getFfmpegPath } from './video-engine.mjs';
import {
  getTikTokConfig,
  loadTikTokTokens,
  clearTikTokTokens,
  createTikTokAuthUrl,
  exchangeTikTokCode,
  publishVideoToTikTok,
  notifyTelegram,
  getPublicBaseUrl
} from './tiktok-api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EVENTS_FILE = path.join(__dirname, 'events.jsonl');

// Load local .env automatically (zero extra dependencies!)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (k && !process.env[k]) process.env[k] = v;
  }
}

const DISCORD_BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
const DONE_CHANNEL_ID = (process.env.DISCORD_DONE_CHANNEL_ID || '').trim();

if (!DISCORD_BOT_TOKEN) {
  console.error('❌ Thiếu DISCORD_BOT_TOKEN trong file .env! Xem hướng dẫn trong discord-bot/README.md');
  process.exit(1);
}

// 5 Departments — 19 Agents (exact match with Floor-20 Web HQ!)
const PIPELINE = [
  {
    id: 'dept-trend',
    title: '1. 🔭 Phòng Săn Trend & Giá (3 NV)',
    manager: '⭐ TP R&D (mgr-trend)',
    color: 0x0891b2,
    prompt: 'Bạn là Trưởng phòng R&D (mgr-trend) tổng hợp báo cáo của NV Săn Trend + NV Săn Giá cho video TikTok công nghệ VN. Xuất gọn dưới 250 từ: 1) Góc viral & phản biện, 2) Thông số & so kèo giá thực tế VN (không bịa số nếu chưa chắc), 3) Kết luận ký duyệt [⭐ TP R&D DUYỆT ✓].'
  },
  {
    id: 'dept-content',
    title: '2. ✍️ Phòng Nội Dung & Affiliate (4 NV)',
    manager: '⭐ TP Biên Tập (mgr-content)',
    color: 0x9333ea,
    prompt: 'Bạn là Trưởng phòng Biên Tập (mgr-content) tổng hợp Biên Kịch + Chuyên gia Hook 3s + Affiliate Shop. Xuất dưới 350 từ: 1) 3 Hook A/B/C (3 giây đầu), 2) Lời thoại review 45–55s tự nhiên chia mốc giây, 3) CTA mềm giỏ hàng góc trái + Comment ghim bóc deal, 4) Dấu ký [⭐ TP BIÊN TẬP DUYỆT ✓].'
  },
  {
    id: 'dept-policy',
    title: '3. 🛡️ Phòng Chính Sách & Bản Quyền (3 NV)',
    manager: '⭐ TP Kiểm Duyệt (mgr-policy)',
    color: 0xdc2626,
    prompt: 'Bạn là Trưởng phòng Kiểm Duyệt (mgr-policy) tổng hợp Quét Từ Cấm + Soi Bản Quyền TikTok/TikTok Shop. Xuất dưới 220 từ: 1) Kiểm tra 5 lớp từ cấm/điều hướng ngoài sàn/bản quyền nhạc, 2) Bảng từ cần thay thế an toàn (nếu có), 3) Chứng nhận [⭐ TP KIỂM DUYỆT: SAFE PASS ✓].'
  },
  {
    id: 'dept-studio',
    title: '4. 🎬 Phòng Studio AI & CapCut (4 NV)',
    manager: '⭐ GĐ Studio (mgr-studio)',
    color: 0xea580c,
    prompt: 'Bạn là Giám đốc Sản Xuất Studio (mgr-studio) tổng hợp Họa Sĩ AI + Đạo Diễn CapCut + Thiết Kế Âm Thanh. Xuất dưới 320 từ: 1) Prompt Thumbnail 9:16 + 2 Prompt B-roll AI (tiếng Anh), 2) Bảng Shotlist CapCut nhịp 2–4s + Text Overlay <= 6 từ, 3) Nhịp giọng & Sound FX/nhạc Commercial, 4) Dấu ký [⭐ GĐ STUDIO DUYỆT ✓].'
  },
  {
    id: 'dept-growth',
    title: '5. 🚀 Phòng Tăng Trưởng & SEO (4 NV)',
    manager: '⭐ TP Growth (mgr-growth)',
    color: 0x059669,
    prompt: 'Bạn là Trưởng phòng Growth (mgr-growth) tổng hợp SEO & Đăng + Seeding Reply + Phân Tích Kênh. Xuất dưới 240 từ: 1) Từ khóa TikTok Search chính/phụ + 3 Cover Text + Caption 2 dòng + 6 Hashtag 3 tầng + Giờ vàng VN, 2) 3 comment mồi seeding tranh luận văn minh + 1 ý tưởng Reply-by-Video, 3) Dấu ký [⭐ TP GROWTH DUYỆT ✓].'
  }
];

const jobs = new Map();
let jobCounter = 1;

function logEvent(entry) {
  try {
    fs.appendFileSync(EVENTS_FILE, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n', 'utf8');
  } catch {}
}

async function runDeptAI(dept, topic, prevContext, feedback = '') {
  if (!GEMINI_API_KEY) {
    return `[Chế độ chạy thử — chưa điền GEMINI_API_KEY trong .env]\n• Phòng: ${dept.title}\n• Chủ đề: ${topic}\n${feedback ? `• Đã tiếp thu góp ý sửa: "${feedback}"\n` : ''}• ${dept.manager} đã hoàn tất bản mẫu. Hãy điền GEMINI_API_KEY vào file .env để 5 phòng ban viết AI thật 100%!`;
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const userMsg = [
    `Chủ đề video TikTok công nghệ: "${topic}"`,
    prevContext ? `\n--- HỒ SƠ CÁC PHÒNG TRƯỚC ĐÃ DUYỆT ---\n${prevContext.slice(0, 3200)}` : '',
    feedback ? `\n--- YÊU CẦU SỬA LẠI TỪ CHỦ KÊNH ---\n${feedback}\nHãy chỉnh sửa đúng theo góp ý trên!` : ''
  ].filter(Boolean).join('\n');

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: dept.prompt }] },
      contents: [{ role: 'user', parts: [{ text: userMsg }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 900 }
    })
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 400 && /API_KEY_INVALID|API key not valid/i.test(errText)) {
      throw new Error('GEMINI_API_KEY không hợp lệ! Hãy lấy mã bắt đầu bằng "AIza..." tại https://aistudio.google.com/apikey (không phải tên Project gen-lang-client-...) rồi cập nhật file .env.');
    }
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '(Không có nội dung trả về)';
}

function buildApprovalButtons(jobId, stepIdx) {
  const isLast = stepIdx === PIPELINE.length - 1;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`approve:${jobId}:${stepIdx}`)
      .setLabel(isLast ? '👑 CEO Chốt Hoàn Thành (PASS 5/5)' : '✅ Duyệt & Chuyển phòng tiếp')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`revise:${jobId}:${stepIdx}`)
      .setLabel('🔄 Yêu cầu sửa lại')
      .setStyle(ButtonStyle.Secondary)
  );
  if (!isLast) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`auto:${jobId}:${stepIdx}`)
        .setLabel('⚡ Tự động chạy hết 5 phòng')
        .setStyle(ButtonStyle.Primary)
    );
  }
  return [row];
}

function buildDeptEmbed(job, stepIdx, output) {
  const dept = PIPELINE[stepIdx];
  return new EmbedBuilder()
    .setColor(dept.color)
    .setTitle(`${dept.title} — [${job.id}]`)
    .setDescription(output.slice(0, 3900))
    .addFields(
      { name: 'Chủ đề video', value: job.topic, inline: false },
      { name: 'Trưởng phòng phụ trách', value: dept.manager, inline: true },
      { name: 'Tiến độ duyệt', value: `Phòng ${stepIdx + 1} / ${PIPELINE.length}`, inline: true }
    )
    .setFooter({ text: 'Bấm ✅ Duyệt để chuyển phòng tiếp hoặc 🔄 Yêu cầu sửa lại ngay bên dưới!' })
    .setTimestamp();
}

function buildContext(job) {
  return PIPELINE.map((d) => (job.outputs[d.id] ? `### ${d.title}\n${job.outputs[d.id]}` : '')).filter(Boolean).join('\n\n');
}

async function finishJob(client, channel, job) {
  job.done = true;
  const fullMarkdown = [
    `# [${job.id}] ${job.topic}`,
    `> Hoàn tất quy trình Duyệt 2 Tầng (5/5 Trưởng phòng ký duyệt → CEO dieu-phoi chốt FINAL PASS 5/5)`,
    `> Thời gian: ${new Date().toLocaleString('vi-VN')}`,
    '',
    ...PIPELINE.map((d) => `## ${d.title}\n**Phụ trách:** ${d.manager}\n\n${job.outputs[d.id] || '(Trống)'}\n`)
  ].join('\n');

  const file = new AttachmentBuilder(Buffer.from(fullMarkdown, 'utf8'), { name: `${job.id}_tron_bo_5_phong.md` });
  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setTitle(`🎉 HOÀN THÀNH CHIẾN DỊCH [${job.id}] — CEO dieu-phoi CHỐT PASS 5/5!`)
    .setDescription(`**Chủ đề:** ${job.topic}\n\nCả **5 Trưởng phòng** đã ký duyệt và bàn giao trọn bộ **Kịch bản 3 Hook, Affiliate CTA, Kiểm duyệt Từ cấm, Prompt AI, CapCut 9:16 & SEO Đăng bài** trong file đính kèm bên trên!`)
    .addFields(
      { name: 'Người giao việc', value: `<@${job.userId}>`, inline: true },
      { name: 'Trụ sở 3D Tầng 20', value: 'https://quocdv99-ops.github.io/dieu-phoi-studio/', inline: true }
    )
    .setTimestamp();

  const renderRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`render:${job.id}:0`)
      .setLabel('🎬 Dựng Video .mp4 (9:16) Xem Trước')
      .setStyle(ButtonStyle.Primary)
  );

  logEvent({ type: 'ceo_pass', actor: 'dieu-phoi', target: 'discord', card_id: job.id, status: 'done', msg: `Hoàn tất 5/5 phòng cho ${job.topic}` });
  notifyTelegram(`🎉 <b>DIEU-PHOI PASS 5/5 [${job.id}]</b>\nChủ đề: ${job.topic}\nSẵn sàng dựng .mp4 & duyệt đăng TikTok!`);

  const targetChannel = (DONE_CHANNEL_ID && await client.channels.fetch(DONE_CHANNEL_ID).catch(() => null)) || channel;
  await targetChannel.send({
    content: `🔔 <@${job.userId}> Dự án **${job.id}** đã hoàn thành 5/5 phòng! Bấm nút bên dưới để **Phòng 4 tự động dựng video .mp4 (9:16)** gửi bạn xem trước rồi duyệt đăng TikTok:`,
    embeds: [embed],
    files: [file],
    components: [renderRow]
  });
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const slashCommands = [
  new SlashCommandBuilder()
    .setName('giaoviec')
    .setDescription('Giao chủ đề video TikTok mới cho CEO dieu-phoi & 5 Phòng ban (19 Agent)')
    .addStringOption((opt) => opt.setName('chude').setDescription('Tên sản phẩm hoặc chủ đề video review').setRequired(true))
    .addAttachmentOption((opt) => opt.setName('anh').setDescription('(Tùy chọn) Đính kèm ảnh sản phẩm để Phòng 4 tự ghép vào video .mp4').setRequired(false)),
  new SlashCommandBuilder()
    .setName('tiktok')
    .setDescription('Kiểm tra trạng thái & lấy link kết nối tài khoản TikTok (OAuth chính chủ)'),
  new SlashCommandBuilder()
    .setName('trangthai')
    .setDescription('Xem trạng thái các dự án video đang chạy và tiến độ duyệt 5 Phòng ban'),
  new SlashCommandBuilder()
    .setName('sodophong')
    .setDescription('Hiển thị sơ đồ 5 Phòng ban — 19 Agent AI tại Trụ sở Tầng 20')
].map((c) => c.toJSON());

let loginError = '';

async function registerGuildCommands(guild) {
  const rest = new REST({ version: '10' }).setToken(DISCORD_BOT_TOKEN);
  try {
    await rest.put(Routes.applicationGuildCommands(client.user.id, guild.id), { body: slashCommands });
    console.log(`✅ Đã bật ngay lệnh /giaoviec, /tiktok, /trangthai, /sodophong tại Server: "${guild.name}"`);
  } catch (err) {
    console.error(`⚠️ Không đăng ký được lệnh ở Server "${guild.name}": ${err.message} (Hãy mời lại Bot có tick cả "bot" và "applications.commands"!)`);
  }
}

client.once(Events.ClientReady, async () => {
  loginError = '';
  console.log(`✅ DIEU-PHOI Discord Bot đã online: ${client.user.tag} (${GEMINI_API_KEY ? 'Gemini AI: ' + GEMINI_MODEL : 'Demo Mode'})`);
  if (GEMINI_API_KEY && !GEMINI_API_KEY.startsWith('AIza')) {
    console.warn('⚠️ CẢNH BÁO: GEMINI_API_KEY của bạn không bắt đầu bằng "AIza..." — có thể bạn dán nhầm Project ID (gen-lang-client-...). Nếu /giaoviec báo lỗi, hãy lấy mã "AIza..." tại https://aistudio.google.com/apikey');
  }

  const rest = new REST({ version: '10' }).setToken(DISCORD_BOT_TOKEN);
  // Clear global commands to avoid duplicates, then register instantly per Server!
  await rest.put(Routes.applicationCommands(client.user.id), { body: [] }).catch(() => {});

  const guilds = [...client.guilds.cache.values()];
  if (guilds.length === 0) {
    console.warn('⚠️ Bot hiện CHƯA ở trong Server Discord nào! Hãy vào Discord Developer Portal -> OAuth2 -> URL Generator (tick "bot" + "applications.commands") để mời Bot vào Server của bạn.');
    // Fallback global registration so commands are ready once invited
    await rest.put(Routes.applicationCommands(client.user.id), { body: slashCommands }).catch(() => {});
  } else {
    for (const guild of guilds) {
      await registerGuildCommands(guild);
    }
  }
});

client.on(Events.GuildCreate, async (guild) => {
  console.log(`🎉 Bot vừa tham gia Server mới: "${guild.name}"`);
  await registerGuildCommands(guild);
});

client.on('interactionCreate', async (interaction) => {
  // 1. SLASH COMMANDS
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'sodophong') {
      const embed = new EmbedBuilder()
        .setColor(0x38bdf8)
        .setTitle('👨‍🚀 DIEU-PHOI SPACE STUDIO • Tầng 20 (5 Phòng Ban — 19 Agent)')
        .setDescription('Quy trình duyệt 2 tầng: **Chuyên viên → ⭐ Trưởng phòng ký duyệt → 👑 CEO dieu-phoi chốt cuối**.')
        .addFields(
          { name: '1. 🔭 Phòng Săn Trend & Giá (3 NV)', value: '⭐ TP R&D + NV Săn Trend + NV Săn Giá' },
          { name: '2. ✍️ Phòng Nội Dung & Affiliate (4 NV)', value: '⭐ TP Biên Tập + Biên Kịch + Hook 3s + Affiliate Shop' },
          { name: '3. 🛡️ Phòng Chính Sách & Bản Quyền (3 NV)', value: '⭐ TP Kiểm Duyệt + Quét Từ Cấm + Soi Bản Quyền' },
          { name: '4. 🎬 Phòng Studio AI & CapCut (4 NV)', value: '⭐ GĐ Studio + Họa Sĩ AI + CapCut AI + Thiết Kế Âm Thanh' },
          { name: '5. 🚀 Phòng Tăng Trưởng & SEO (4 NV)', value: '⭐ TP Growth + SEO & Đăng + Seeding Reply + Phân Tích' }
        );
      await interaction.reply({ embeds: [embed] });
      return;
    }

    if (interaction.commandName === 'trangthai') {
      const list = Array.from(jobs.values()).slice(-6).reverse();
      if (list.length === 0) {
        await interaction.reply('📭 Chưa có dự án nào đang chạy. Hãy gõ `/giaoviec chude: ...` để giao việc cho đội 19 Agent nhé!');
        return;
      }
      const desc = list.map((j) => `• **${j.id}** — ${j.topic}\n  └ ${j.done ? '✅ Đã hoàn tất PASS 5/5' : `⏳ Đang chờ duyệt ở **${PIPELINE[j.step].title}**`}`).join('\n\n');
      await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2563eb).setTitle('📊 Tiến độ dự án Trụ sở Tầng 20').setDescription(desc)] });
      return;
    }

    if (interaction.commandName === 'tiktok') {
      const cfg = getTikTokConfig();
      const stored = loadTikTokTokens();
      const authLink = cfg.publicBaseUrl ? `${cfg.publicBaseUrl}/auth/tiktok` : '(Chưa có PUBLIC_BASE_URL trên Render)';
      const embed = new EmbedBuilder()
        .setColor(stored ? 0x10b981 : 0xf43f5e)
        .setTitle('🎵 Trạng thái Kết nối Tài khoản TikTok (Chính chủ OAuth2)')
        .addFields(
          {
            name: 'Tài khoản TikTok',
            value: stored ? `✅ Đã kết nối: **${stored.user?.display_name || 'TikTok Account'}**` : '⏳ Chưa kết nối OAuth TikTok',
            inline: false
          },
          {
            name: 'Webhook tự động đăng dự phòng',
            value: cfg.webhookUrl ? '✅ Đã cấu hình Webhook (Make/n8n/Upload-Post)' : '➖ Chưa cấu hình',
            inline: true
          },
          {
            name: 'Link cấp quyền TikTok 1 chạm',
            value: cfg.clientKey ? `[👉 Bấm để Đăng nhập & Cấp quyền TikTok](${authLink})` : '⚠️ Chưa điền `TIKTOK_CLIENT_KEY` & `TIKTOK_CLIENT_SECRET` trên Render Environment',
            inline: false
          },
          {
            name: 'Redirect URI (dán vào TikTok Developer Portal)',
            value: `\`${cfg.redirectUri || 'https://<app-cua-ban>.onrender.com/auth/tiktok/callback'}\``,
            inline: false
          }
        )
        .setFooter({ text: 'Sau khi duyệt video .mp4, Bot sẽ đẩy vào Bản nháp TikTok (gắn giỏ hàng 5s) hoặc Đăng thẳng!' });
      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'giaoviec') {
      const topic = interaction.options.getString('chude', true).trim();
      const imgAttachment = interaction.options.getAttachment('anh');
      const mediaUrl = imgAttachment?.contentType?.startsWith('image/') ? imgAttachment.url : '';
      const jobId = 'TASK-' + String(jobCounter++).padStart(2, '0');
      const job = { id: jobId, topic, mediaUrl, userId: interaction.user.id, step: 0, done: false, outputs: {}, videoPath: '', videoFilename: '' };
      jobs.set(jobId, job);

      await interaction.deferReply();
      logEvent({ type: 'ceo_dispatch', actor: interaction.user.username, target: 'mgr-trend', card_id: jobId, status: 'running', msg: `Giao từ Discord: ${topic}` });

      try {
        const out = await runDeptAI(PIPELINE[0], topic, '');
        job.outputs[PIPELINE[0].id] = out;
        await interaction.editReply({
          content: `🚀 **CEO dieu-phoi** đã tiếp nhận **[${jobId}]**${mediaUrl ? ' (kèm ảnh sản phẩm cho Phòng 4 dựng video!)' : ''} và chuyển xuống **Phòng 1**! Mời bạn xem và duyệt:`,
          embeds: [buildDeptEmbed(job, 0, out)],
          components: buildApprovalButtons(jobId, 0)
        });
      } catch (err) {
        await interaction.editReply(`❌ Lỗi khi chạy Phòng 1: \`${err.message}\``);
      }
      return;
    }
  }

  // 2. APPROVAL & REVISION BUTTONS
  if (interaction.isButton()) {
    const [action, jobId, stepStr] = interaction.customId.split(':');
    const stepIdx = Number(stepStr);
    const job = jobs.get(jobId);
    if (!job) { await interaction.reply({ content: '⚠️ Dự án này không còn trong bộ nhớ Bot (Bot vừa khởi động lại). Hãy tạo mới bằng `/giaoviec`.', ephemeral: true }); return; }

    // Open Modal for revision feedback!
    if (action === 'revise') {
      const modal = new ModalBuilder().setCustomId(`modal_revise:${jobId}:${stepIdx}`).setTitle(`Yêu cầu ${PIPELINE[stepIdx].manager} sửa lại`);
      const input = new TextInputBuilder()
        .setCustomId('feedback')
        .setLabel('Bạn muốn phòng này chỉnh sửa điểm nào?')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Ví dụ: Viết Hook gắt hơn, nhấn mạnh giá 1,5tr, đổi góc so sánh sang JBL...')
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(input));
      await interaction.showModal(modal);
      return;
    }

    await interaction.deferUpdate();
    await interaction.editReply({ components: [] }); // Disable old buttons cleanly

    if (action === 'approve') {
      logEvent({ type: 'mgr_approve', actor: PIPELINE[stepIdx].id, target: 'dieu-phoi', card_id: jobId, status: 'done', msg: `Chủ kênh duyệt ${PIPELINE[stepIdx].title}` });
      const nextStep = stepIdx + 1;
      if (nextStep >= PIPELINE.length) {
        await finishJob(client, interaction.channel, job);
        return;
      }
      job.step = nextStep;
      const loadingMsg = await interaction.channel.send(`⏳ Đã duyệt **${PIPELINE[stepIdx].title}**! Đang chuyển hồ sơ sang **${PIPELINE[nextStep].title}**...`);
      try {
        const out = await runDeptAI(PIPELINE[nextStep], job.topic, buildContext(job));
        job.outputs[PIPELINE[nextStep].id] = out;
        await loadingMsg.edit({ content: `📩 **${PIPELINE[nextStep].manager}** đã hoàn tất và trình duyệt:`, embeds: [buildDeptEmbed(job, nextStep, out)], components: buildApprovalButtons(jobId, nextStep) });
      } catch (err) {
        await loadingMsg.edit(`❌ Lỗi tại **${PIPELINE[nextStep].title}**: \`${err.message}\``);
      }
      return;
    }

    if (action === 'auto') {
      const statusMsg = await interaction.channel.send(`⚡ Đang bật chế độ **Tự động chạy hết các phòng còn lại** cho **[${jobId}]**...`);
      try {
        for (let i = stepIdx + 1; i < PIPELINE.length; i++) {
          job.step = i;
          await statusMsg.edit(`⚡ [${jobId}] Đang chạy **${PIPELINE[i].title}** (${i + 1}/${PIPELINE.length})...`);
          const out = await runDeptAI(PIPELINE[i], job.topic, buildContext(job));
          job.outputs[PIPELINE[i].id] = out;
          logEvent({ type: 'mgr_approve', actor: PIPELINE[i].id, target: 'dieu-phoi', card_id: jobId, status: 'done', msg: `Auto-pass ${PIPELINE[i].title}` });
        }
        await statusMsg.edit(`✅ Đã chạy xong cả **5/5 Phòng ban** cho **[${jobId}]**! Đang gửi hồ sơ tổng hợp...`);
        await finishJob(client, interaction.channel, job);
      } catch (err) {
        await statusMsg.edit(`❌ Lỗi trong quá trình chạy tự động: \`${err.message}\``);
      }
      return;
    }

    if (action === 'render') {
      const statusMsg = await interaction.channel.send(`🎬 **Phòng 4 (Studio AI & FFmpeg)** đang tự động dựng video dọc **9:16 (.mp4)** + giọng đọc AI tiếng Việt cho **[${jobId}]**... *(chờ ~15–25 giây)*`);
      try {
        const scriptText = [job.outputs['dept-content'], job.outputs['dept-trend']].filter(Boolean).join('\n');
        const result = await renderTikTokVideo({
          jobId: job.id,
          topic: job.topic,
          script: scriptText,
          mediaUrl: job.mediaUrl || ''
        });
        job.videoPath = result.videoPath;
        job.videoFilename = result.filename;
        const pubBase = getPublicBaseUrl();
        job.videoUrl = pubBase ? `${pubBase}/videos/${encodeURIComponent(result.filename)}` : '';

        const mp4File = new AttachmentBuilder(result.videoPath, { name: `${job.id}_tiktok_9x16.mp4` });
        const pubRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`publish_inbox:${job.id}:0`)
            .setLabel('📥 Duyệt & Đẩy Bản Nháp TikTok (Gắn giỏ hàng)')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`publish_direct:${job.id}:0`)
            .setLabel('🚀 Duyệt & Đăng Thẳng TikTok')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId(`render:${job.id}:0`)
            .setLabel('🔄 Dựng Lại')
            .setStyle(ButtonStyle.Secondary)
        );
        await statusMsg.edit(`✅ **Phòng 4** đã dựng xong video **9:16 (.mp4)** (${Math.round(result.sizeBytes / 1024)} KB, ${result.durationSec}s${result.hasVoiceover ? ', có giọng đọc tiếng Việt' : ''})! Xem trước bên dưới rồi bấm duyệt đăng TikTok:`);
        await interaction.channel.send({
          content: `🎥 **Bản dựng xem trước [${job.id}]** — _${job.topic}_${job.videoUrl ? `\n🔗 Link tải MP4: ${job.videoUrl}` : ''}`,
          files: [mp4File],
          components: [pubRow]
        });
        logEvent({ type: 'video_render', actor: 'mgr-studio', target: 'user', card_id: job.id, status: 'done', msg: `Dựng xong ${result.filename}` });
      } catch (err) {
        await statusMsg.edit(`❌ Lỗi khi dựng video .mp4: \`${err.message}\``);
      }
      return;
    }

    if (action === 'publish_inbox' || action === 'publish_direct') {
      const mode = action === 'publish_direct' ? 'direct' : 'inbox';
      const pubMsg = await interaction.channel.send(`🎵 **Phòng 5 (SEO & Xuất bản)** đang tải video **[${job.id}]** lên TikTok (${mode === 'inbox' ? 'Bản nháp / Hộp thư' : 'Đăng thẳng'})...`);
      try {
        const caption = `${job.topic} #reviewcongnghe #tiktokshop #techreview`;
        const res = await publishVideoToTikTok({
          videoPath: job.videoPath,
          videoUrl: job.videoUrl || '',
          title: job.topic,
          caption,
          mode,
          privacyLevel: process.env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY'
        });
        await pubMsg.edit(`✅ ${res.message}`);
        logEvent({ type: 'tiktok_publish', actor: 'mgr-growth', target: 'tiktok', card_id: job.id, status: 'done', msg: res.message });
        notifyTelegram(`🎵 <b>ĐÃ ĐĂNG TIKTOK [${job.id}]</b>\n${res.message}`);
      } catch (err) {
        await pubMsg.edit(`❌ Chưa đẩy được lên TikTok: \`${err.message}\`\n💡 Hãy gõ \`/tiktok\` hoặc mở Web Tầng 20 → **⚙️ Kết nối AI, Discord & TikTok** để kết nối tài khoản TikTok trước nhé!`);
      }
      return;
    }
    return;
  }

  // 3. REVISION MODAL SUBMISSION
  if (interaction.isModalSubmit() && interaction.customId.startsWith('modal_revise:')) {
    const [, jobId, stepStr] = interaction.customId.split(':');
    const stepIdx = Number(stepStr);
    const job = jobs.get(jobId);
    const feedback = interaction.fields.getTextInputValue('feedback').trim();
    if (!job) { await interaction.reply({ content: '⚠️ Không tìm thấy dự án.', ephemeral: true }); return; }

    await interaction.deferReply();
    try {
      const out = await runDeptAI(PIPELINE[stepIdx], job.topic, buildContext(job), feedback);
      job.outputs[PIPELINE[stepIdx].id] = out;
      logEvent({ type: 'revision', actor: PIPELINE[stepIdx].id, target: 'user', card_id: jobId, status: 'revision', msg: `Sửa lại theo góp ý: ${feedback}` });
      await interaction.editReply({
        content: `🔄 **${PIPELINE[stepIdx].manager}** đã chỉnh sửa theo góp ý: _"${feedback}"_ — mời bạn duyệt lại:`,
        embeds: [buildDeptEmbed(job, stepIdx, out)],
        components: buildApprovalButtons(jobId, stepIdx)
      });
    } catch (err) {
      await interaction.editReply(`❌ Lỗi khi sửa lại: \`${err.message}\``);
    }
  }
});

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error('Body quá lớn'));
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(obj));
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

// Cloud 24/7 Studio API & Health-Check Server (Render / Railway / Koyeb / Fly.io)
const PORT = Number(process.env.PORT || 0);
let healthServer = null;
if (PORT > 0) {
  healthServer = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      });
      res.end();
      return;
    }

    const fullUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const urlPath = fullUrl.pathname;

    try {
      // 0. Serve Floor-20 3D Web HQ directly on Render (/studio or browser GET /) — zero GitHub Pages delay!
      const studioHtmlPath = path.join(__dirname, '..', 'index.html');
      const wantsHtml = (req.headers.accept || '').includes('text/html');
      if ((urlPath === '/studio' || (urlPath === '/' && wantsHtml)) && req.method === 'GET' && fs.existsSync(studioHtmlPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        fs.createReadStream(studioHtmlPath).pipe(res);
        return;
      }

      // 1. Health check (UptimeRobot + Render)
      if (urlPath === '/' || urlPath === '/health') {
        const ttCfg = getTikTokConfig(req);
        const ttTok = loadTikTokTokens();
        return sendJson(res, 200, {
          ok: true,
          service: 'dieu-phoi-discord-bot',
          bot: client.user?.tag || 'connecting',
          ready: client.isReady(),
          guilds: client.guilds.cache.size,
          loginError: loginError || undefined,
          mode: GEMINI_API_KEY ? `Gemini AI (${GEMINI_MODEL})` : 'Demo Mode',
          tiktokConfigured: Boolean(ttCfg.clientKey && ttCfg.clientSecret),
          tiktokConnected: Boolean(ttTok),
          tiktokUser: ttTok?.user?.display_name || undefined,
          tiktokWebhookConfigured: Boolean(ttCfg.webhookUrl),
          telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
          hasFfmpeg: Boolean(getFfmpegPath()),
          activeJobs: jobs.size,
          uptimeSec: Math.round(process.uptime())
        });
      }

      // 2. TikTok OAuth2 Status API (used by Floor-20 3D Web HQ)
      if (urlPath === '/api/tiktok/status' && req.method === 'GET') {
        const cfg = getTikTokConfig(req);
        const tok = loadTikTokTokens();
        return sendJson(res, 200, {
          ok: true,
          configured: Boolean(cfg.clientKey && cfg.clientSecret),
          connected: Boolean(tok),
          webhookConfigured: Boolean(cfg.webhookUrl),
          user: tok?.user || null,
          connectedAt: tok?.connected_at || null,
          redirectUri: cfg.redirectUri,
          authUrl: cfg.publicBaseUrl ? `${cfg.publicBaseUrl}/auth/tiktok` : '/auth/tiktok',
          publicBaseUrl: cfg.publicBaseUrl,
          hasFfmpeg: Boolean(getFfmpegPath())
        });
      }

      // 3. TikTok OAuth2 Start Redirect
      if (urlPath === '/auth/tiktok' && req.method === 'GET') {
        const cfg = getTikTokConfig(req);
        if (!cfg.clientKey || !cfg.clientSecret) {
          return sendHtml(res, 400, `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:32px;max-width:640px;margin:auto"><h2>⚠️ Chưa cấu hình TikTok Developer App trên Render</h2><p>Để kết nối tài khoản TikTok chính chủ (OAuth2), bạn cần thêm 2 biến môi trường trong mục <b>Environment</b> trên Render:</p><ul><li><code>TIKTOK_CLIENT_KEY</code></li><li><code>TIKTOK_CLIENT_SECRET</code></li></ul><p>Và điền <b>Redirect URI</b> này vào TikTok Developer Portal (<code>https://developers.tiktok.com</code> → Login Kit):</p><pre style="background:#1e293b;padding:12px;border-radius:8px;overflow:auto">${cfg.redirectUri || 'https://<app-cua-ban>.onrender.com/auth/tiktok/callback'}</pre><p><a href="/studio" style="color:#38bdf8">← Quay lại Văn phòng 3D Tầng 20</a></p></body>`);
        }
        const authUrl = createTikTokAuthUrl(req);
        res.writeHead(302, { Location: authUrl });
        res.end();
        return;
      }

      // 4. TikTok OAuth2 Callback
      if (urlPath === '/auth/tiktok/callback' && req.method === 'GET') {
        const errParam = fullUrl.searchParams.get('error');
        if (errParam) {
          return sendHtml(res, 400, `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:32px;max-width:640px;margin:auto"><h2>❌ TikTok từ chối cấp quyền</h2><p>${errParam}: ${fullUrl.searchParams.get('error_description') || ''}</p><p><a href="/studio" style="color:#38bdf8">← Quay lại Văn phòng 3D Tầng 20</a></p></body>`);
        }
        const code = fullUrl.searchParams.get('code') || '';
        const state = fullUrl.searchParams.get('state') || '';
        if (!code) return sendHtml(res, 400, 'Thiếu mã xác thực code từ TikTok.');
        const record = await exchangeTikTokCode(code, state, req);
        return sendHtml(res, 200, `<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:32px;max-width:680px;margin:auto"><h2 style="color:#34d399">✅ Đã kết nối tài khoản TikTok thành công!</h2><p>Tài khoản: <b>${record.user?.display_name || 'TikTok Account'}</b></p><p>Từ bây giờ mỗi khi bạn bấm <b>Duyệt & Đăng TikTok</b> trên Web Tầng 20 hoặc Discord, Bot sẽ tự đẩy video .mp4 lên TikTok cho bạn!</p>${record.refresh_token ? `<div style="background:#1e293b;border:1px solid #334155;padding:14px;border-radius:10px;margin:18px 0"><b>💡 Mẹo giữ kết nối vĩnh viễn khi Render Free khởi động lại:</b><p style="font-size:13px;color:#cbd5e1">Copy chuỗi bên dưới và dán vào biến <code>TIKTOK_REFRESH_TOKEN</code> trong mục <b>Environment</b> trên Render (chỉ cần làm 1 lần):</p><textarea readonly onclick="this.select()" style="width:100%;height:74px;background:#020617;color:#38bdf8;border:1px solid #334155;border-radius:6px;padding:8px;font-family:monospace">${record.refresh_token}</textarea></div>` : ''}<p><a href="/studio" style="display:inline-block;background:#06b6d4;color:#020617;font-weight:700;padding:10px 18px;border-radius:8px;text-decoration:none">🚀 Quay lại Văn phòng 3D Tầng 20</a></p></body>`);
      }

      // 5. Disconnect TikTok
      if (urlPath === '/api/tiktok/disconnect' && req.method === 'POST') {
        clearTikTokTokens();
        return sendJson(res, 200, { ok: true, message: 'Đã ngắt kết nối TikTok khỏi máy chủ.' });
      }

      // 6. Render real 9:16 TikTok .mp4 video from Web HQ
      if (urlPath === '/api/video/render' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const result = await renderTikTokVideo({
          jobId: body.jobId || 'WEB',
          topic: body.topic || 'Review Công Nghệ 2026',
          script: body.script || '',
          hook: body.hook || '',
          cta: body.cta || '',
          mediaUrl: body.mediaUrl || ''
        });
        const pubBase = getPublicBaseUrl(req);
        return sendJson(res, 200, {
          ok: true,
          filename: result.filename,
          videoUrl: pubBase ? `${pubBase}/videos/${encodeURIComponent(result.filename)}` : `/videos/${encodeURIComponent(result.filename)}`,
          sizeBytes: result.sizeBytes,
          durationSec: result.durationSec,
          hasVoiceover: result.hasVoiceover,
          usedProductImage: result.usedProductImage
        });
      }

      // 7. Stream rendered .mp4 video (for Web preview & Webhook download)
      if (urlPath.startsWith('/videos/') && req.method === 'GET') {
        const safeName = path.basename(decodeURIComponent(urlPath.slice('/videos/'.length)));
        const filePath = path.join(RENDERS_DIR, safeName);
        if (!safeName.endsWith('.mp4') || !fs.existsSync(filePath)) {
          return sendJson(res, 404, { ok: false, error: 'Không tìm thấy file video .mp4' });
        }
        const stat = fs.statSync(filePath);
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*'
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      // 8. Approve & Publish rendered .mp4 video to TikTok (Official API or Webhook)
      if (urlPath === '/api/tiktok/publish' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const safeName = body.filename ? path.basename(body.filename) : '';
        const videoPath = safeName ? path.join(RENDERS_DIR, safeName) : '';
        const pubBase = getPublicBaseUrl(req);
        const videoUrl = body.videoUrl || (safeName && pubBase ? `${pubBase}/videos/${encodeURIComponent(safeName)}` : '');
        const result = await publishVideoToTikTok({
          videoPath,
          videoUrl,
          title: body.title || 'Review Công Nghệ',
          caption: body.caption || body.title || '',
          mode: body.mode || 'inbox',
          privacyLevel: body.privacyLevel || process.env.TIKTOK_PRIVACY_LEVEL || 'SELF_ONLY',
          overrideWebhookUrl: body.webhookUrl || ''
        }, req);
        notifyTelegram(`🎵 <b>ĐÃ ĐĂNG TIKTOK TỪ WEB TẦNG 20</b>\n${result.message}`);
        return sendJson(res, 200, result);
      }

      // 9. Test Telegram notification
      if (urlPath === '/api/telegram/test' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const tg = await notifyTelegram(
          '✅ <b>DIEU-PHOI SPACE STUDIO</b> đã kết nối thành công với Telegram của bạn!',
          body.token || '',
          body.chatId || ''
        );
        return sendJson(res, tg.ok ? 200 : 400, tg.ok ? { ok: true, message: 'Đã gửi tin thử sang Telegram!' } : { ok: false, error: 'Không gửi được Telegram — hãy kiểm tra Bot Token & Chat ID.' });
      }

      return sendJson(res, 404, { ok: false, error: 'Not Found' });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err?.message || String(err) });
    }
  });
  healthServer.listen(PORT, '0.0.0.0', () => {
    console.log(`☁️ Cloud Studio API & Health Server đang lắng nghe tại cổng ${PORT} (/health, /auth/tiktok, /api/video/render, /api/tiktok/publish)`);
  });
}

process.on('unhandledRejection', (err) => {
  console.error('⚠️ Unhandled rejection:', err?.message || err);
});

function shutdown(signal) {
  console.log(`\n🛑 Đang tắt Bot an toàn (${signal})...`);
  if (healthServer) healthServer.close();
  client.destroy();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(DISCORD_BOT_TOKEN).catch((err) => {
  loginError = err?.message || String(err);
  console.error('❌ Đăng nhập Discord thất bại:', loginError, '— Hãy kiểm tra lại DISCORD_BOT_TOKEN trong mục Environment trên Render!');
});
