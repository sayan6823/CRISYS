import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

import {
  db,
  STORAGE_DIR,
  REGISTRY_DIR,
  SYNTHETIC_SUSPECTS,
  hashPassword,
  verifyPassword
} from './db.js';
import {
  renderForensicSketchPng,
  renderCaseEvidenceSheet
} from './sketchEngine.js';
import {
  runForensicPromptAgents,
  synthesizeCompositeImage,
  matchSuspectRegistry
} from './agentPipeline.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '..', '.env') });

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SAMPLES_DIR = path.join(ROOT_DIR, 'storage', 'samples');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
fs.mkdirSync(SAMPLES_DIR, { recursive: true });

const PORT = Number(process.env.PORT || (process.env.SPACE_ID ? 7860 : 5000));
const app = express();
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

const PUBLIC_SHOWCASE = [
  {
    id: 'sample-1',
    badge: 'CASE SAMPLE 01 // WITNESS STATEMENT',
    title: 'Structured Facial Composite Synthesis',
    inputPrompt:
      'Adult woman with an oval face, almond-shaped eyes with long eyelashes, medium-length wavy hair parted to the side, thin arched eyebrows, small button nose, round glasses, calm serene expression.',
    extractedTags: ['Female · Adult', 'Oval Face', 'Almond Eyes', 'Button Nose', 'Round Glasses', 'Wavy Side-Part'],
    engineLabel: 'Agentic NLP + Forensic Graphite Pipeline',
    imageUrl: '/api/public/samples/sample-1.png',
    attributes: {
      gender: 'female',
      ageGroup: 'late 20s',
      faceType: 'oval',
      eyeType: 'almond-shaped with long eyelashes',
      eyebrows: 'thin arched',
      noseShape: 'small button',
      mouthType: 'full lips slightly smiling',
      hairStyle: 'medium-length wavy parted to the side',
      hairColor: 'dark brown',
      facialHair: 'none',
      glasses: 'round glasses',
      expression: 'calm serene',
      skinTone: 'fair'
    },
    seed: 204811
  },
  {
    id: 'sample-2',
    badge: 'CASE SAMPLE 02 // DETECTIVE BRIEFING',
    title: 'Free-Text Narrative to Suspect Portrait',
    inputPrompt:
      'Man in his early 30s with a well-defined oval face, warm tan skin, neatly trimmed medium-length beard that fades on the sides, dark brown wavy fade haircut flowing to the right, confident demeanor.',
    extractedTags: ['Male · Early 30s', 'Oval Face', 'Warm Tan', 'Trimmed Beard', 'Wavy Fade', 'Thoughtful'],
    engineLabel: 'Prompt Condenser + OpenCV Sketch DSP',
    imageUrl: '/api/public/samples/sample-2.png',
    attributes: {
      gender: 'male',
      ageGroup: 'early 30s',
      faceType: 'oval',
      eyeType: 'almond-shaped',
      eyebrows: 'thick straight',
      noseShape: 'medium straight',
      mouthType: 'neutral',
      hairStyle: 'fade haircut with wavy top flowing right',
      hairColor: 'dark brown',
      facialHair: 'neatly trimmed medium beard',
      glasses: 'none',
      expression: 'confident thoughtful',
      skinTone: 'warm tan'
    },
    seed: 318944
  },
  {
    id: 'sample-3',
    badge: 'CASE SAMPLE 03 // ITERATIVE REFINEMENT',
    title: 'Multi-Turn Attribute Correction & Retry',
    inputPrompt:
      'Teenager, round face with full cheeks, large almond-shaped eyes, broad flat nose, deep rich ebony skin tones, short tightly curled afro, thick black-rimmed glasses slightly askew, startled expression.',
    extractedTags: ['Teenager', 'Round Face', 'Broad Flat Nose', 'Thick Glasses', 'Tightly Curled', 'Startled'],
    engineLabel: 'Multi-Turn Refiner + Registry Cross-Match',
    imageUrl: '/api/public/samples/sample-3.png',
    attributes: {
      gender: 'male',
      ageGroup: 'teenager',
      faceType: 'round with full cheeks',
      eyeType: 'large almond-shaped',
      eyebrows: 'raised arched',
      noseShape: 'broad flat',
      mouthType: 'slightly open',
      hairStyle: 'short tightly curled afro',
      hairColor: 'black',
      facialHair: 'none',
      glasses: 'thick black-rimmed glasses',
      expression: 'startled surprised',
      skinTone: 'deep rich ebony'
    },
    seed: 551029
  }
];

