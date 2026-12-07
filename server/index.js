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
  for (const item of PUBLIC_SHOWCASE) {
    const outPath = path.join(SAMPLES_DIR, `${item.id}.png`);
    if (!fs.existsSync(outPath)) {
      const buf = await renderForensicSketchPng(item.attributes, item.seed);
      fs.writeFileSync(outPath, buf);
    }
  }

  const insertSuspect = db.prepare(`
    INSERT OR IGNORE INTO suspect_registry
    (id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < SYNTHETIC_SUSPECTS.length; i++) {
    const s = SYNTHETIC_SUSPECTS[i];
    const sketchPath = path.join(REGISTRY_DIR, s.sketch_file);
    if (!fs.existsSync(sketchPath)) {
      const buf = await renderForensicSketchPng(s.attributes, 710000 + i * 1337);
      fs.writeFileSync(sketchPath, buf);
    }
    insertSuspect.run(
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
      s.notes
    );
  }
}

function getSessionUser(req) {
  const token = req.cookies?.crisys_session || req.headers['x-session-token'];
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.rank, u.badge_id, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return row;
}

function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.user = user;
  next();
}

function getUserSettings(userId) {
  let row = db.prepare('SELECT * FROM app_settings WHERE user_id = ?').get(userId);
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO app_settings (user_id) VALUES (?)').run(userId);
    row = db.prepare('SELECT * FROM app_settings WHERE user_id = ?').get(userId);
  }
  return row;
}

// ---------- PUBLIC ENDPOINTS ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'CRISYS Forensic Workstation', timestamp: new Date().toISOString() });
});

app.get('/api/public/showcase', (_req, res) => {
  res.json({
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
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim());
  if (!user || !verifyPassword(String(password), user.salt, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid officer credentials. Verify Officer ID and passkey.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, user.id, expiresAt);

  res.cookie('crisys_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.json({
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      rank: user.rank,
      badge_id: user.badge_id,
      role: user.role
    }
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.crisys_session;
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.clearCookie('crisys_session');
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const settings = getUserSettings(req.user.id);
  res.json({
    user: {
      id: req.user.id,
      username: req.user.username,
      full_name: req.user.full_name,
      rank: req.user.rank,
      badge_id: req.user.badge_id,
      role: req.user.role
    },
    settings: {
      preferred_engine: settings.preferred_engine,
      apply_pencil_filter: Boolean(settings.apply_pencil_filter),
      hasHfToken: Boolean(settings.hf_token || process.env.HF_TOKEN),
      hasOpenaiKey: Boolean(settings.openai_key || process.env.OPENAI_API_KEY),
      hasGeminiKey: Boolean(settings.gemini_key || process.env.GEMINI_API_KEY)
    }
  });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New passkey must be at least 6 characters.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(String(currentPassword), user.salt, user.password_hash)) {
    return res.status(401).json({ error: 'Current passkey is incorrect.' });
  }
  const { hash, salt } = hashPassword(String(newPassword));
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, req.user.id);
  res.json({ ok: true });
});

// ---------- SETTINGS ENDPOINTS ----------
app.get('/api/settings', requireAuth, (req, res) => {
  const s = getUserSettings(req.user.id);
  res.json({
    preferred_engine: s.preferred_engine,
    apply_pencil_filter: Boolean(s.apply_pencil_filter),
    hasHfToken: Boolean(s.hf_token || process.env.HF_TOKEN),
    hasOpenaiKey: Boolean(s.openai_key || process.env.OPENAI_API_KEY),
    hasGeminiKey: Boolean(s.gemini_key || process.env.GEMINI_API_KEY)
  });
});

app.put('/api/settings', requireAuth, (req, res) => {
  const current = getUserSettings(req.user.id);
  const { preferred_engine, apply_pencil_filter, hf_token, openai_key, gemini_key } = req.body || {};

  const nextEngine = preferred_engine ?? current.preferred_engine;
  const nextFilter = apply_pencil_filter !== undefined ? (apply_pencil_filter ? 1 : 0) : current.apply_pencil_filter;
  const nextHf = hf_token !== undefined ? String(hf_token).trim() : current.hf_token;
  const nextOpenai = openai_key !== undefined ? String(openai_key).trim() : current.openai_key;
  const nextGemini = gemini_key !== undefined ? String(gemini_key).trim() : current.gemini_key;

  db.prepare(
    `UPDATE app_settings
     SET preferred_engine = ?, apply_pencil_filter = ?, hf_token = ?, openai_key = ?, gemini_key = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(nextEngine, nextFilter, nextHf, nextOpenai, nextGemini, req.user.id);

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

app.get('/api/chats', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) AS message_count,
        (SELECT COUNT(*) FROM generated_images gi WHERE gi.chat_id = c.id) AS image_count,
        (SELECT gi.file_name FROM generated_images gi WHERE gi.chat_id = c.id ORDER BY gi.created_at DESC LIMIT 1) AS latest_image
       FROM chats c
       WHERE c.user_id = ?
       ORDER BY c.updated_at DESC, c.created_at DESC`
    )
    .all(req.user.id);

  res.json({
    chats: rows.map((r) => ({
      ...r,
      active_attributes: JSON.parse(r.active_attributes_json || '{}'),
      latest_image_url: r.latest_image ? `/api/images/file/${r.latest_image}` : null
    }))
  });
});

app.post('/api/chats', requireAuth, (req, res) => {
  const id = crypto.randomUUID();
  const caseCode = generateCaseCode();
  const title = (req.body?.title || '').trim() || `Forensic Case ${caseCode}`;

  db.prepare(
    `INSERT INTO chats (id, user_id, case_code, title, status, active_attributes_json)
     VALUES (?, ?, ?, ?, 'ACTIVE', '{}')`
  ).run(id, req.user.id, caseCode, title);

  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(id);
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

app.get('/api/chats/:id', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  const messages = db
    .prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(chat.id);
  const images = db
    .prepare('SELECT * FROM generated_images WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(chat.id);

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

app.patch('/api/chats/:id', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : chat.title;
  const status = req.body?.status !== undefined ? String(req.body.status).trim() : chat.status;

  db.prepare(`UPDATE chats SET title = ?, status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    title || chat.title,
    status || chat.status,
    chat.id
  );
  res.json({ ok: true, title, status });
});

