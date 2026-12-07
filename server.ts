import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STAFF_STORE_PATH = path.resolve(DATA_DIR, 'staff-auth.json');
const WRAP_KEY_PATH = path.resolve(DATA_DIR, '.wrap.key');

if (!STAFF_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid staff store path');
}
if (!WRAP_KEY_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid wrap key path');
}

const PORT = Number(process.env.PORT || 3000);
const BOOTSTRAP_OWNER_EMAIL = 'busbank0lemichae1@gmail.com';
const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseConfigFile;
  if (!parsed.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return {
    projectId: parsed.projectId,
    databaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

const FIREBASE_CFG = loadFirebaseConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CFG.projectId;
const FIREBASE_DATABASE_ID = FIREBASE_CFG.databaseId;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function getSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  return cryptoRandomWrapKey();
}

let inMemoryFallbackKey: string | null = null;
function cryptoRandomWrapKey(): string {
  if (inMemoryFallbackKey) return inMemoryFallbackKey;
  ensureDataDir();
  if (fs.existsSync(WRAP_KEY_PATH)) {
    const existing = fs.readFileSync(WRAP_KEY_PATH, 'utf8').trim();
    if (existing.length >= 32) {
      inMemoryFallbackKey = existing;
      return existing;
    }
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(WRAP_KEY_PATH, generated, { mode: 0o600 });
  inMemoryFallbackKey = generated;
  return generated;
}

const SIGNING_SECRET = getSigningSecret();

interface StoredTotpRecord {
  iv: string;
  tag: string;
  ciphertext: string;
  lastStep: number;
}

interface StaffAuthStore {
  passwordHash?: string;
  totpByUid: Record<string, StoredTotpRecord>;
}

function loadStaffStore(): StaffAuthStore {
  ensureDataDir();
  if (!fs.existsSync(STAFF_STORE_PATH)) {
    return { totpByUid: {} };
  }
  try {
    const raw = fs.readFileSync(STAFF_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StaffAuthStore;
    return {
      passwordHash: parsed.passwordHash,
      totpByUid: parsed.totpByUid || {},
    };
  } catch {
    return { totpByUid: {} };
  }
}

function saveStaffStore(store: StaffAuthStore): void {
  ensureDataDir();
  fs.writeFileSync(STAFF_STORE_PATH, JSON.stringify(store, null, 2), {
    mode: 0o600,
  });
}

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(SIGNING_SECRET).digest();
}

function encryptText(plain: string): { iv: string; tag: string; ciphertext: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptText(payload: { iv: string; tag: string; ciphertext: string }): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveAesKey(),
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// Base32 RFC 4648 helpers for TOTP Authenticator Apps
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpCode(secretBase32: string, step: number): string {
  const key = decodeBase32(secretBase32);
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(step / 0x100000000), 0);
  counter.writeUInt32BE(step >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % 1000000;
  return String(otp).padStart(6, '0');
}

function verifyTotpCode(
  secretBase32: string,
  codeRaw: string,
  lastStep: number
): { valid: boolean; matchedStep: number } {
  const code = codeRaw.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) {
    return { valid: false, matchedStep: -1 };
  }
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -1; delta <= 1; delta++) {
    const step = currentStep + delta;
    if (step <= lastStep) continue; // Replay protection
    const candidate = generateTotpCode(secretBase32, step);
    const a = Buffer.from(candidate, 'utf8');
    const b = Buffer.from(code, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false, matchedStep: -1 };
}

// Signed short-lived internal tokens for Factor 1 (password) and Factor 2 (MFA)
interface SignedTokenPayload {
  uid: string;
  email: string;
  stage: 'password_verified' | 'mfa_verified';
  exp: number;
}

function signStaffToken(payload: SignedTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyStaffToken(
  token: string | undefined,
  expectedUid: string,
  expectedStage: 'password_verified' | 'mfa_verified'
): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as SignedTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    return (
      decoded.uid === expectedUid &&
      decoded.stage === expectedStage &&
      decoded.exp > nowSec
    );
  } catch {
    return false;
  }
}

// Pending TOTP enrollment secrets held temporarily until user confirms first 6-digit code
const pendingTotpEnrollments = new Map<
  string,
  { secret: string; expiresAt: number }
>();

// Rate limiter for auth endpoints (per IP + uid)
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxAttempts = 10, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function resetRateLimit(key: string): void {
  authAttempts.delete(key);
}

// Firebase ID token verification using Google's public x509 certificates (RS256)
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(FIREBASE_CERT_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  certCache = { certs, expiresAt: now + Math.min(ttlMs, 6 * 3600 * 1000) };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase token');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(
    Buffer.from(headerB64, 'base64url').toString('utf8')
  ) as { alg?: string; kid?: string };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key ID');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown Firebase token signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const validSig = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
  if (!validSig) {
    throw new Error('Invalid Firebase token signature');
  }

  const payload = JSON.parse(
    Buffer.from(payloadB64, 'base64url').toString('utf8')
  ) as {
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    exp?: number;
    iat?: number;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at timestamp');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified email required');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
  };
}