async function bootstrapAssets() {
  await db.init();

  for (const item of PUBLIC_SHOWCASE) {
    const outPath = path.join(SAMPLES_DIR, `${item.id}.png`);
    if (!fs.existsSync(outPath)) {
      const buf = await renderForensicSketchPng(item.attributes, item.seed);
      fs.writeFileSync(outPath, buf);
    }
  }

  for (let i = 0; i < SYNTHETIC_SUSPECTS.length; i++) {
    const s = SYNTHETIC_SUSPECTS[i];
    const sketchPath = path.join(REGISTRY_DIR, s.sketch_file);
    let buf = fs.existsSync(sketchPath) ? fs.readFileSync(sketchPath) : null;
    if (!buf) {
      buf = await renderForensicSketchPng(s.attributes, 710000 + i * 1337);
      fs.writeFileSync(sketchPath, buf);
    }

    await db.run(
      `INSERT INTO suspect_registry
       (id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, sketch_data, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      s.id,
      s.record_code,
      s.full_name,
      s.alias,
      s.age,
      s.gender,
      s.status,
      s.charges,
      JSON.stringify(s.attributes),
      s.sketch_file,
      buf,
      s.notes,
      new Date().toISOString()
    );
  }
}

async function getSessionUser(req) {
  const token = req.cookies?.crisys_session || req.headers['x-session-token'];
  if (!token) return null;

  const row = await db.get(
    `SELECT u.id, u.username, u.full_name, u.rank, u.badge_id, u.role, s.expires_at, s.remember_me
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    token
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.run('DELETE FROM sessions WHERE token = ?', token);
    return null;
  }
  return row;
}

async function requireAuth(req, res, next) {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function getUserSettings(userId) {
  let row = await db.get('SELECT * FROM app_settings WHERE user_id = ?', userId);
  if (!row) {
    await db.run(
      `INSERT INTO app_settings (user_id, preferred_engine, apply_pencil_filter, updated_at)
       VALUES (?, 'auto', 1, ?)
       ON CONFLICT (user_id) DO NOTHING`,
      userId,
      new Date().toISOString()
    );
    row = await db.get('SELECT * FROM app_settings WHERE user_id = ?', userId);
  }
  return row;
}

// ---------- PUBLIC ENDPOINTS ----------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'CRISYS Forensic Workstation',
    storageMode: db.modeLabel,
    isPersistentCloud: db.isPostgres,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/public/showcase', (_req, res) => {
  res.json({
    storageMode: db.modeLabel,
    isPersistentCloud: db.isPostgres,
    samples: PUBLIC_SHOWCASE.map(({ id, badge, title, inputPrompt, extractedTags, engineLabel, imageUrl }) => ({
      id,
      badge,
      title,
      inputPrompt,
      extractedTags,
      engineLabel,
      imageUrl
    }))
  });
});

