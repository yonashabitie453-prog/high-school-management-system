import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { INITIAL_SCHOOL_DATA } from './src/data/seedData.ts';
import type { AuthUser, GradeLevel, SchoolData, Student, StudentStream, UserRole } from './src/types.ts';
import {
  constantTimeStringEqual,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isValidPassword,
  normalizeUsername,
  PASSWORD_RULE_MESSAGE,
  USERNAME_RULE_MESSAGE,
  verifyPassword,
} from './server/auth.ts';
import {
  appendAuditLog,
  countAdminUsers,
  createSession,
  createUser,
  deleteSession,
  deleteUser,
  findSessionUser,
  findUserByEmail,
  findUsersByEmailAndPhone,
  findUserByUsername,
  getPublicContactSettings,
  getSchoolData,
  listAuditLogs,
  listUsers,
  saveSchoolData,
  updateUserPassword,
} from './server/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const RESET_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const RESET_MAX_ATTEMPTS = 5;

const resetAttempts = new Map<string, { count: number; resetAt: number }>();

function getResetLimitKey(req: Request, email: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}:${email.trim().toLowerCase()}`;
}

function isResetRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = resetAttempts.get(key);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    resetAttempts.delete(key);
    return false;
  }
  return entry.count >= RESET_MAX_ATTEMPTS;
}

function recordResetFailure(key: string): void {
  const now = Date.now();
  const entry = resetAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    resetAttempts.set(key, { count: 1, resetAt: now + RESET_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function clearResetFailures(key: string): void {
  resetAttempts.delete(key);
}

function isValidEmail(email: string): boolean {
  return email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizePhotoDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 620_000) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function cleanText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function parseGradeLevel(raw: unknown): GradeLevel | undefined {
  const num = Number(raw);
  if (num === 9 || num === 10 || num === 11 || num === 12) return num;
  return undefined;
}

function parseStudentStream(raw: unknown): StudentStream | undefined {
  const str = String(raw ?? '').trim();
  if (str === 'General' || str === 'Natural Science' || str === 'Social Science') {
    return str;
  }
  return undefined;
}

function parseSectionFromClassLabel(classSection: string | undefined): string {
  if (!classSection) return 'A';
  const match = classSection.match(/([A-Za-z])$/);
  return match ? match[1].toUpperCase() : classSection.slice(0, 4).toUpperCase() || 'A';
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Student', lastName: 'Account' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '-' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function generateStudentCode(existingCodes: Set<string>): string {
  const year = new Date().getFullYear();
  let seq = existingCodes.size + 1;
  while (existingCodes.has(`STU-${year}-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `STU-${year}-${String(seq).padStart(3, '0')}`;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  tokenHash?: string;
}

const envSessions = new Map<string, { user: AuthUser; expiresAt: number }>();

function getEnvAdminConfig(): { username: string; password: string } | null {
  const u = (process.env.ADMIN_USERNAME ?? '').trim().toLowerCase();
  const p = process.env.ADMIN_PASSWORD ?? '';
  if (u && p) return { username: u, password: p };
  return null;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const tokenHash = hashSessionToken(token);

    const envSess = envSessions.get(tokenHash);
    if (envSess) {
      if (envSess.expiresAt > Date.now()) {
        req.user = envSess.user;
        req.tokenHash = tokenHash;
        next();
        return;
      }
      envSessions.delete(tokenHash);
    }

    const user = await findSessionUser(tokenHash);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }
    req.user = user;
    req.tokenHash = tokenHash;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(500).json({ error: 'Unable to verify session.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }
  next();
}

function requireAdminOrDirector(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'director')) {
    res.status(403).json({ error: 'Administrator or Director permission required.' });
    return;
  }
  next();
}

const ALLOWED_ROLES: UserRole[] = [
  'admin',
  'director',
  'registrar',
  'teacher',
  'accountant',
  'student',
  'parent',
  'staff',
];

function normalizeRole(value: unknown): UserRole {
  const str = String(value ?? '').toLowerCase() as UserRole;
  return ALLOWED_ROLES.includes(str) ? str : 'student';
}