type StaffRole = 'owner' | 'staff';

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
  staffRole?: StaffRole;
}

async function resolveCallerStaffRole(
  user: VerifiedFirebaseUser,
  idToken: string
): Promise<StaffRole | null> {
  if (user.email === BOOTSTRAP_OWNER_EMAIL.toLowerCase()) {
    return 'owner';
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(
    FIREBASE_DATABASE_ID
  )}/documents/admins/${encodeURIComponent(user.uid)}`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (resp.status === 404 || resp.status === 403) {
    return null;
  }
  if (!resp.ok) {
    throw new Error('Unable to verify staff role');
  }
  const docData = (await resp.json()) as {
    fields?: { role?: { stringValue?: string } };
  };
  const roleVal = docData.fields?.role?.stringValue;
  if (roleVal === 'owner' || roleVal === 'staff') {
    return roleVal;
  }
  return null;
}

async function requireStaffAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const firebaseUser = await verifyFirebaseIdToken(token);
    const staffRole = await resolveCallerStaffRole(firebaseUser, token);
    if (!staffRole) {
      res.status(403).json({ error: 'Staff access is restricted to authorized accounts.' });
      return;
    }
    req.firebaseUser = firebaseUser;
    req.staffRole = staffRole;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

function csvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Enforce SSL/HTTPS & security headers site-wide
  app.use((req, res, next) => {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', 'upgrade-insecure-requests');

    const forwardedProto = req.headers['x-forwarded-proto'];
    const host = (req.get('host') || '').split(':')[0];
    const isLocalHost =
      host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';

    if (forwardedProto === 'http' && !isLocalHost) {
      res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
      return;
    }

    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // ── Staff Auth + 2FA Endpoints ─────────────────────────────────────────────

  app.get('/api/staff/status', requireStaffAuth, (req: AuthedRequest, res) => {
    const user = req.firebaseUser!;
    const envPasscode = process.env.STAFF_ADMIN_PASSCODE?.trim() || '';
    const store = loadStaffStore();
    const hasPasswordConfigured = Boolean(envPasscode || store.passwordHash);
    const hasTotpEnrolled = Boolean(store.totpByUid[user.uid]);

    const passwordHeader = req.headers['x-staff-password-token'];
    const mfaHeader = req.headers['x-staff-mfa-token'];
    const passwordVerified = verifyStaffToken(
      typeof passwordHeader === 'string' ? passwordHeader : undefined,
      user.uid,
      'password_verified'
    );
    const mfaVerified = verifyStaffToken(
      typeof mfaHeader === 'string' ? mfaHeader : undefined,
      user.uid,
      'mfa_verified'
    );

    res.json({
      hasPasswordConfigured,
      hasTotpEnrolled,
      passwordVerified,
      mfaVerified,
      isHttps:
        req.secure ||
        req.headers['x-forwarded-proto'] === 'https' ||
        req.hostname === 'localhost',
    });
  });

  app.post(
    '/api/staff/setup-password',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      if (req.staffRole !== 'owner') {
        res.status(403).json({
          error: 'Only the firm Owner may set the initial staff password.',
        });
        return;
      }

      const envPasscode = process.env.STAFF_ADMIN_PASSCODE?.trim() || '';
      const store = loadStaffStore();

      if (envPasscode || store.passwordHash) {
        res.status(409).json({
          error: 'Staff password is already configured.',
        });
        return;
      }

      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 10 || password.length > 128) {
        res.status(400).json({
          error: 'Password must be between 10 and 128 characters.',
        });
        return;
      }

      store.passwordHash = hashPassword(password);
      saveStaffStore(store);

      const passwordToken = signStaffToken({
        uid: user.uid,
        email: user.email,
        stage: 'password_verified',
        exp: Math.floor(Date.now() / 1000) + 10 * 60,
      });

      res.json({ passwordToken });
    }
  );

  app.post(
    '/api/staff/verify-password',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      const rateKey = `pwd:${req.ip}:${user.uid}`;
      if (!checkRateLimit(rateKey, 8, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Too many failed password attempts. Please wait 15 minutes.',
        });
        return;
      }

      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';
      const envPasscode = process.env.STAFF_ADMIN_PASSCODE?.trim() || '';
      const store = loadStaffStore();

      let matched = false;
      if (envPasscode) {
        const a = Buffer.from(password, 'utf8');
        const b = Buffer.from(envPasscode, 'utf8');
        matched = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (store.passwordHash) {
        matched = verifyPasswordHash(password, store.passwordHash);
      } else {
        res.status(409).json({ error: 'Staff password setup required.' });
        return;
      }

      if (!matched) {
        res.status(401).json({ error: 'Incorrect staff password.' });
        return;
      }

      resetRateLimit(rateKey);
      const passwordToken = signStaffToken({
        uid: user.uid,
        email: user.email,
        stage: 'password_verified',
        exp: Math.floor(Date.now() / 1000) + 10 * 60,
      });

      res.json({
        passwordToken,
        hasTotpEnrolled: Boolean(store.totpByUid[user.uid]),
      });
    }
  );

  app.post(
    '/api/staff/totp/enroll',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      const passwordHeader = req.headers['x-staff-password-token'];
      if (
        !verifyStaffToken(
          typeof passwordHeader === 'string' ? passwordHeader : undefined,
          user.uid,
          'password_verified'
        )
      ) {
        res.status(401).json({ error: 'Password verification required first.' });
        return;
      }

      const store = loadStaffStore();
      if (store.totpByUid[user.uid]) {
        res.status(409).json({
          error: 'Authenticator app 2FA is already enrolled for this account.',
        });
        return;
      }

      const secret = encodeBase32(crypto.randomBytes(20));
      pendingTotpEnrollments.set(user.uid, {
        secret,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      const issuer = encodeURIComponent('Ledgerline Accounting');
      const account = encodeURIComponent(user.email);
      const otpauthUri = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

      res.json({
        otpauthUri,
        manualSecret: secret,
        accountName: user.email,
      });
    }
  );

  app.post(
    '/api/staff/totp/confirm',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      const passwordHeader = req.headers['x-staff-password-token'];
      if (
        !verifyStaffToken(
          typeof passwordHeader === 'string' ? passwordHeader : undefined,
          user.uid,
          'password_verified'
        )
      ) {
        res.status(401).json({ error: 'Password verification required first.' });
        return;
      }

      const rateKey = `totp-confirm:${req.ip}:${user.uid}`;
      if (!checkRateLimit(rateKey, 10, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Too many attempts. Please try again later.',
        });
        return;
      }

      const pending = pendingTotpEnrollments.get(user.uid);
      if (!pending || pending.expiresAt < Date.now()) {
        res.status(400).json({
          error: 'Authenticator setup expired. Generate a new QR code.',
        });
        return;
      }

      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const result = verifyTotpCode(pending.secret, code, -1);
      if (!result.valid) {
        res.status(401).json({
          error: 'Invalid 6-digit authenticator code. Check your device clock and try again.',
        });
        return;
      }

      resetRateLimit(rateKey);
      pendingTotpEnrollments.delete(user.uid);

      const store = loadStaffStore();
      const encrypted = encryptText(pending.secret);
      store.totpByUid[user.uid] = {
        ...encrypted,
        lastStep: result.matchedStep,
      };
      saveStaffStore(store);

      const mfaToken = signStaffToken({
        uid: user.uid,
        email: user.email,
        stage: 'mfa_verified',
        exp: Math.floor(Date.now() / 1000) + 30 * 60,
      });

      res.json({ mfaToken });
    }
  );

  app.post(
    '/api/staff/totp/verify',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      const passwordHeader = req.headers['x-staff-password-token'];
      if (
        !verifyStaffToken(
          typeof passwordHeader === 'string' ? passwordHeader : undefined,
          user.uid,
          'password_verified'
        )
      ) {
        res.status(401).json({ error: 'Password verification required first.' });
        return;
      }

      const rateKey = `totp:${req.ip}:${user.uid}`;
      if (!checkRateLimit(rateKey, 8, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Too many invalid authenticator codes. Please wait 15 minutes.',
        });
        return;
      }

      const store = loadStaffStore();
      const enrolled = store.totpByUid[user.uid];
      if (!enrolled) {
        res.status(409).json({ error: 'Authenticator app 2FA is not enrolled yet.' });
        return;
      }

      let secret = '';
      try {
        secret = decryptText(enrolled);
      } catch {
        res.status(500).json({ error: 'Unable to verify authenticator configuration.' });
        return;
      }

      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const result = verifyTotpCode(secret, code, enrolled.lastStep);
      if (!result.valid) {
        res.status(401).json({
          error: 'Invalid or already-used 6-digit authenticator code.',
        });
        return;
      }

      resetRateLimit(rateKey);
      enrolled.lastStep = result.matchedStep;
      saveStaffStore(store);

      const mfaToken = signStaffToken({
        uid: user.uid,
        email: user.email,
        stage: 'mfa_verified',
        exp: Math.floor(Date.now() / 1000) + 30 * 60,
      });

      res.json({ mfaToken });
    }
  );

  // Role-restricted server CSV export (requires verified MFA + server-verified Owner role)
  app.post(
    '/api/staff/export-csv',
    requireStaffAuth,
    (req: AuthedRequest, res) => {
      const user = req.firebaseUser!;
      const mfaHeader = req.headers['x-staff-mfa-token'];
      if (
        !verifyStaffToken(
          typeof mfaHeader === 'string' ? mfaHeader : undefined,
          user.uid,
          'mfa_verified'
        )
      ) {
        res.status(401).json({ error: 'Two-factor authentication required to export records.' });
        return;
      }

      if (req.staffRole !== 'owner') {
        res.status(403).json({
          error: 'Only accounts with the Owner role may export client records.',
        });
        return;
      }

      const rows = Array.isArray(req.body?.records) ? req.body.records : [];
      if (rows.length > 500) {
        res.status(400).json({ error: 'Export batch exceeds 500 records.' });
        return;
      }

      const headers = [
        'Name',
        'Email',
        'Phone',
        'Service Needed',
        'Client Type',
        'Preferred Day',
        'Preferred Time',
        'Source',
        'Status',
        'Submitted At',
      ];
      const lines = [headers.map(csvCell).join(',')];

      for (const r of rows) {
        lines.push(
          [
            r?.name,
            r?.email,
            r?.phone,
            r?.service,
            r?.businessType,
            r?.day,
            r?.time,
            r?.source,
            r?.status,
            r?.createdAtLabel,
          ]
            .map(csvCell)
            .join(',')
        );
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="ledgerline-consultations.csv"'
      );
      res.send('\uFEFF' + lines.join('\r\n'));
    }
  );

  // Mount Vite middleware in dev or serve production build in dist/
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