app.get('/api/public/samples/:fileName', (req, res) => {
  const safeName = path.basename(req.params.fileName);
  const fullPath = path.join(SAMPLES_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

// ---------- AUTH ENDPOINTS ----------
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password, rememberMe = false, verifyOnly = false } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = await db.get('SELECT * FROM users WHERE username = ?', String(username).trim());
    if (!user || !verifyPassword(String(password), user.salt, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid officer credentials. Verify Officer ID and passkey.' });
    }

    if (verifyOnly) {
      return res.json({ verified: true });
    }

    const persistSession = Boolean(rememberMe);
    const token = crypto.randomBytes(32).toString('hex');
    const ttlMs = persistSession ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    await db.run(
      'INSERT INTO sessions (token, user_id, remember_me, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
      token,
      user.id,
      persistSession ? 1 : 0,
      expiresAt,
      new Date().toISOString()
    );

    const cookieOpts = {
      httpOnly: true,
      sameSite: 'lax'
    };
    if (persistSession) {
      cookieOpts.maxAge = ttlMs;
    }
    res.cookie('crisys_session', token, cookieOpts);

    res.json({
      rememberMe: persistSession,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        rank: user.rank,
        badge_id: user.badge_id,
        role: user.role
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Authentication service error.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = req.cookies?.crisys_session;
  if (token) {
    await db.run('DELETE FROM sessions WHERE token = ?', token);
  }
  res.clearCookie('crisys_session');
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const settings = await getUserSettings(req.user.id);
  res.json({
    rememberMe: Boolean(req.user.remember_me),
    user: {
      id: req.user.id,
      username: req.user.username,
      full_name: req.user.full_name,
      rank: req.user.rank,
      badge_id: req.user.badge_id,
      role: req.user.role
    },
    storageMode: db.modeLabel,
    isPersistentCloud: db.isPostgres,
    settings: {
      preferred_engine: settings.preferred_engine,
      apply_pencil_filter: Boolean(settings.apply_pencil_filter),
      hasHfToken: Boolean(settings.hf_token || process.env.HF_TOKEN),
      hasOpenaiKey: Boolean(settings.openai_key || process.env.OPENAI_API_KEY),
      hasGeminiKey: Boolean(settings.gemini_key || process.env.GEMINI_API_KEY)
    }
  });
});

app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New passkey must be at least 6 characters.' });
  }
  const user = await db.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!verifyPassword(String(currentPassword), user.salt, user.password_hash)) {
    return res.status(401).json({ error: 'Current passkey is incorrect.' });
  }
  const { hash, salt } = hashPassword(String(newPassword));
  await db.run('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', hash, salt, req.user.id);
  res.json({ ok: true });
});

// ---------- SETTINGS ENDPOINTS ----------
app.get('/api/settings', requireAuth, async (req, res) => {
  const s = await getUserSettings(req.user.id);
  res.json({
    preferred_engine: s.preferred_engine,
    apply_pencil_filter: Boolean(s.apply_pencil_filter),
    hasHfToken: Boolean(s.hf_token || process.env.HF_TOKEN),
    hasOpenaiKey: Boolean(s.openai_key || process.env.OPENAI_API_KEY),
    hasGeminiKey: Boolean(s.gemini_key || process.env.GEMINI_API_KEY)
  });
});

app.put('/api/settings', requireAuth, async (req, res) => {
  const current = await getUserSettings(req.user.id);
  const { preferred_engine, apply_pencil_filter, hf_token, openai_key, gemini_key } = req.body || {};

  const nextEngine = preferred_engine ?? current.preferred_engine;
  const nextFilter = apply_pencil_filter !== undefined ? (apply_pencil_filter ? 1 : 0) : current.apply_pencil_filter;
  const nextHf = hf_token !== undefined ? String(hf_token).trim() : current.hf_token;
  const nextOpenai = openai_key !== undefined ? String(openai_key).trim() : current.openai_key;
  const nextGemini = gemini_key !== undefined ? String(gemini_key).trim() : current.gemini_key;

  await db.run(
    `UPDATE app_settings
     SET preferred_engine = ?, apply_pencil_filter = ?, hf_token = ?, openai_key = ?, gemini_key = ?, updated_at = ?
     WHERE user_id = ?`,
    nextEngine,
    nextFilter,
    nextHf,
    nextOpenai,
    nextGemini,
    new Date().toISOString(),
    req.user.id
  );

  res.json({
    preferred_engine: nextEngine,
    apply_pencil_filter: Boolean(nextFilter),
    hasHfToken: Boolean(nextHf || process.env.HF_TOKEN),
    hasOpenaiKey: Boolean(nextOpenai || process.env.OPENAI_API_KEY),
    hasGeminiKey: Boolean(nextGemini || process.env.GEMINI_API_KEY)
  });
});