app.delete('/api/chats/:id', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

  // Collect all stored PNGs to delete from disk cleanly
  const images = db.prepare('SELECT file_name FROM generated_images WHERE chat_id = ?').all(chat.id);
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

  db.prepare('DELETE FROM chats WHERE id = ?').run(chat.id);
  res.json({ ok: true, deletedImages: images.length });
});

// ---------- COMPOSITE GENERATION & RETRY ----------
app.post('/api/chats/:id/generate', requireAuth, async (req, res) => {
  try {
    const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!chat) return res.status(404).json({ error: 'Case dossier not found.' });

    const { prompt = '', structuredOverrides = {}, engineOverride, applyPencilFilter } = req.body || {};
    const trimmedPrompt = String(prompt).trim();
    const hasOverrides = structuredOverrides && Object.values(structuredOverrides).some((v) => String(v || '').trim() !== '');
    if (!trimmedPrompt && !hasOverrides) {
      return res.status(400).json({ error: 'Provide a witness description or select suspect facial attributes.' });
    }

    const settings = getUserSettings(req.user.id);
    const previousAttributes = JSON.parse(chat.active_attributes_json || '{}');

    // 1. Persist user message
    const userMsgId = crypto.randomUUID();
    const displayUserText =
      trimmedPrompt ||
      `Structured Forensic Profile: ${Object.entries(structuredOverrides)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ')}`;

    db.prepare(
      `INSERT INTO messages (id, chat_id, role, content, attributes_json)
       VALUES (?, ?, 'user', ?, ?)`
    ).run(userMsgId, chat.id, displayUserText, JSON.stringify(structuredOverrides || {}));

    // 2. Run Agentic NLP + Prompt Condenser
    const { attributes, condensedPrompt, trace } = await runForensicPromptAgents({
      text: trimmedPrompt,
      structuredOverrides,
      previousAttributes,
      settings
    });

    // 3. Synthesize Image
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

    // 4. Persist generated image file and database records
    const imageId = crypto.randomUUID();
    const fileName = `${imageId}.png`;
    fs.writeFileSync(path.join(STORAGE_DIR, fileName), synth.buffer);

    const assistantMsgId = crypto.randomUUID();
    const assistantSummary = `Forensic composite generated for ${attributes.gender !== 'unspecified' ? attributes.gender : 'subject'} (${attributes.ageGroup}). Condensed descriptor: "${condensedPrompt}"`;

    db.prepare(
      `INSERT INTO messages (id, chat_id, role, content, attributes_json, condensed_prompt, agent_trace_json)
       VALUES (?, ?, 'assistant', ?, ?, ?, ?)`
    ).run(
      assistantMsgId,
      chat.id,
      assistantSummary,
      JSON.stringify(attributes),
      condensedPrompt,
      JSON.stringify(trace)
    );

    db.prepare(
      `INSERT INTO generated_images (id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      imageId,
      assistantMsgId,
      chat.id,
      fileName,
      synth.engine,
      synth.modelLabel,
      synth.seed,
      condensedPrompt,
      synth.sketchMode,
      synth.latencyMs
    );

    // Update chat active attributes & auto-title if still default
    let nextTitle = chat.title;
    if (chat.title.startsWith('Forensic Case ') && trimmedPrompt) {
      nextTitle = trimmedPrompt.length > 48 ? `${trimmedPrompt.slice(0, 48)}...` : trimmedPrompt;
    }
    db.prepare(
      `UPDATE chats SET active_attributes_json = ?, title = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(JSON.stringify(attributes), nextTitle, chat.id);

    const userMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(userMsgId);
    const assistantMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(assistantMsgId);
    const imageRow = db.prepare('SELECT * FROM generated_images WHERE id = ?').get(imageId);

    res.json({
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
    res.status(500).json({ error: 'Composite generation failed. Please retry.' });
  }
});

/**
 * Retry / Find Another Image:
 * Generates a brand-new candidate composite for the same message/attributes with a fresh seed
 * (or alternate model engine) and stores it alongside existing candidates in SQLite.
 */
app.post('/api/images/:imageId/retry', requireAuth, async (req, res) => {
  try {
    const orig = db
      .prepare(
        `SELECT gi.*, m.attributes_json, m.condensed_prompt, c.user_id
         FROM generated_images gi
         JOIN messages m ON m.id = gi.message_id
         JOIN chats c ON c.id = gi.chat_id
         WHERE gi.id = ? AND c.user_id = ?`
      )
      .get(req.params.imageId, req.user.id);

    if (!orig) return res.status(404).json({ error: 'Source composite not found.' });

    const settings = getUserSettings(req.user.id);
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

    db.prepare(
      `INSERT INTO generated_images (id, message_id, chat_id, file_name, engine, model_label, seed, prompt_used, sketch_mode, latency_ms, is_retry_of)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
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
      orig.id
    );

    db.prepare(`UPDATE chats SET updated_at = datetime('now') WHERE id = ?`).run(orig.chat_id);
    const created = db.prepare('SELECT * FROM generated_images WHERE id = ?').get(newImageId);

    res.json({
      image: {
        ...created,
        url: `/api/images/file/${created.file_name}`
      }
    });
  } catch (err) {
    console.error('Retry error:', err);
    res.status(500).json({ error: 'Retry synthesis failed.' });
  }
});

// ---------- IMAGE SERVING & DOWNLOADS ----------
app.get('/api/images/file/:fileName', requireAuth, (req, res) => {
  const safeName = path.basename(req.params.fileName);
  const owned = db
    .prepare(
      `SELECT gi.file_name FROM generated_images gi
       JOIN chats c ON c.id = gi.chat_id
       WHERE gi.file_name = ? AND c.user_id = ?`
    )
    .get(safeName, req.user.id);

  if (!owned) return res.status(404).end();
  const fullPath = path.join(STORAGE_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

app.get('/api/images/:imageId/download', requireAuth, async (req, res) => {
  const row = db
    .prepare(
      `SELECT gi.*, c.case_code
       FROM generated_images gi
       JOIN chats c ON c.id = gi.chat_id
       WHERE gi.id = ? AND c.user_id = ?`
    )
    .get(req.params.imageId, req.user.id);

  if (!row) return res.status(404).json({ error: 'Composite image not found.' });
  const fullPath = path.join(STORAGE_DIR, path.basename(row.file_name));
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Image file missing on disk.' });

  const format = req.query.format === 'evidence' ? 'evidence' : 'raw';
  const rawBuffer = fs.readFileSync(fullPath);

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
app.get('/api/registry', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM suspect_registry ORDER BY created_at DESC, record_code ASC').all();
  res.json({
    suspects: rows.map((r) => ({
      ...r,
      attributes: JSON.parse(r.attributes_json || '{}'),
      sketch_url: `/api/registry/image/${r.sketch_file}`
    }))
  });
});

app.post('/api/registry', requireAuth, (req, res) => {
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

  const imgRow = db
    .prepare(
      `SELECT gi.*, m.attributes_json
       FROM generated_images gi
       JOIN messages m ON m.id = gi.message_id
       JOIN chats c ON c.id = gi.chat_id
       WHERE gi.id = ? AND c.user_id = ?`
    )
    .get(imageId, req.user.id);

  if (!imgRow) {
    return res.status(404).json({ error: 'Generated composite image not found.' });
  }

  const srcPath = path.join(STORAGE_DIR, path.basename(imgRow.file_name));
  if (!fs.existsSync(srcPath)) {
    return res.status(404).json({ error: 'Source composite file missing on disk.' });
  }

  const id = `sus-${crypto.randomUUID().slice(0, 8)}`;
  const recordCode = `NCB-IND-${Math.floor(1000 + Math.random() * 9000)}`;
  const sketchFile = `${id}.png`;
  fs.copyFileSync(srcPath, path.join(REGISTRY_DIR, sketchFile));

  const mergedAttrs = {
    ...JSON.parse(imgRow.attributes_json || '{}'),
    ...(attributes || {})
  };
  const resolvedGender = gender && gender !== 'unspecified' ? gender : mergedAttrs.gender || 'unspecified';

  db.prepare(
    `INSERT INTO suspect_registry
     (id, record_code, full_name, alias, age, gender, status, charges, attributes_json, sketch_file, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
    String(notes || '').trim()
  );

  const created = db.prepare('SELECT * FROM suspect_registry WHERE id = ?').get(id);
  res.status(201).json({
    suspect: {
      ...created,
      attributes: mergedAttrs,
      sketch_url: `/api/registry/image/${created.sketch_file}`
    }
  });
});

app.delete('/api/registry/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM suspect_registry WHERE id = ?').get(req.params.id);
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
  db.prepare('DELETE FROM suspect_registry WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

app.get('/api/registry/image/:fileName', requireAuth, (req, res) => {
  const safeName = path.basename(req.params.fileName);
  const fullPath = path.join(REGISTRY_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  res.sendFile(fullPath);
});

app.post('/api/registry/match', requireAuth, (req, res) => {
  const { attributes } = req.body || {};
  const rows = db.prepare('SELECT * FROM suspect_registry').all();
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
      console.log(`CRISYS Forensic Workstation running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize CRISYS server:', err);
    process.exit(1);
  });