function isStaffTabRole(role: UserRole): boolean {
  return (
    role === 'admin' ||
    role === 'director' ||
    role === 'registrar' ||
    role === 'accountant' ||
    role === 'staff'
  );
}

function filterDataForPortalUser(data: SchoolData, user: AuthUser): SchoolData {
  const targetStudentId = user.linkedEntityId;
  const studentList = targetStudentId
    ? data.students.filter((s) => s.id === targetStudentId)
    : [];
  const enrolledClasses = targetStudentId
    ? data.classes.filter((c) => c.studentIds.includes(targetStudentId))
    : [];
  const classIds = new Set(enrolledClasses.map((c) => c.id));
  const teacherIds = new Set(enrolledClasses.map((c) => c.teacherId).filter(Boolean));
  const audience = user.role === 'parent' ? 'Parents' : 'Students';

  return {
    settings: data.settings,
    students: studentList,
    classes: enrolledClasses.map((c) => ({
      ...c,
      studentIds: targetStudentId ? [targetStudentId] : [],
    })),
    teachers: data.teachers.filter((t) => teacherIds.has(t.id)),
    subjects: data.subjects ?? [],
    timetables: (data.timetables ?? []).filter((tt) => classIds.has(tt.classId)),
    attendance: targetStudentId
      ? data.attendance.filter((r) => r.studentId === targetStudentId)
      : [],
    assignments: data.assignments.filter((a) => classIds.has(a.classId)),
    grades: targetStudentId
      ? data.grades.filter((g) => g.studentId === targetStudentId)
      : [],
    reportCardRemarks: targetStudentId
      ? (data.reportCardRemarks ?? []).filter((rc) => rc.studentId === targetStudentId)
      : [],
    announcements: data.announcements.filter(
      (n) => n.audience === 'All' || n.audience === audience
    ),
    books: data.books ?? [],
    bookLoans: targetStudentId
      ? (data.bookLoans ?? []).filter((l) => l.borrowerId === targetStudentId)
      : [],
    fees: targetStudentId
      ? (data.fees ?? []).filter((f) => f.studentId === targetStudentId)
      : [],
  };
}