// ---------- CASE CHATS ENDPOINTS ----------
function generateCaseCode() {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `CB-${year}-${suffix}`;
}

app.get('/api/chats', requireAuth, async (req, res) => {
  const rows = await db.all(
    `SELECT c.id, c.user_id, c.case_code, c.title, c.status, c.active_attributes_json, c.created_at, c.updated_at,
      (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) AS message_count,
      (SELECT COUNT(*) FROM generated_images gi WHERE gi.chat_id = c.id) AS image_count,
      (SELECT gi.file_name FROM generated_images gi WHERE gi.chat_id = c.id ORDER BY gi.created_at DESC LIMIT 1) AS latest_image
     FROM chats c
     WHERE c.user_id = ?
     ORDER BY c.updated_at DESC, c.created_at DESC`,
    req.user.id
  );

  res.json({
    chats: rows.map((r) => ({
      ...r,
      message_count: Number(r.message_count || 0),
      image_count: Number(r.image_count || 0),
      active_attributes: JSON.parse(r.active_attributes_json || '{}'),
      latest_image_url: r.latest_image ? `/api/images/file/${r.latest_image}` : null
    }))
  });
});

app.post('/api/chats', requireAuth, async (req, res) => {
  const id = crypto.randomUUID();
  const caseCode = generateCaseCode();
  const title = (req.body?.title || '').trim() || `Forensic Case ${caseCode}`;
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO chats (id, user_id, case_code, title, status, active_attributes_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'ACTIVE', '{}', ?, ?)`,
    id,
    req.user.id,
    caseCode,
    title,
    now,
    now
  );

  const chat = await db.get('SELECT * FROM chats WHERE id = ?', id);
  res.status(201).json({
    chat: {
      ...chat,
      active_attributes: {},
      message_count: 0,
      image_count: 0,
      latest_image_url: null
    }
  });
});

app.get('/api/chats/:id', requireAuth, async (req, res) => {
  const chat = await db.get('SELECT * FROM chats WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  const messages = await db.all(
    'SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, id ASC',
    chat.id
  );
  const images = await db.all(
    `SELECT id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, is_retry_of, created_at
     FROM generated_images WHERE chat_id = ? ORDER BY created_at ASC, id ASC`,
    chat.id
  );

  const imagesByMessage = new Map();
  for (const img of images) {
    if (!imagesByMessage.has(img.message_id)) imagesByMessage.set(img.message_id, []);
    imagesByMessage.get(img.message_id).push({
      ...img,
      url: `/api/images/file/${img.file_name}`
    });
  }

  res.json({
    chat: {
      ...chat,
      active_attributes: JSON.parse(chat.active_attributes_json || '{}')
    },
    messages: messages.map((m) => ({
      ...m,
      attributes: JSON.parse(m.attributes_json || '{}'),
      agent_trace: JSON.parse(m.agent_trace_json || '[]'),
      images: imagesByMessage.get(m.id) || []
    }))
  });
});

app.patch('/api/chats/:id', requireAuth, async (req, res) => {
  const chat = await db.get('SELECT * FROM chats WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : chat.title;
  const status = req.body?.status !== undefined ? String(req.body.status).trim() : chat.status;

  await db.run(
    'UPDATE chats SET title = ?, status = ?, updated_at = ? WHERE id = ?',
    title || chat.title,
    status || chat.status,
    new Date().toISOString(),
    chat.id
  );
  res.json({ ok: true, title, status });
});

app.delete('/api/chats/:id', requireAuth, async (req, res) => {
  const chat = await db.get('SELECT * FROM chats WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  const images = await db.all('SELECT file_name FROM generated_images WHERE chat_id = ?', chat.id);
  for (const img of images) {
    const filePath = path.join(STORAGE_DIR, path.basename(img.file_name));
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore transient unlink errors
      }
    }
  }

  await db.run('DELETE FROM chats WHERE id = ?', chat.id);
  res.json({ ok: true, deletedImages: images.length });
});

// ---------- COMPOSITE GENERATION & RETRY ----------
app.post('/api/chats/:id/generate', requireAuth, async (req, res) => {
  try {
    const isDraft = req.params.id === 'draft';
    let chat = null;
    if (!isDraft) {
      chat = await db.get('SELECT * FROM chats WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
      if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });
    }

    const { prompt = '', structuredOverrides = {}, engineOverride, applyPencilFilter } = req.body || {};
    const trimmedPrompt = String(prompt).trim();
    const hasOverrides = structuredOverrides && Object.values(structuredOverrides).some((v) => String(v || '').trim() !== '');
    if (!trimmedPrompt && !hasOverrides) {
      return res.status(400).json({ error: 'Provide a witness description or select suspect facial attributes.' });
    }

    const settings = await getUserSettings(req.user.id);
    const previousAttributes = chat ? JSON.parse(chat.active_attributes_json || '{}') : {};

    // 1. Run Agentic NLP + Prompt Condenser
    const { attributes, condensedPrompt, trace } = await runForensicPromptAgents({
      text: trimmedPrompt,
      structuredOverrides,
      previousAttributes,
      settings
    });

    // 2. Synthesize Image FIRST (so failed/aborted drafts never create empty chats in DB)
    const chosenEngine = engineOverride || settings.preferred_engine || 'auto';
    const usePencilFilter = applyPencilFilter !== undefined ? Boolean(applyPencilFilter) : Boolean(settings.apply_pencil_filter);
    const seed = Math.floor(100000 + Math.random() * 899999);

    const synth = await synthesizeCompositeImage({
      condensedPrompt,
      attributes,
      engine: chosenEngine,
      seed,
      applyPencilFilter: usePencilFilter,
      settings
    });

    trace.push({
      step: '03_IMAGE_SYNTHESIS_DISPATCH',
      agent: synth.modelLabel,
      status: 'COMPLETED',
      durationMs: synth.latencyMs,
      summary: `Composite rendered via ${synth.engine} (Seed ${synth.seed})`
    });

    // 3. Persist new chat ONLY now that synthesis succeeded
    const tUser = new Date().toISOString();
    const tAssistant = new Date(Date.now() + 2).toISOString();

    if (isDraft) {
      const newChatId = crypto.randomUUID();
      const caseCode = generateCaseCode();
      const autoTitle = trimmedPrompt
        ? trimmedPrompt.length > 48
          ? `${trimmedPrompt.slice(0, 48)}...`
          : trimmedPrompt
        : `Forensic Case ${caseCode}`;

      await db.run(
        `INSERT INTO chats (id, user_id, case_code, title, status, active_attributes_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
        newChatId,
        req.user.id,
        caseCode,
        autoTitle,
        JSON.stringify(attributes),
        tUser,
        tAssistant
      );
      chat = await db.get('SELECT * FROM chats WHERE id = ?', newChatId);
    }

    // 4. Persist user + assistant messages & generated image bytes
    const userMsgId = crypto.randomUUID();
    const displayUserText =
      trimmedPrompt ||
      `Structured Forensic Profile: ${Object.entries(structuredOverrides)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ')}`;

    await db.run(
      `INSERT INTO messages (id, chat_id, role, content, attributes_json, created_at)
       VALUES (?, ?, 'user', ?, ?, ?)`,
      userMsgId,
      chat.id,
      displayUserText,
      JSON.stringify(structuredOverrides || {}),
      tUser
    );

    const imageId = crypto.randomUUID();
    const fileName = `${imageId}.png`;
    fs.writeFileSync(path.join(STORAGE_DIR, fileName), synth.buffer);

    const assistantMsgId = crypto.randomUUID();
    const assistantSummary = `Forensic composite generated for ${attributes.gender !== 'unspecified' ? attributes.gender : 'subject'} (${attributes.ageGroup}). Condensed descriptor: "${condensedPrompt}"`;

    await db.run(
      `INSERT INTO messages (id, chat_id, role, content, attributes_json, condensed_prompt, agent_trace_json, created_at)
       VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?)`,
      assistantMsgId,
      chat.id,
      assistantSummary,
      JSON.stringify(attributes),
      condensedPrompt,
      JSON.stringify(trace),
      tAssistant
    );

    await db.run(
      `INSERT INTO generated_images (id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, image_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      imageId,
      assistantMsgId,
      chat.id,
      fileName,
      synth.engine,
      synth.modelLabel,
      synth.seed,
      condensedPrompt,
      synth.sketchMode,
      synth.latencyMs,
      synth.buffer,
      tAssistant
    );

    let nextTitle = chat.title;
    if (!isDraft && chat.title.startsWith('Forensic Case ') && trimmedPrompt) {
      nextTitle = trimmedPrompt.length > 48 ? `${trimmedPrompt.slice(0, 48)}...` : trimmedPrompt;
    }
    if (!isDraft) {
      await db.run(
        'UPDATE chats SET active_attributes_json = ?, title = ?, updated_at = ? WHERE id = ?',
        JSON.stringify(attributes),
        nextTitle,
        tAssistant,
        chat.id
      );
    }

    const userMessage = await db.get('SELECT * FROM messages WHERE id = ?', userMsgId);
    const assistantMessage = await db.get('SELECT * FROM messages WHERE id = ?', assistantMsgId);
    const imageRow = await db.get(
      `SELECT id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, is_retry_of, created_at
       FROM generated_images WHERE id = ?`,
      imageId
    );

    res.json({
      chat: {
        ...chat,
        title: nextTitle,
        active_attributes: attributes
      },
      chatTitle: nextTitle,
      active_attributes: attributes,
      userMessage: {
        ...userMessage,
        attributes: JSON.parse(userMessage.attributes_json || '{}'),
        agent_trace: [],
        images: []
      },
      assistantMessage: {
        ...assistantMessage,
        attributes,
        agent_trace: trace,
        images: [{ ...imageRow, url: `/api/images/file/${imageRow.file_name}` }]
      }
    });
  } catch (err) {
    console.error('Generate error:', err);
    res.status(502).json({ error: err?.message || 'Composite generation failed. Please retry.' });
  }
});

app.post('/api/images/:imageId/retry', requireAuth, async (req, res) => {
  try {
    const orig = await db.get(
      `SELECT gi.id, gi.message_id, gi.chat_id, gi.engine, gi.prompt_used, m.attributes_json, m.condensed_prompt, c.user_id
       FROM generated_images gi
       JOIN messages m ON m.id = gi.message_id
       JOIN chats c ON c.id = gi.chat_id
       WHERE gi.id = ? AND c.user_id = ?`,
      req.params.imageId,
      req.user.id
    );

    if (!orig) return res.status(404).json({ error: 'Source composite not found.' });

    const settings = await getUserSettings(req.user.id);
    const attributes = JSON.parse(orig.attributes_json || '{}');
    const chosenEngine = req.body?.engineOverride || settings.preferred_engine || orig.engine || 'auto';
    const usePencilFilter =
      req.body?.applyPencilFilter !== undefined ? Boolean(req.body.applyPencilFilter) : Boolean(settings.apply_pencil_filter);
    const newSeed = Math.floor(100000 + Math.random() * 899999);

    const synth = await synthesizeCompositeImage({
      condensedPrompt: orig.condensed_prompt || orig.prompt_used,
      attributes,
      engine: chosenEngine,
      seed: newSeed,
      applyPencilFilter: usePencilFilter,
      settings
    });

    const newImageId = crypto.randomUUID();
    const fileName = `${newImageId}.png`;
    fs.writeFileSync(path.join(STORAGE_DIR, fileName), synth.buffer);
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO generated_images (id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, is_retry_of, image_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newImageId,
      orig.message_id,
      orig.chat_id,
      fileName,
      synth.engine,
      synth.modelLabel,
      synth.seed,
      orig.prompt_used,
      synth.sketchMode,
      synth.latencyMs,
      orig.id,
      synth.buffer,
      now
    );

    await db.run('UPDATE chats SET updated_at = ? WHERE id = ?', now, orig.chat_id);
    const created = await db.get(
      `SELECT id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, is_retry_of, created_at
       FROM generated_images WHERE id = ?`,
      newImageId
    );

    res.json({
      image: {
        ...created,
        url: `/api/images/file/${created.file_name}`
      }
    });
  } catch (err) {
    console.error('Retry error:', err);
    res.status(502).json({ error: err?.message || 'Retry synthesis failed.' });
  }
});

// ---------- IMAGE SERVING & DOWNLOADS ----------
app.get('/api/images/file/:fileName', requireAuth, async (req, res) => {
  const safeName = path.basename(req.params.fileName);
  const owned = await db.get(
    `SELECT gi.file_name, gi.image_data FROM generated_images gi
     JOIN chats c ON c.id = gi.chat_id
     WHERE gi.file_name = ? AND c.user_id = ?`,
    safeName,
    req.user.id
  );

  if (!owned) return res.status(404).end();
  if (owned.image_data) {
    res.setHeader('Content-Type', 'image/png');
    return res.send(Buffer.from(owned.image_data));
  }
  const fullPath = path.join(STORAGE_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

app.get('/api/images/:imageId/download', requireAuth, async (req, res) => {
  const row = await db.get(
    `SELECT gi.id, gi.file_name, gi.model_label, gi.seed, gi.prompt_used, gi.created_at, gi.image_data, c.case_code
     FROM generated_images gi
     JOIN chats c ON c.id = gi.chat_id
     WHERE gi.id = ? AND c.user_id = ?`,
    req.params.imageId,
    req.user.id
  );

  if (!row) return res.status(404).json({ error: 'Composite image not found.' });

  let rawBuffer = row.image_data ? Buffer.from(row.image_data) : null;
  if (!rawBuffer) {
    const fullPath = path.join(STORAGE_DIR, path.basename(row.file_name));
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Image file missing.' });
    rawBuffer = fs.readFileSync(fullPath);
  }

  const format = req.query.format === 'evidence' ? 'evidence' : 'raw';
  if (format === 'evidence') {
    const sheetBuf = await renderCaseEvidenceSheet(rawBuffer, {
      caseCode: row.case_code,
      createdAt: row.created_at,
      modelLabel: row.model_label,
      seed: row.seed,
      promptUsed: row.prompt_used
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="CRISYS-${row.case_code}-EVIDENCE-${row.seed}.png"`);
    return res.send(sheetBuf);
  }

  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename="CRISYS-${row.case_code}-SKETCH-${row.seed}.png"`);
  return res.send(rawBuffer);
});

// ---------- SUSPECT REGISTRY & CROSS-MATCH ----------
app.get('/api/registry', requireAuth, async (_req, res) => {
  const rows = await db.all(
    `SELECT id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, notes, created_at
     FROM suspect_registry ORDER BY created_at DESC, record_code ASC`
  );
  res.json({
    suspects: rows.map((r) => ({
      ...r,
      attributes: JSON.parse(r.attributes_json || '{}'),
      sketch_url: `/api/registry/image/${r.sketch_file}`
    }))
  });
});

app.post('/api/registry', requireAuth, async (req, res) => {
  const {
    imageId,
    full_name,
    alias = 'Unidentified',
    age = 30,
    gender = 'unspecified',
    status = 'PERSON OF INTEREST',
    charges = 'Pending Forensic Investigation',
    notes = '',
    attributes = {}
  } = req.body || {};

  if (!imageId || !full_name || !String(full_name).trim()) {
    return res.status(400).json({ error: 'Composite imageId and suspect name/label are required.' });
  }

  const imgRow = await db.get(
    `SELECT gi.file_name, gi.image_data, m.attributes_json
     FROM generated_images gi
     JOIN messages m ON m.id = gi.message_id
     JOIN chats c ON c.id = gi.chat_id
     WHERE gi.id = ? AND c.user_id = ?`,
    imageId,
    req.user.id
  );

  if (!imgRow) {
    return res.status(404).json({ error: 'Generated composite image not found.' });
  }

  let sketchBuffer = imgRow.image_data ? Buffer.from(imgRow.image_data) : null;
  if (!sketchBuffer) {
    const srcPath = path.join(STORAGE_DIR, path.basename(imgRow.file_name));
    if (!fs.existsSync(srcPath)) {
      return res.status(404).json({ error: 'Source composite file missing.' });
    }
    sketchBuffer = fs.readFileSync(srcPath);
  }

  const id = `sus-${crypto.randomUUID().slice(0, 8)}`;
  const recordCode = `NCB-IND-${Math.floor(1000 + Math.random() * 9000)}`;
  const sketchFile = `${id}.png`;
  fs.writeFileSync(path.join(REGISTRY_DIR, sketchFile), sketchBuffer);

  const mergedAttrs = {
    ...JSON.parse(imgRow.attributes_json || '{}'),
    ...(attributes || {})
  };
  const resolvedGender = gender && gender !== 'unspecified' ? gender : mergedAttrs.gender || 'unspecified';
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO suspect_registry
     (id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, sketch_data, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    recordCode,
    String(full_name).trim(),
    String(alias || 'Unidentified').trim(),
    Number(age) || 30,
    resolvedGender,
    String(status || 'PERSON OF INTEREST').trim(),
    String(charges || 'Pending Forensic Investigation').trim(),
    JSON.stringify(mergedAttrs),
    sketchFile,
    sketchBuffer,
    String(notes || '').trim(),
    now
  );

  const created = await db.get(
    `SELECT id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, notes, created_at
     FROM suspect_registry WHERE id = ?`,
    id
  );
  res.status(201).json({
    suspect: {
      ...created,
      attributes: mergedAttrs,
      sketch_url: `/api/registry/image/${created.sketch_file}`
    }
  });
});

app.delete('/api/registry/:id', requireAuth, async (req, res) => {
  const row = await db.get('SELECT id, sketch_file FROM suspect_registry WHERE id = ?', req.params.id);
  if (!row) return res.status(404).json({ error: 'Suspect record not found.' });
  if (['sus-001', 'sus-002', 'sus-003', 'sus-004', 'sus-005'].includes(row.id)) {
    return res.status(400).json({ error: 'Built-in reference dossiers cannot be deleted.' });
  }
  const sketchPath = path.join(REGISTRY_DIR, path.basename(row.sketch_file));
  if (fs.existsSync(sketchPath)) {
    try {
      fs.unlinkSync(sketchPath);
    } catch {
      // ignore
    }
  }
  await db.run('DELETE FROM suspect_registry WHERE id = ?', row.id);
  res.json({ ok: true });
});

app.get('/api/registry/image/:fileName', requireAuth, async (req, res) => {
  const safeName = path.basename(req.params.fileName);
  const row = await db.get('SELECT sketch_data FROM suspect_registry WHERE sketch_file = ?', safeName);
  if (row?.sketch_data) {
    res.setHeader('Content-Type', 'image/png');
    return res.send(Buffer.from(row.sketch_data));
  }
  const fullPath = path.join(REGISTRY_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

app.post('/api/registry/match', requireAuth, async (req, res) => {
  const { attributes } = req.body || {};
  const rows = await db.all(
    'SELECT id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, notes FROM suspect_registry'
  );
  const matches = matchSuspectRegistry(attributes || {}, rows);
  res.json({ matches });
});

// ---------- STATIC FRONTEND (PRODUCTION BUILD) ----------
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

bootstrapAssets()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`CRISYS Forensic Workstation (${db.modeLabel}) running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize CRISYS server:', err);
    process.exit(1);
  });
