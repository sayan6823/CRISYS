import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const STORAGE_DIR = path.join(ROOT_DIR, 'storage', 'generated');
export const REGISTRY_DIR = path.join(ROOT_DIR, 'storage', 'registry');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(STORAGE_DIR, { recursive: true });
fs.mkdirSync(REGISTRY_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'crisys.db');
export const db = new DatabaseSync(DB_PATH);

// Enable WAL and foreign keys for reliable persistence
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    full_name TEXT NOT NULL,
    rank TEXT NOT NULL DEFAULT 'Senior Forensic Analyst',
    badge_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'analyst',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    case_code TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    active_attributes_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    attributes_json TEXT NOT NULL DEFAULT '{}',
    condensed_prompt TEXT DEFAULT '',
    agent_trace_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS generated_images (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    engine TEXT NOT NULL,
    model_label TEXT NOT NULL,
    seed INTEGER NOT NULL,
    prompt_used TEXT NOT NULL,
    sketch_mode TEXT NOT NULL DEFAULT 'graphite_pencil',
    latency_ms INTEGER NOT NULL DEFAULT 0,
    is_retry_of TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS suspect_registry (
    id TEXT PRIMARY KEY,
    record_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    alias TEXT NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    status TEXT NOT NULL,
    charges TEXT NOT NULL,
    attributes_json TEXT NOT NULL,
    sketch_file TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    user_id INTEGER PRIMARY KEY,
    preferred_engine TEXT NOT NULL DEFAULT 'auto',
    apply_pencil_filter INTEGER NOT NULL DEFAULT 1,
    hf_token TEXT NOT NULL DEFAULT '',
    openai_key TEXT NOT NULL DEFAULT '',
    gemini_key TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Seed default admin user (admin / password) if missing
const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!existingAdmin) {
  const { hash, salt } = hashPassword('password');
  const info = db
    .prepare(
      `INSERT INTO users (username, password_hash, salt, full_name, rank, badge_id, role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run('admin', hash, salt, 'Test Admin', 'Chief Forensic Composite Officer', 'CB-FOR-0101', 'administrator');

  db.prepare(
    `INSERT OR IGNORE INTO app_settings (user_id, preferred_engine, apply_pencil_filter)
     VALUES (?, 'auto', 1)`
  ).run(info.lastInsertRowid);
}

export const SYNTHETIC_SUSPECTS = [
  {
    id: 'sus-001',
    record_code: 'NCB-IND-4419',
    full_name: 'Vikramaditya Sen (Synthetic)',
    alias: 'V.S. / "Fade"',
    age: 32,
    gender: 'male',
    status: 'PERSON OF INTEREST',
    charges: 'Wire Fraud & Identity Falsification',
    notes: 'Observed near transit terminal; warm tan complexion, neatly trimmed fade beard.',
    sketch_file: 'sus-001.png',
    attributes: {
      gender: 'male',
      ageGroup: 'early 30s',
      faceType: 'oval',
      eyeType: 'almond-shaped',
      eyebrows: 'thick straight',
      noseShape: 'straight medium',
      mouthType: 'neutral',
      skinTone: 'warm tan',
      ethnicity: 'South Asian',
      hairStyle: 'wavy fade flowing right',
      hairColor: 'dark brown',
      facialHair: 'neatly trimmed beard',
      glasses: 'none',
      expression: 'confident thoughtful',
      misc: 'clean jawline'
    }
  },
  {
    id: 'sus-002',
    record_code: 'NCB-IND-5082',
    full_name: 'Elena Rostova (Synthetic)',
    alias: 'M. K.',
    age: 29,
    gender: 'female',
    status: 'WITNESS COMPOSITE MATCH',
    charges: 'Corporate Espionage Investigation',
    notes: 'Round wire glasses, side-parted wavy hair, calm demeanor.',
    sketch_file: 'sus-002.png',
    attributes: {
      gender: 'female',
      ageGroup: 'late 20s',
      faceType: 'oval',
      eyeType: 'almond-shaped',
      eyebrows: 'thin arched',
      noseShape: 'small button',
      mouthType: 'slight smile',
      skinTone: 'fair',
      ethnicity: 'European',
      hairStyle: 'medium wavy side-parted',
      hairColor: 'dark brown',
      facialHair: 'none',
      glasses: 'round glasses',
      expression: 'calm serene',
      misc: 'long eyelashes'
    }
  },
  {
    id: 'sus-003',
    record_code: 'NCB-IND-6120',
    full_name: 'Marcus Vance (Synthetic)',
    alias: 'Redline',
    age: 19,
    gender: 'male',
    status: 'ACTIVE ALERT',
    charges: 'Unauthorized Facility Intrusion',
    notes: 'Thick black-rimmed glasses, tightly curled short hair, broad nose.',
    sketch_file: 'sus-003.png',
    attributes: {
      gender: 'male',
      ageGroup: 'late teens',
      faceType: 'round',
      eyeType: 'large almond-shaped',
      eyebrows: 'raised arched',
      noseShape: 'broad flat',
      mouthType: 'slightly open',
      skinTone: 'deep ebony',
      ethnicity: 'African',
      hairStyle: 'short tightly curled afro',
      hairColor: 'black',
      facialHair: 'none',
      glasses: 'thick black-rimmed glasses',
      expression: 'surprised startled',
      misc: 'youthful features'
    }
  },
  {
    id: 'sus-004',
    record_code: 'NCB-IND-7304',
    full_name: 'Harish Kulkarni (Synthetic)',
    alias: 'H. K.',
    age: 46,
    gender: 'male',
    status: 'ARCHIVED CASE',
    charges: 'Customs Manifest Tampering',
    notes: 'Square jaw, rectangular glasses, salt-and-pepper mustache.',
    sketch_file: 'sus-004.png',
    attributes: {
      gender: 'male',
      ageGroup: 'middle-aged 40s',
      faceType: 'square',
      eyeType: 'deep-set',
      eyebrows: 'bushy',
      noseShape: 'aquiline',
      mouthType: 'stern',
      skinTone: 'medium',
      ethnicity: 'South Asian',
      hairStyle: 'short receding',
      hairColor: 'salt and pepper',
      facialHair: 'mustache',
      glasses: 'rectangular glasses',
      expression: 'serious stern',
      misc: 'faint cheek scar'
    }
  },
  {
    id: 'sus-005',
    record_code: 'NCB-IND-8891',
    full_name: 'Clara Chen (Synthetic)',
    alias: 'C. C.',
    age: 34,
    gender: 'female',
    status: 'PERSON OF INTEREST',
    charges: 'Financial Ledger Forgery',
    notes: 'Monolid eyes, heart-shaped face, long straight dark hair.',
    sketch_file: 'sus-005.png',
    attributes: {
      gender: 'female',
      ageGroup: 'early 30s',
      faceType: 'heart',
      eyeType: 'monolid',
      eyebrows: 'straight',
      noseShape: 'small straight',
      mouthType: 'thin neutral',
      skinTone: 'light olive',
      ethnicity: 'East Asian',
      hairStyle: 'long straight',
      hairColor: 'black',
      facialHair: 'none',
      glasses: 'none',
      expression: 'calm neutral',
      misc: 'subtle mole near cheek'
    }
  }
];