function isValidSchoolData(payload: unknown): payload is SchoolData {
  if (!payload || typeof payload !== 'object') return false;
  const d = payload as Partial<SchoolData>;
  return Boolean(
    d.settings &&
      typeof d.settings.schoolName === 'string' &&
      Array.isArray(d.students) &&
      Array.isArray(d.teachers) &&
      Array.isArray(d.classes) &&
      Array.isArray(d.attendance) &&
      Array.isArray(d.assignments) &&
      Array.isArray(d.grades) &&
      Array.isArray(d.announcements) &&
      Array.isArray(d.books) &&
      Array.isArray(d.bookLoans) &&
      Array.isArray(d.fees) &&
      Array.isArray(d.subjects) &&
      Array.isArray(d.timetables) &&
      Array.isArray(d.reportCardRemarks)
  );
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' }));

  // Public auth status & contact info for login screen
  app.get('/api/auth/status', async (_req, res) => {
    try {
      const adminCount = await countAdminUsers();
      const envAdmin = getEnvAdminConfig();
      const contact = await getPublicContactSettings();
      res.json({
        needsSetup: adminCount === 0 && !envAdmin,
        schoolName: contact.schoolName,
        officeEmail: contact.officeEmail,
        telegramHandle: contact.telegramHandle,
      });
    } catch (err) {
      console.error('Status check error:', err);
      res.status(500).json({ error: 'Unable to load school portal status.' });
    }
  });

  // First-run admin account setup (available whenever no admin account exists yet)
  app.post('/api/auth/setup', async (req, res) => {
    try {
      const adminCount = await countAdminUsers();
      if (adminCount > 0 || getEnvAdminConfig()) {
        res.status(403).json({ error: 'Admin account has already been configured.' });
        return;
      }

      const email = normalizeUsername(String(req.body?.email ?? req.body?.username ?? ''));
      const displayName = String(req.body?.displayName ?? '').trim();
      const phone = String(req.body?.phone ?? '').trim().slice(0, 64);
      const phoneDigits = phone.replace(/\D/g, '');
      const password = String(req.body?.password ?? '');

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phoneDigits.length > 0 && (phoneDigits.length < 7 || phoneDigits.length > 18)) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (!isValidPassword(password)) {
        res.status(400).json({ error: PASSWORD_RULE_MESSAGE });
        return;
      }

      const existing = (await findUserByUsername(email)) ?? (await findUserByEmail(email));
      if (existing) {
        res.status(409).json({
          error: 'An account with that email address already exists. Please use a different admin email.',
        });
        return;
      }

      const userId = `usr-${Date.now().toString(36)}`;
      const createdAt = new Date().toISOString();
      const passwordHash = hashPassword(password);
      const user = await createUser({
        id: userId,
        username: email,
        email,
        phone: phone || undefined,
        displayName: displayName || 'School Administrator',
        role: 'admin',
        passwordHash,
        createdAt,
      });

      const { token, tokenHash } = generateSessionToken();
      await createSession(tokenHash, user.id, new Date(Date.now() + SESSION_TTL_MS).toISOString());
      await appendAuditLog({
        userId: user.id,
        username: user.username,
        role: user.role,
        action: 'SYSTEM_SETUP',
        detail: 'Created initial Super Administrator account.',
      });

      res.status(201).json({ token, user });
    } catch (err) {
      console.error('Setup error:', err);
      res.status(500).json({ error: 'Unable to create admin account.' });
    }
  });

  // Self-registration strictly restricted to non-privileged roles (student, parent, teacher)
  app.post('/api/auth/register', async (req, res) => {
    try {
      const email = normalizeUsername(String(req.body?.email ?? req.body?.username ?? ''));
      const username = email;
      const displayName = String(req.body?.displayName ?? '').trim().slice(0, 120);
      const phone = String(req.body?.phone ?? '').trim().slice(0, 64);
      const phoneDigits = phone.replace(/\D/g, '');
      const password = String(req.body?.password ?? '');
      const rawRole = String(req.body?.role ?? 'student').toLowerCase();
      const role: UserRole =
        rawRole === 'teacher' || rawRole === 'parent' ? rawRole : 'student';

      const gradeLevel = role === 'student' ? parseGradeLevel(req.body?.gradeLevel) : undefined;
      const stream = role === 'student' ? parseStudentStream(req.body?.stream) : undefined;
      const classSection = role === 'student' ? cleanText(req.body?.classSection, 32) : undefined;
      const country = cleanText(req.body?.country, 80) ?? 'Ethiopia';
      const region = cleanText(req.body?.region, 80);
      const zone = cleanText(req.body?.zone, 80);
      const woreda = cleanText(req.body?.woreda, 80);
      const kebele = cleanText(req.body?.kebele, 80);
      const rawPhoto = req.body?.photoUrl;
      const photoUrl = sanitizePhotoDataUrl(rawPhoto);

      if (rawPhoto && typeof rawPhoto === 'string' && rawPhoto.trim() && !photoUrl) {
        res.status(400).json({ error: 'Profile photo must be a PNG, JPEG, or WebP image under 400KB.' });
        return;
      }
      if (!displayName) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phoneDigits.length < 7 || phoneDigits.length > 18) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (role === 'student' && !gradeLevel) {
        res.status(400).json({ error: 'Please select a grade level (Grade 9–12).' });
        return;
      }
      if (role === 'student' && !stream) {
        res.status(400).json({ error: 'Please select a student stream.' });
        return;
      }
      if (!isValidPassword(password)) {
        res.status(400).json({ error: PASSWORD_RULE_MESSAGE });
        return;
      }

      const existing = await findUserByUsername(username);
      if (existing) {
        res.status(409).json({ error: 'That username is already registered.' });
        return;
      }
      const existingEmail = await findUserByEmail(email);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with that email address already exists.' });
        return;
      }

      const createdAt = new Date().toISOString();
      const todayIso = createdAt.slice(0, 10);
      let linkedEntityId: string | undefined;

      // Auto-create a linked student record so the student sees their own profile in the portal immediately
      if (role === 'student' && gradeLevel) {
        const schoolData = await getSchoolData();
        const existingCodes = new Set(schoolData.students.map((s) => s.studentCode));
        const studentId = `stu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        const { firstName, lastName } = splitFullName(displayName);
        const section = parseSectionFromClassLabel(classSection);
        const addressParts = [
          kebele ? `Kebele ${kebele}` : '',
          woreda ? `Woreda ${woreda}` : '',
          zone ?? '',
          region ?? '',
          country,
        ].filter(Boolean);

        const newStudent: Student = {
          id: studentId,
          studentCode: generateStudentCode(existingCodes),
          firstName,
          lastName,
          email,
          phone,
          grade: gradeLevel,
          stream,
          section,
          status: 'Active',
          photoUrl,
          enrolledDate: todayIso,
          guardianName: displayName,
          guardianPhone: phone,
          guardianEmail: email,
          country,
          region,
          zone,
          woreda,
          kebele,
          address: addressParts.join(', ') || country,
          notes: stream ? `Stream: ${stream}` : undefined,
        };

        schoolData.students.push(newStudent);
        await saveSchoolData(schoolData);
        linkedEntityId = studentId;
      }

      const userId = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const user = await createUser({
        id: userId,
        username,
        displayName,
        role,
        email,
        phone,
        gradeLevel,
        stream,
        classSection,
        country,
        region,
        zone,
        woreda,
        kebele,
        photoUrl,
        linkedEntityId,
        passwordHash: hashPassword(password),
        createdAt,
      });

      const { token, tokenHash } = generateSessionToken();
      await createSession(tokenHash, user.id, new Date(Date.now() + SESSION_TTL_MS).toISOString());
      await appendAuditLog({
        userId: user.id,
        username: user.username,
        role: user.role,
        action: 'USER_REGISTER',
        detail: `New ${user.role} account registered${gradeLevel ? ` (Grade ${gradeLevel})` : ''}.`,
      });

      res.status(201).json({ token, user });
    } catch (err) {
      console.error('Registration error:', err);
      res.status(500).json({ error: 'Unable to register account.' });
    }
  });

  // Reset forgotten password by verifying matching email and phone number
  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const phone = String(req.body?.phone ?? '').trim();
      const username = String(req.body?.username ?? '').trim().toLowerCase();
      const newPassword = String(req.body?.newPassword ?? '');

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const phoneDigits = phone.replace(/\D/g, '');
      if (phoneDigits.length < 7 || phoneDigits.length > 18) {
        res.status(400).json({ error: 'Please enter a valid phone number.' });
        return;
      }
      if (!isValidPassword(newPassword)) {
        res.status(400).json({ error: PASSWORD_RULE_MESSAGE });
        return;
      }

      const limitKey = getResetLimitKey(req, email);
      if (isResetRateLimited(limitKey)) {
        res.status(429).json({
          error: 'Too many failed reset attempts. Please wait 15 minutes and try again.',
        });
        return;
      }

      const matches = await findUsersByEmailAndPhone(email, phone, username || undefined);
      if (matches.length === 0) {
        recordResetFailure(limitKey);
        res.status(400).json({
          error: 'No matching account found for that email and phone number.',
        });
        return;
      }
      if (matches.length > 1) {
        res.status(409).json({
          error: 'Multiple accounts match that email and phone number. Please enter your username as well.',
        });
        return;
      }

      const target = matches[0];
      await updateUserPassword(target.id, hashPassword(newPassword));
      for (const [key, sess] of envSessions.entries()) {
        if (sess.user.id === target.id) envSessions.delete(key);
      }
      clearResetFailures(limitKey);

      await appendAuditLog({
        userId: target.id,
        username: target.username,
        role: target.role,
        action: 'PASSWORD_RESET',
        detail: 'Password reset after email and phone verification.',
      });

      res.json({ ok: true, username: target.username });
    } catch (err) {
      console.error('Forgot password error:', err);
      res.status(500).json({ error: 'Unable to reset password right now.' });
    }
  });

  // Sign in with email (or legacy username) & password
  app.post('/api/auth/login', async (req, res) => {
    try {
      const identifier = normalizeUsername(String(req.body?.email ?? req.body?.username ?? ''));
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Enter both email address and password.' });
        return;
      }

      const envAdmin = getEnvAdminConfig();
      if (
        envAdmin &&
        constantTimeStringEqual(identifier, envAdmin.username) &&
        constantTimeStringEqual(password, envAdmin.password)
      ) {
        const adminUser: AuthUser = {
          id: 'env-admin',
          username: envAdmin.username,
          email: envAdmin.username.includes('@') ? envAdmin.username : undefined,
          displayName: 'Administrator',
          role: 'admin',
          createdAt: new Date().toISOString(),
        };
        const { token, tokenHash } = generateSessionToken();
        envSessions.set(tokenHash, {
          user: adminUser,
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        await appendAuditLog({
          userId: adminUser.id,
          username: adminUser.username,
          role: adminUser.role,
          action: 'LOGIN',
          detail: 'Signed in via environment admin credentials.',
        });
        res.json({ token, user: adminUser });
        return;
      }

      const stored =
        (await findUserByUsername(identifier)) ?? (await findUserByEmail(identifier));
      if (!stored || !verifyPassword(password, stored.passwordHash)) {
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }

      const expectedRoleRaw = req.body?.expectedRole
        ? String(req.body.expectedRole).toLowerCase()
        : '';
      if (
        expectedRoleRaw &&
        ALLOWED_ROLES.includes(expectedRoleRaw as UserRole) &&
        expectedRoleRaw !== stored.role &&
        !(expectedRoleRaw === 'admin' && isStaffTabRole(stored.role)) &&
        !(expectedRoleRaw === 'teacher' && stored.role === 'staff')
      ) {
        const label = stored.role.charAt(0).toUpperCase() + stored.role.slice(1);
        res.status(403).json({
          error: `This account is a ${label} account. Please choose the matching tab to sign in.`,
        });
        return;
      }

      const { token, tokenHash } = generateSessionToken();
      await createSession(
        tokenHash,
        stored.id,
        new Date(Date.now() + SESSION_TTL_MS).toISOString()
      );
      await appendAuditLog({
        userId: stored.id,
        username: stored.username,
        role: stored.role,
        action: 'LOGIN',
        detail: `Signed in (${stored.role}).`,
      });

      res.json({
        token,
        user: {
          id: stored.id,
          username: stored.username,
          displayName: stored.displayName,
          role: stored.role,
          email: stored.email,
          phone: stored.phone,
          gradeLevel: stored.gradeLevel,
          stream: stored.stream,
          classSection: stored.classSection,
          country: stored.country,
          region: stored.region,
          zone: stored.zone,
          woreda: stored.woreda,
          kebele: stored.kebele,
          photoUrl: stored.photoUrl,
          linkedEntityId: stored.linkedEntityId,
          createdAt: stored.createdAt,
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Sign out
  app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (req.tokenHash) {
        envSessions.delete(req.tokenHash);
        await deleteSession(req.tokenHash);
      }
      if (req.user) {
        await appendAuditLog({
          userId: req.user.id,
          username: req.user.username,
          role: req.user.role,
          action: 'LOGOUT',
          detail: 'Signed out.',
        });
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Logout error:', err);
      res.status(500).json({ error: 'Unable to sign out.' });
    }
  });

  // Current user check
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // User account management (admin only)
  app.get('/api/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const users = await listUsers();
      res.json({ users });
    } catch (err) {
      console.error('List users error:', err);
      res.status(500).json({ error: 'Unable to load user accounts.' });
    }
  });

  app.post('/api/users', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const email = normalizeUsername(String(req.body?.email ?? req.body?.username ?? ''));
      const displayName = String(req.body?.displayName ?? '').trim();
      const password = String(req.body?.password ?? '');
      const role = normalizeRole(req.body?.role);
      const linkedEntityId =
        req.body?.linkedEntityId && typeof req.body.linkedEntityId === 'string'
          ? req.body.linkedEntityId.trim() || undefined
          : undefined;

      if (!isValidEmail(email)) {
        res.status(400).json({ error: USERNAME_RULE_MESSAGE });
        return;
      }
      if (!isValidPassword(password)) {
        res.status(400).json({ error: PASSWORD_RULE_MESSAGE });
        return;
      }
      if (!displayName) {
        res.status(400).json({ error: 'Display name is required.' });
        return;
      }

      const existing = (await findUserByUsername(email)) ?? (await findUserByEmail(email));
      if (existing) {
        res.status(409).json({ error: 'An account with that email address already exists.' });
        return;
      }

      const user = await createUser({
        id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        username: email,
        email,
        displayName,
        role,
        linkedEntityId,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      });

      if (req.user) {
        await appendAuditLog({
          userId: req.user.id,
          username: req.user.username,
          role: req.user.role,
          action: 'USER_CREATE',
          detail: `Created account "${user.username}" (${user.role}).`,
        });
      }

      res.status(201).json({ user });
    } catch (err) {
      console.error('Create user error:', err);
      res.status(500).json({ error: 'Unable to create user account.' });
    }
  });

  app.delete('/api/users/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const targetId = String(req.params.id);
      if (req.user?.id === targetId) {
        res.status(400).json({ error: 'You cannot delete the account you are currently using.' });
        return;
      }
      const allUsers = await listUsers();
      const target = allUsers.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      if (target.role === 'admin' && allUsers.filter((u) => u.role === 'admin').length <= 1) {
        res.status(400).json({ error: 'At least one admin account must remain.' });
        return;
      }
      await deleteUser(targetId);
      if (req.user) {
        await appendAuditLog({
          userId: req.user.id,
          username: req.user.username,
          role: req.user.role,
          action: 'USER_DELETE',
          detail: `Deleted account "${target.username}" (${target.role}).`,
        });
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete user error:', err);
      res.status(500).json({ error: 'Unable to delete account.' });
    }
  });

  // Audit logs (admin & director only)
  app.get('/api/audit-logs', requireAuth, requireAdminOrDirector, async (req, res) => {
    try {
      const limit = Number(req.query.limit) || 100;
      const logs = await listAuditLogs(limit);
      res.json({ logs });
    } catch (err) {
      console.error('Audit log fetch error:', err);
      res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  });

  // Protected school data routes
  app.get('/api/school-data', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const data = await getSchoolData();
      if (req.user?.role === 'student' || req.user?.role === 'parent') {
        res.json(filterDataForPortalUser(data, req.user));
        return;
      }
      res.json(data);
    } catch (err) {
      console.error('Load school data error:', err);
      res.status(500).json({ error: 'Unable to load school records.' });
    }
  });

  app.put('/api/school-data', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (req.user?.role === 'student' || req.user?.role === 'parent') {
        res.status(403).json({ error: 'Read-only portal access.' });
        return;
      }
      if (!isValidSchoolData(req.body)) {
        res.status(400).json({ error: 'Invalid school data payload.' });
        return;
      }
      await saveSchoolData(req.body);
      if (req.user) {
        await appendAuditLog({
          userId: req.user.id,
          username: req.user.username,
          role: req.user.role,
          action: 'DATA_UPDATE',
          detail: 'Updated school records.',
        });
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Save school data error:', err);
      res.status(500).json({ error: 'Unable to save school records.' });
    }
  });

  app.post('/api/school-data/reset', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      await saveSchoolData(structuredClone(INITIAL_SCHOOL_DATA));
      if (req.user) {
        await appendAuditLog({
          userId: req.user.id,
          username: req.user.username,
          role: req.user.role,
          action: 'DATA_RESET',
          detail: 'Reset school records to initial sample dataset.',
        });
      }
      res.json(INITIAL_SCHOOL_DATA);
    } catch (err) {
      console.error('Reset school data error:', err);
      res.status(500).json({ error: 'Unable to reset sample data.' });
    }
  });

  // Mount Vite dev middleware in development or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
