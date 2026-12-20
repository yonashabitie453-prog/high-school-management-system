import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2/promise';
import { INITIAL_SCHOOL_DATA } from '../src/data/seedData.ts';
import type {
  Announcement,
  Assignment,
  AttendanceRecord,
  AuditLogEntry,
  AuthUser,
  Book,
  BookLoan,
  CourseClass,
  FeeRecord,
  GradeEntry,
  GradingRule,
  ReportCardRemark,
  SchoolData,
  SchoolSettings,
  Student,
  StudentStream,
  Subject,
  Teacher,
  TimetableSlot,
  UserRole,
} from '../src/types.ts';

export interface StoredUser extends AuthUser {
  passwordHash: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

interface LocalStoreFile {
  users: StoredUser[];
  sessions: StoredSession[];
  auditLogs?: AuditLogEntry[];
  data: SchoolData;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'meridian_store.json');

const useMySQL = Boolean(
  process.env.MYSQL_HOST && process.env.MYSQL_USER && process.env.MYSQL_DATABASE
);

let mysqlPool: mysql.Pool | null = null;
let mysqlSchemaReady = false;

function getMysqlPool(): mysql.Pool {
  if (!mysqlPool) {
    mysqlPool = mysql.createPool({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT) || 3306,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD ?? '',
      database: process.env.MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
    });
  }
  return mysqlPool;
}

async function ensureMysqlInitialized(): Promise<mysql.Pool> {
  const pool = getMysqlPool();
  if (mysqlSchemaReady) return pool;

  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      username VARCHAR(160) NOT NULL UNIQUE,
      display_name VARCHAR(120) NOT NULL,
      role ENUM('admin', 'director', 'registrar', 'teacher', 'accountant', 'student', 'parent', 'staff') NOT NULL DEFAULT 'student',
      email VARCHAR(160) NULL,
      phone VARCHAR(64) NULL,
      grade_level TINYINT NULL,
      stream VARCHAR(32) NULL,
      class_section VARCHAR(32) NULL,
      country VARCHAR(80) NULL DEFAULT 'Ethiopia',
      region VARCHAR(80) NULL,
      zone VARCHAR(80) NULL,
      woreda VARCHAR(80) NULL,
      kebele VARCHAR(80) NULL,
      photo_url MEDIUMTEXT NULL,
      linked_entity_id VARCHAR(64) NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS school_settings (
      id TINYINT PRIMARY KEY,
      school_name VARCHAR(160) NOT NULL,
      district VARCHAR(160) NOT NULL,
      region VARCHAR(80) NOT NULL DEFAULT 'Addis Ababa',
      city VARCHAR(80) NOT NULL DEFAULT 'Addis Ababa',
      academic_year VARCHAR(32) NOT NULL,
      ethiopian_academic_year VARCHAR(32) NOT NULL DEFAULT '2019 E.C.',
      current_term VARCHAR(64) NOT NULL,
      currency ENUM('ETB', 'USD') NOT NULL DEFAULT 'ETB',
      pass_mark DECIMAL(5,2) NOT NULL DEFAULT 50.00,
      grading_scale_json JSON NULL,
      principal_name VARCHAR(120) NOT NULL,
      office_email VARCHAR(160) NOT NULL,
      office_phone VARCHAR(64) NOT NULL,
      telegram_handle VARCHAR(64) NOT NULL,
      address VARCHAR(255) NOT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS teachers (
      id VARCHAR(64) PRIMARY KEY,
      employee_code VARCHAR(32) NOT NULL UNIQUE,
      first_name VARCHAR(80) NOT NULL,
      last_name VARCHAR(80) NOT NULL,
      email VARCHAR(160) NOT NULL,
      phone VARCHAR(64) NOT NULL,
      department VARCHAR(80) NOT NULL,
      title VARCHAR(120) NOT NULL,
      qualification VARCHAR(120) NULL,
      office_room VARCHAR(80) NOT NULL,
      hire_date DATE NOT NULL,
      avatar_url VARCHAR(255) NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS students (
      id VARCHAR(64) PRIMARY KEY,
      student_code VARCHAR(32) NOT NULL UNIQUE,
      first_name VARCHAR(80) NOT NULL,
      last_name VARCHAR(80) NOT NULL,
      email VARCHAR(160) NOT NULL,
      phone VARCHAR(64) NULL,
      gender ENUM('Male', 'Female') NULL,
      date_of_birth DATE NULL,
      photo_url MEDIUMTEXT NULL,
      grade TINYINT NOT NULL,
      stream VARCHAR(32) NULL,
      section VARCHAR(8) NOT NULL,
      status ENUM('Active', 'Probation', 'Transferred', 'Withdrawn', 'Inactive') NOT NULL DEFAULT 'Active',
      enrolled_date DATE NOT NULL,
      guardian_name VARCHAR(120) NOT NULL,
      guardian_phone VARCHAR(64) NOT NULL,
      guardian_email VARCHAR(160) NOT NULL,
      country VARCHAR(80) NULL DEFAULT 'Ethiopia',
      region VARCHAR(80) NULL,
      zone VARCHAR(80) NULL,
      woreda VARCHAR(80) NULL,
      kebele VARCHAR(80) NULL,
      address VARCHAR(255) NOT NULL,
      notes TEXT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS classes (
      id VARCHAR(64) PRIMARY KEY,
      course_code VARCHAR(32) NOT NULL UNIQUE,
      name VARCHAR(120) NOT NULL,
      department VARCHAR(80) NOT NULL,
      grade_level VARCHAR(16) NOT NULL,
      period VARCHAR(64) NOT NULL,
      schedule_days VARCHAR(64) NOT NULL,
      room VARCHAR(80) NOT NULL,
      teacher_id VARCHAR(64) NULL,
      credits DECIMAL(3,1) NOT NULL DEFAULT 1.0,
      CONSTRAINT fk_classes_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS subjects (
      id VARCHAR(64) PRIMARY KEY,
      code VARCHAR(32) NOT NULL UNIQUE,
      name VARCHAR(120) NOT NULL,
      department VARCHAR(80) NOT NULL,
      grade_level VARCHAR(16) NOT NULL,
      credit_hours DECIMAL(4,1) NOT NULL DEFAULT 3.0,
      teacher_id VARCHAR(64) NULL,
      CONSTRAINT fk_subjects_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS timetables (
      id VARCHAR(64) PRIMARY KEY,
      day_of_week ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday') NOT NULL,
      period_label VARCHAR(32) NOT NULL,
      time_range VARCHAR(32) NOT NULL,
      class_id VARCHAR(64) NOT NULL,
      subject_id VARCHAR(64) NOT NULL,
      teacher_id VARCHAR(64) NOT NULL,
      room VARCHAR(80) NOT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS class_enrollments (
      class_id VARCHAR(64) NOT NULL,
      student_id VARCHAR(64) NOT NULL,
      PRIMARY KEY (class_id, student_id),
      CONSTRAINT fk_enroll_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
      CONSTRAINT fk_enroll_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS attendance (
      id VARCHAR(128) PRIMARY KEY,
      attendance_date DATE NOT NULL,
      class_id VARCHAR(64) NOT NULL,
      student_id VARCHAR(64) NOT NULL,
      status ENUM('Present', 'Late', 'Absent', 'Excused') NOT NULL,
      note VARCHAR(255) NULL,
      UNIQUE KEY uq_attendance_day (attendance_date, class_id, student_id),
      CONSTRAINT fk_att_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
      CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS assignments (
      id VARCHAR(64) PRIMARY KEY,
      class_id VARCHAR(64) NOT NULL,
      title VARCHAR(160) NOT NULL,
      category ENUM('Homework', 'Quiz', 'Lab', 'Midterm', 'Project', 'Final', 'Practical') NOT NULL,
      max_points DECIMAL(6,2) NOT NULL DEFAULT 100.00,
      weight DECIMAL(5,2) NOT NULL DEFAULT 10.00,
      due_date DATE NOT NULL,
      CONSTRAINT fk_asg_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS grades (
      assignment_id VARCHAR(64) NOT NULL,
      student_id VARCHAR(64) NOT NULL,
      score DECIMAL(6,2) NULL,
      PRIMARY KEY (assignment_id, student_id),
      CONSTRAINT fk_grade_asg FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
      CONSTRAINT fk_grade_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS report_cards (
      id VARCHAR(128) PRIMARY KEY,
      student_id VARCHAR(64) NOT NULL,
      term VARCHAR(64) NOT NULL,
      teacher_comment TEXT NULL,
      principal_remark TEXT NULL,
      updated_at DATE NOT NULL,
      UNIQUE KEY uq_rc_student_term (student_id, term),
      CONSTRAINT fk_rc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS announcements (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      body TEXT NOT NULL,
      audience ENUM('All', 'Faculty', 'Students', 'Parents') NOT NULL,
      author VARCHAR(120) NOT NULL,
      notice_date DATE NOT NULL,
      pinned TINYINT(1) NOT NULL DEFAULT 0,
      category ENUM('Academic', 'Event', 'Administrative', 'Athletics') NOT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS books (
      id VARCHAR(64) PRIMARY KEY,
      isbn VARCHAR(64) NOT NULL,
      title VARCHAR(200) NOT NULL,
      author VARCHAR(160) NOT NULL,
      category VARCHAR(80) NOT NULL,
      total_copies INT NOT NULL DEFAULT 1,
      available_copies INT NOT NULL DEFAULT 1,
      shelf VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS book_loans (
      id VARCHAR(64) PRIMARY KEY,
      book_id VARCHAR(64) NOT NULL,
      borrower_name VARCHAR(160) NOT NULL,
      borrower_type ENUM('Student', 'Teacher') NOT NULL,
      borrower_id VARCHAR(64) NULL,
      borrowed_date DATE NOT NULL,
      due_date DATE NOT NULL,
      returned_date DATE NULL,
      status ENUM('Borrowed', 'Returned') NOT NULL DEFAULT 'Borrowed',
      CONSTRAINT fk_loan_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS fees (
      id VARCHAR(64) PRIMARY KEY,
      receipt_no VARCHAR(64) NOT NULL UNIQUE,
      student_id VARCHAR(64) NOT NULL,
      title VARCHAR(200) NOT NULL,
      category ENUM('Tuition', 'Library', 'Lab', 'Exam', 'Transport', 'Activity') NOT NULL,
      amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      paid_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      payment_method ENUM('Cash', 'Telebirr', 'CBE Birr', 'Bank Transfer', 'Cheque') NULL,
      due_date DATE NOT NULL,
      paid_date DATE NULL,
      status ENUM('Paid', 'Partial', 'Pending', 'Overdue') NOT NULL DEFAULT 'Pending',
      note TEXT NULL,
      CONSTRAINT fk_fee_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NULL,
      username VARCHAR(64) NOT NULL,
      role VARCHAR(32) NOT NULL,
      action VARCHAR(80) NOT NULL,
      detail VARCHAR(255) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`,
  ];

  for (const sql of statements) {
    await pool.execute(sql);
  }

  const alterMigrations = [
    'ALTER TABLE users MODIFY COLUMN username VARCHAR(160) NOT NULL',
    'ALTER TABLE users ADD COLUMN email VARCHAR(160) NULL',
    'ALTER TABLE users ADD COLUMN phone VARCHAR(64) NULL',
    'ALTER TABLE users ADD COLUMN grade_level TINYINT NULL',
    'ALTER TABLE users ADD COLUMN stream VARCHAR(32) NULL',
    'ALTER TABLE users ADD COLUMN class_section VARCHAR(32) NULL',
    "ALTER TABLE users ADD COLUMN country VARCHAR(80) NULL DEFAULT 'Ethiopia'",
    'ALTER TABLE users ADD COLUMN region VARCHAR(80) NULL',
    'ALTER TABLE users ADD COLUMN zone VARCHAR(80) NULL',
    'ALTER TABLE users ADD COLUMN woreda VARCHAR(80) NULL',
    'ALTER TABLE users ADD COLUMN kebele VARCHAR(80) NULL',
    'ALTER TABLE users ADD COLUMN photo_url MEDIUMTEXT NULL',
    'ALTER TABLE students ADD COLUMN phone VARCHAR(64) NULL',
    'ALTER TABLE students ADD COLUMN stream VARCHAR(32) NULL',
    "ALTER TABLE students ADD COLUMN country VARCHAR(80) NULL DEFAULT 'Ethiopia'",
    'ALTER TABLE students ADD COLUMN region VARCHAR(80) NULL',
    'ALTER TABLE students ADD COLUMN zone VARCHAR(80) NULL',
    'ALTER TABLE students ADD COLUMN woreda VARCHAR(80) NULL',
    'ALTER TABLE students ADD COLUMN kebele VARCHAR(80) NULL',
  ];
  for (const alterSql of alterMigrations) {
    try {
      await pool.execute(alterSql);
    } catch (err) {
      const code = (err as { errno?: number })?.errno;
      if (code !== 1060) throw err; // Ignore ER_DUP_FIELDNAME
    }
  }

  const [settingsRows] = await pool.execute<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM school_settings'
  );
  if (Number(settingsRows[0]?.cnt ?? 0) === 0) {
    await seedMysqlData(pool, INITIAL_SCHOOL_DATA);
  }

  mysqlSchemaReady = true;
  return pool;
}

async function seedMysqlData(pool: mysql.Pool, data: SchoolData): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute('DELETE FROM timetables');
    await conn.execute('DELETE FROM subjects');
    await conn.execute('DELETE FROM report_cards');
    await conn.execute('DELETE FROM book_loans');
    await conn.execute('DELETE FROM books');
    await conn.execute('DELETE FROM fees');
    await conn.execute('DELETE FROM grades');
    await conn.execute('DELETE FROM assignments');
    await conn.execute('DELETE FROM attendance');
    await conn.execute('DELETE FROM class_enrollments');
    await conn.execute('DELETE FROM classes');
    await conn.execute('DELETE FROM students');
    await conn.execute('DELETE FROM teachers');
    await conn.execute('DELETE FROM announcements');
    await conn.execute('DELETE FROM school_settings');

    const s = data.settings;
    await conn.execute(
      `INSERT INTO school_settings
       (id, school_name, district, region, city, academic_year, ethiopian_academic_year, current_term, currency, pass_mark, grading_scale_json, principal_name, office_email, office_phone, telegram_handle, address)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.schoolName,
        s.district,
        s.region ?? 'Addis Ababa',
        s.city ?? 'Addis Ababa',
        s.academicYear,
        s.ethiopianAcademicYear ?? '2019 E.C.',
        s.currentTerm,
        s.currency ?? 'ETB',
        s.passMark ?? 50,
        JSON.stringify(s.gradingScale ?? INITIAL_SCHOOL_DATA.settings.gradingScale),
        s.principalName,
        s.officeEmail,
        s.officePhone,
        s.telegramHandle,
        s.address,
      ]
    );

    for (const t of data.teachers) {
      await conn.execute(
        `INSERT INTO teachers
         (id, employee_code, first_name, last_name, email, phone, department, title, qualification, office_room, hire_date, avatar_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.employeeCode,
          t.firstName,
          t.lastName,
          t.email,
          t.phone,
          t.department,
          t.title,
          t.qualification ?? null,
          t.officeRoom,
          t.hireDate,
          t.avatarUrl ?? null,
        ]
      );
    }

    for (const st of data.students) {
      await conn.execute(
        `INSERT INTO students
         (id, student_code, first_name, last_name, email, phone, gender, date_of_birth, photo_url, grade, stream, section, status, enrolled_date, guardian_name, guardian_phone, guardian_email, country, region, zone, woreda, kebele, address, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          st.id,
          st.studentCode,
          st.firstName,
          st.lastName,
          st.email,
          st.phone ?? null,
          st.gender ?? null,
          st.dateOfBirth ?? null,
          st.photoUrl ?? null,
          st.grade,
          st.stream ?? null,
          st.section,
          st.status,
          st.enrolledDate,
          st.guardianName,
          st.guardianPhone,
          st.guardianEmail,
          st.country ?? null,
          st.region ?? null,
          st.zone ?? null,
          st.woreda ?? null,
          st.kebele ?? null,
          st.address,
          st.notes ?? null,
        ]
      );
    }

    for (const c of data.classes) {
      await conn.execute(
        `INSERT INTO classes
         (id, course_code, name, department, grade_level, period, schedule_days, room, teacher_id, credits)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.courseCode,
          c.name,
          c.department,
          String(c.gradeLevel),
          c.period,
          c.scheduleDays,
          c.room,
          c.teacherId || null,
          c.credits,
        ]
      );
      for (const sid of c.studentIds) {
        await conn.execute(
          'INSERT IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)',
          [c.id, sid]
        );
      }
    }

    for (const sub of data.subjects ?? []) {
      await conn.execute(
        `INSERT INTO subjects (id, code, name, department, grade_level, credit_hours, teacher_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          sub.id,
          sub.code,
          sub.name,
          sub.department,
          String(sub.gradeLevel),
          sub.creditHours,
          sub.teacherId || null,
        ]
      );
    }

    for (const tt of data.timetables ?? []) {
      await conn.execute(
        `INSERT INTO timetables (id, day_of_week, period_label, time_range, class_id, subject_id, teacher_id, room)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [tt.id, tt.day, tt.period, tt.timeRange, tt.classId, tt.subjectId, tt.teacherId, tt.room]
      );
    }

    for (const a of data.attendance) {
      await conn.execute(
        `INSERT INTO attendance (id, attendance_date, class_id, student_id, status, note)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [a.id, a.date, a.classId, a.studentId, a.status, a.note ?? null]
      );
    }

    for (const asg of data.assignments) {
      await conn.execute(
        `INSERT INTO assignments (id, class_id, title, category, max_points, weight, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [asg.id, asg.classId, asg.title, asg.category, asg.maxPoints, asg.weight, asg.dueDate]
      );
    }

    for (const g of data.grades) {
      await conn.execute(
        `INSERT INTO grades (assignment_id, student_id, score) VALUES (?, ?, ?)`,
        [g.assignmentId, g.studentId, g.score]
      );
    }

    for (const rc of data.reportCardRemarks ?? []) {
      await conn.execute(
        `INSERT INTO report_cards (id, student_id, term, teacher_comment, principal_remark, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          `rc-${rc.studentId}-${rc.term}`.slice(0, 128),
          rc.studentId,
          rc.term,
          rc.teacherComment,
          rc.principalRemark,
          rc.updatedAt,
        ]
      );
    }

    for (const n of data.announcements) {
      await conn.execute(
        `INSERT INTO announcements (id, title, body, audience, author, notice_date, pinned, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [n.id, n.title, n.body, n.audience, n.author, n.date, n.pinned ? 1 : 0, n.category]
      );
    }

    for (const b of data.books) {
      await conn.execute(
        `INSERT INTO books (id, isbn, title, author, category, total_copies, available_copies, shelf)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [b.id, b.isbn, b.title, b.author, b.category, b.totalCopies, b.availableCopies, b.shelf]
      );
    }

    for (const l of data.bookLoans) {
      await conn.execute(
        `INSERT INTO book_loans (id, book_id, borrower_name, borrower_type, borrower_id, borrowed_date, due_date, returned_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id,
          l.bookId,
          l.borrowerName,
          l.borrowerType,
          l.borrowerId ?? null,
          l.borrowedDate,
          l.dueDate,
          l.returnedDate ?? null,
          l.status,
        ]
      );
    }

    for (const f of data.fees) {
      await conn.execute(
        `INSERT INTO fees (id, receipt_no, student_id, title, category, amount, paid_amount, payment_method, due_date, paid_date, status, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          f.id,
          f.receiptNo,
          f.studentId,
          f.title,
          f.category,
          f.amount,
          f.paidAmount,
          f.paymentMethod ?? null,
          f.dueDate,
          f.paidDate ?? null,
          f.status,
          f.note ?? null,
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Local JSON fallback store (when MYSQL_HOST is not configured)
function readLocalStore(): LocalStoreFile {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const initial: LocalStoreFile = {
        users: [],
        sessions: [],
        auditLogs: [],
        data: structuredClone(INITIAL_SCHOOL_DATA),
      };
      writeLocalStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as LocalStoreFile;
    if (!parsed.data || !parsed.data.settings) {
      throw new Error('Invalid store file');
    }
    const s = parsed.data.settings;
    if (!s.telegramHandle) s.telegramHandle = 'mariyamenatie21';
    if (!s.currency) s.currency = 'ETB';
    if (!s.region) s.region = 'Addis Ababa';
    if (!s.city) s.city = 'Addis Ababa';
    if (!s.ethiopianAcademicYear) s.ethiopianAcademicYear = '2019 E.C.';
    if (typeof s.passMark !== 'number') s.passMark = 50;
    if (!Array.isArray(s.gradingScale) || s.gradingScale.length === 0) {
      s.gradingScale = structuredClone(INITIAL_SCHOOL_DATA.settings.gradingScale);
    }
    if (!Array.isArray(parsed.data.books)) {
      parsed.data.books = structuredClone(INITIAL_SCHOOL_DATA.books);
    }
    if (!Array.isArray(parsed.data.bookLoans)) {
      parsed.data.bookLoans = structuredClone(INITIAL_SCHOOL_DATA.bookLoans);
    }
    if (!Array.isArray(parsed.data.fees)) {
      parsed.data.fees = structuredClone(INITIAL_SCHOOL_DATA.fees);
    }
    if (!Array.isArray(parsed.data.subjects)) {
      parsed.data.subjects = structuredClone(INITIAL_SCHOOL_DATA.subjects);
    }
    if (!Array.isArray(parsed.data.timetables)) {
      parsed.data.timetables = structuredClone(INITIAL_SCHOOL_DATA.timetables);
    }
    if (!Array.isArray(parsed.data.reportCardRemarks)) {
      parsed.data.reportCardRemarks = structuredClone(INITIAL_SCHOOL_DATA.reportCardRemarks);
    }
    if (!Array.isArray(parsed.auditLogs)) {
      parsed.auditLogs = [];
    }
    if (Array.isArray(parsed.users)) {
      for (const u of parsed.users) {
        if (!u.email && typeof u.username === 'string' && u.username.includes('@')) {
          u.email = u.username.trim().toLowerCase();
        }
      }
    }
    return parsed;
  } catch {
    const initial: LocalStoreFile = {
      users: [],
      sessions: [],
      auditLogs: [],
      data: structuredClone(INITIAL_SCHOOL_DATA),
    };
    writeLocalStore(initial);
    return initial;
  }
}

function writeLocalStore(store: LocalStoreFile): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function toPublicUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    email: u.email,
    phone: u.phone,
    gradeLevel: u.gradeLevel,
    stream: u.stream,
    classSection: u.classSection,
    country: u.country,
    region: u.region,
    zone: u.zone,
    woreda: u.woreda,
    kebele: u.kebele,
    photoUrl: u.photoUrl,
    linkedEntityId: u.linkedEntityId,
    createdAt: u.createdAt,
  };
}

function rowToAuthUser(r: RowDataPacket): AuthUser {
  const gradeRaw = r.grade_level !== null && r.grade_level !== undefined ? Number(r.grade_level) : undefined;
  const gradeLevel =
    gradeRaw === 9 || gradeRaw === 10 || gradeRaw === 11 || gradeRaw === 12
      ? gradeRaw
      : undefined;
  const streamRaw = r.stream ? String(r.stream) : undefined;
  const stream: StudentStream | undefined =
    streamRaw === 'General' ||
    streamRaw === 'Natural Science' ||
    streamRaw === 'Social Science'
      ? streamRaw
      : undefined;
  return {
    id: String(r.id),
    username: String(r.username),
    displayName: String(r.display_name),
    role: String(r.role) as UserRole,
    email: r.email ? String(r.email) : undefined,
    phone: r.phone ? String(r.phone) : undefined,
    gradeLevel,
    stream,
    classSection: r.class_section ? String(r.class_section) : undefined,
    country: r.country ? String(r.country) : undefined,
    region: r.region ? String(r.region) : undefined,
    zone: r.zone ? String(r.zone) : undefined,
    woreda: r.woreda ? String(r.woreda) : undefined,
    kebele: r.kebele ? String(r.kebele) : undefined,
    photoUrl: r.photo_url ? String(r.photo_url) : undefined,
    linkedEntityId: r.linked_entity_id ? String(r.linked_entity_id) : undefined,
    createdAt: String(r.created_at),
  };
}

function rowToStoredUser(r: RowDataPacket): StoredUser {
  return {
    ...rowToAuthUser(r),
    passwordHash: String(r.password_hash),
  };
}

function digitsOnly(value: string | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

function phoneNumbersMatch(input: string, stored: string | undefined): boolean {
  const a = digitsOnly(input);
  const b = digitsOnly(stored);
  if (a.length < 7 || b.length < 7) return false;
  if (a === b) return true;
  if (a.length >= 9 && b.length >= 9) {
    return a.slice(-9) === b.slice(-9);
  }
  return false;
}

export async function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = new Date().toISOString();
  try {
    if (useMySQL) {
      const pool = await ensureMysqlInitialized();
      await pool.execute(
        `INSERT INTO audit_logs (id, user_id, username, role, action, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          entry.userId ?? null,
          entry.username.slice(0, 64),
          entry.role.slice(0, 32),
          entry.action.slice(0, 80),
          entry.detail.slice(0, 255),
          createdAt.slice(0, 19).replace('T', ' '),
        ]
      );
      return;
    }
    const store = readLocalStore();
    const logs = store.auditLogs ?? [];
    logs.unshift({
      id,
      userId: entry.userId,
      username: entry.username,
      role: entry.role,
      action: entry.action,
      detail: entry.detail,
      createdAt,
    });
    store.auditLogs = logs.slice(0, 300);
    writeLocalStore(store);
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

export async function listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
  const safeLimit = Math.max(1, Math.min(300, Math.floor(limit)));
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, user_id, username, role, action, detail, created_at
       FROM audit_logs ORDER BY created_at DESC LIMIT ${safeLimit}`
    );
    return rows.map((r) => ({
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : undefined,
      username: String(r.username),
      role: String(r.role),
      action: String(r.action),
      detail: String(r.detail),
      createdAt: String(r.created_at),
    }));
  }
  return (readLocalStore().auditLogs ?? []).slice(0, safeLimit);
}

export async function countUsers(): Promise<number> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM users');
    return Number(rows[0]?.cnt ?? 0);
  }
  return readLocalStore().users.length;
}

export async function countAdminUsers(): Promise<number> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'"
    );
    return Number(rows[0]?.cnt ?? 0);
  }
  return readLocalStore().users.filter((u) => u.role === 'admin').length;
}

const USER_PUBLIC_COLS =
  'id, username, display_name, role, email, phone, grade_level, stream, class_section, country, region, zone, woreda, kebele, photo_url, linked_entity_id, created_at';
const USER_STORED_COLS = `${USER_PUBLIC_COLS}, password_hash`;

export async function listUsers(): Promise<AuthUser[]> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT ${USER_PUBLIC_COLS} FROM users ORDER BY created_at ASC`
    );
    return rows.map(rowToAuthUser);
  }
  return readLocalStore().users.map(toPublicUser);
}

export async function findUserByUsername(username: string): Promise<StoredUser | null> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT ${USER_STORED_COLS} FROM users WHERE username = ? LIMIT 1`,
      [username]
    );
    return rows[0] ? rowToStoredUser(rows[0]) : null;
  }
  return readLocalStore().users.find((u) => u.username === username) ?? null;
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT ${USER_STORED_COLS} FROM users WHERE LOWER(email) = ? LIMIT 1`,
      [clean]
    );
    return rows[0] ? rowToStoredUser(rows[0]) : null;
  }
  return (
    readLocalStore().users.find((u) => (u.email ?? '').trim().toLowerCase() === clean) ?? null
  );
}

export async function findUsersByEmailAndPhone(
  email: string,
  phone: string,
  username?: string
): Promise<StoredUser[]> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = (username ?? '').trim().toLowerCase();
  if (!cleanEmail || digitsOnly(phone).length < 7) return [];

  let users: StoredUser[];
  let students: Student[];

  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [userRows] = await pool.execute<RowDataPacket[]>(
      `SELECT ${USER_STORED_COLS} FROM users`
    );
    users = userRows.map(rowToStoredUser);
    const [studentRows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, email, phone, guardian_phone FROM students'
    );
    students = studentRows.map((r) => ({
      id: String(r.id),
      email: String(r.email ?? ''),
      phone: r.phone ? String(r.phone) : undefined,
      guardianPhone: String(r.guardian_phone ?? ''),
    })) as Student[];
  } else {
    const store = readLocalStore();
    users = store.users;
    students = store.data.students ?? [];
  }

  const studentMap = new Map(students.map((s) => [s.id, s]));

  return users.filter((u) => {
    if (cleanUsername && u.username.toLowerCase() !== cleanUsername) return false;
    const directEmail = (u.email ?? '').trim().toLowerCase();
    if (directEmail === cleanEmail && phoneNumbersMatch(phone, u.phone)) {
      return true;
    }
    if (u.linkedEntityId) {
      const st = studentMap.get(u.linkedEntityId);
      if (st && st.email.trim().toLowerCase() === cleanEmail) {
        if (phoneNumbersMatch(phone, st.phone) || phoneNumbersMatch(phone, st.guardianPhone)) {
          return true;
        }
      }
    }
    return false;
  });
}

export async function createUser(user: StoredUser): Promise<AuthUser> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await pool.execute(
      `INSERT INTO users
       (id, username, display_name, role, email, phone, grade_level, stream, class_section, country, region, zone, woreda, kebele, photo_url, linked_entity_id, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        user.username,
        user.displayName,
        user.role,
        user.email ?? null,
        user.phone ?? null,
        user.gradeLevel ?? null,
        user.stream ?? null,
        user.classSection ?? null,
        user.country ?? null,
        user.region ?? null,
        user.zone ?? null,
        user.woreda ?? null,
        user.kebele ?? null,
        user.photoUrl ?? null,
        user.linkedEntityId ?? null,
        user.passwordHash,
        user.createdAt.slice(0, 19).replace('T', ' '),
      ]
    );
    return toPublicUser(user);
  }
  const store = readLocalStore();
  if (store.users.some((u) => u.username === user.username)) {
    throw new Error('USERNAME_EXISTS');
  }
  store.users.push(user);
  writeLocalStore(store);
  return toPublicUser(user);
}

export async function updateUserPassword(userId: string, passwordHash: string): Promise<void> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
    await pool.execute('DELETE FROM sessions WHERE user_id = ?', [userId]);
    return;
  }
  const store = readLocalStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) throw new Error('USER_NOT_FOUND');
  user.passwordHash = passwordHash;
  store.sessions = store.sessions.filter((s) => s.userId !== userId);
  writeLocalStore(store);
}

export async function deleteUser(userId: string): Promise<void> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await pool.execute('DELETE FROM users WHERE id = ?', [userId]);
    return;
  }
  const store = readLocalStore();
  store.users = store.users.filter((u) => u.id !== userId);
  store.sessions = store.sessions.filter((s) => s.userId !== userId);
  writeLocalStore(store);
}

export async function createSession(
  tokenHash: string,
  userId: string,
  expiresAtIso: string
): Promise<void> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await pool.execute(
      'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      [tokenHash, userId, expiresAtIso.slice(0, 19).replace('T', ' ')]
    );
    return;
  }
  const store = readLocalStore();
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  store.sessions.push({ tokenHash, userId, expiresAt: expiresAtIso });
  writeLocalStore(store);
}

export async function findSessionUser(tokenHash: string): Promise<AuthUser | null> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT u.id, u.username, u.display_name, u.role, u.email, u.phone, u.grade_level, u.stream, u.class_section, u.country, u.region, u.zone, u.woreda, u.kebele, u.photo_url, u.linked_entity_id, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? LIMIT 1`,
      [tokenHash]
    );
    if (!rows[0]) return null;
    const r = rows[0];
    if (new Date(String(r.expires_at)).getTime() <= Date.now()) {
      await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
      return null;
    }
    return rowToAuthUser(r);
  }

  const store = readLocalStore();
  const session = store.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
    writeLocalStore(store);
    return null;
  }
  const user = store.users.find((u) => u.id === session.userId);
  return user ? toPublicUser(user) : null;
}

export async function deleteSession(tokenHash: string): Promise<void> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    return;
  }
  const store = readLocalStore();
  store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
  writeLocalStore(store);
}

export async function getSchoolData(): Promise<SchoolData> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    const [settingsRows] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM school_settings WHERE id = 1 LIMIT 1'
    );
    const [teacherRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM teachers');
    const [studentRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM students');
    const [classRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM classes');
    const [subjectRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM subjects');
    const [ttRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM timetables');
    const [enrollRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM class_enrollments');
    const [attRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM attendance');
    const [asgRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM assignments');
    const [gradeRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM grades');
    const [rcRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM report_cards');
    const [annRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM announcements');
    const [bookRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM books');
    const [loanRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM book_loans');
    const [feeRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM fees');

    const sr = settingsRows[0];
    let parsedScale: GradingRule[] | undefined;
    if (sr?.grading_scale_json) {
      try {
        parsedScale =
          typeof sr.grading_scale_json === 'string'
            ? JSON.parse(sr.grading_scale_json)
            : (sr.grading_scale_json as GradingRule[]);
      } catch {
        parsedScale = INITIAL_SCHOOL_DATA.settings.gradingScale;
      }
    }

    const settings: SchoolSettings = sr
      ? {
          schoolName: String(sr.school_name),
          district: String(sr.district),
          region: sr.region ? String(sr.region) : 'Addis Ababa',
          city: sr.city ? String(sr.city) : 'Addis Ababa',
          academicYear: String(sr.academic_year),
          ethiopianAcademicYear: sr.ethiopian_academic_year
            ? String(sr.ethiopian_academic_year)
            : '2019 E.C.',
          currentTerm: String(sr.current_term),
          currency: sr.currency === 'USD' ? 'USD' : 'ETB',
          passMark: sr.pass_mark !== undefined ? Number(sr.pass_mark) : 50,
          gradingScale: parsedScale ?? INITIAL_SCHOOL_DATA.settings.gradingScale,
          principalName: String(sr.principal_name),
          officeEmail: String(sr.office_email),
          officePhone: String(sr.office_phone),
          telegramHandle: String(sr.telegram_handle),
          address: String(sr.address),
        }
      : INITIAL_SCHOOL_DATA.settings;

    const teachers: Teacher[] = teacherRows.map((r) => ({
      id: String(r.id),
      employeeCode: String(r.employee_code),
      firstName: String(r.first_name),
      lastName: String(r.last_name),
      email: String(r.email),
      phone: String(r.phone),
      department: String(r.department),
      title: String(r.title),
      qualification: r.qualification ? String(r.qualification) : undefined,
      officeRoom: String(r.office_room),
      hireDate: String(r.hire_date),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    }));

    const students: Student[] = studentRows.map((r) => ({
      id: String(r.id),
      studentCode: String(r.student_code),
      firstName: String(r.first_name),
      lastName: String(r.last_name),
      email: String(r.email),
      phone: r.phone ? String(r.phone) : undefined,
      gender: r.gender ? (String(r.gender) as Student['gender']) : undefined,
      dateOfBirth: r.date_of_birth ? String(r.date_of_birth) : undefined,
      photoUrl: r.photo_url ? String(r.photo_url) : undefined,
      grade: Number(r.grade) as Student['grade'],
      stream: r.stream ? (String(r.stream) as StudentStream) : undefined,
      section: String(r.section),
      status: String(r.status) as Student['status'],
      enrolledDate: String(r.enrolled_date),
      guardianName: String(r.guardian_name),
      guardianPhone: String(r.guardian_phone),
      guardianEmail: String(r.guardian_email),
      country: r.country ? String(r.country) : undefined,
      region: r.region ? String(r.region) : undefined,
      zone: r.zone ? String(r.zone) : undefined,
      woreda: r.woreda ? String(r.woreda) : undefined,
      kebele: r.kebele ? String(r.kebele) : undefined,
      address: String(r.address),
      notes: r.notes ? String(r.notes) : undefined,
    }));

    const enrollMap = new Map<string, string[]>();
    for (const r of enrollRows) {
      const cid = String(r.class_id);
      const list = enrollMap.get(cid) ?? [];
      list.push(String(r.student_id));
      enrollMap.set(cid, list);
    }

    const classes: CourseClass[] = classRows.map((r) => ({
      id: String(r.id),
      courseCode: String(r.course_code),
      name: String(r.name),
      department: String(r.department),
      gradeLevel:
        String(r.grade_level) === 'Mixed'
          ? 'Mixed'
          : (Number(r.grade_level) as Student['grade']),
      period: String(r.period),
      scheduleDays: String(r.schedule_days),
      room: String(r.room),
      teacherId: r.teacher_id ? String(r.teacher_id) : '',
      studentIds: enrollMap.get(String(r.id)) ?? [],
      credits: Number(r.credits),
    }));

    const subjects: Subject[] = subjectRows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      department: String(r.department),
      gradeLevel:
        String(r.grade_level) === 'All'
          ? 'All'
          : (Number(r.grade_level) as Subject['gradeLevel']),
      creditHours: Number(r.credit_hours),
      teacherId: r.teacher_id ? String(r.teacher_id) : '',
    }));

    const timetables: TimetableSlot[] = ttRows.map((r) => ({
      id: String(r.id),
      day: String(r.day_of_week) as TimetableSlot['day'],
      period: String(r.period_label),
      timeRange: String(r.time_range),
      classId: String(r.class_id),
      subjectId: String(r.subject_id),
      teacherId: String(r.teacher_id),
      room: String(r.room),
    }));

    const attendance: AttendanceRecord[] = attRows.map((r) => ({
      id: String(r.id),
      date: String(r.attendance_date),
      classId: String(r.class_id),
      studentId: String(r.student_id),
      status: String(r.status) as AttendanceRecord['status'],
      note: r.note ? String(r.note) : undefined,
    }));

    const assignments: Assignment[] = asgRows.map((r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      title: String(r.title),
      category: String(r.category) as Assignment['category'],
      maxPoints: Number(r.max_points),
      weight: Number(r.weight),
      dueDate: String(r.due_date),
    }));

    const grades: GradeEntry[] = gradeRows.map((r) => ({
      assignmentId: String(r.assignment_id),
      studentId: String(r.student_id),
      score: r.score === null || r.score === undefined ? null : Number(r.score),
    }));

    const reportCardRemarks: ReportCardRemark[] = rcRows.map((r) => ({
      studentId: String(r.student_id),
      term: String(r.term),
      teacherComment: r.teacher_comment ? String(r.teacher_comment) : '',
      principalRemark: r.principal_remark ? String(r.principal_remark) : '',
      updatedAt: String(r.updated_at),
    }));

    const announcements: Announcement[] = annRows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      body: String(r.body),
      audience: String(r.audience) as Announcement['audience'],
      author: String(r.author),
      date: String(r.notice_date),
      pinned: Boolean(Number(r.pinned)),
      category: String(r.category) as Announcement['category'],
    }));

    const books: Book[] = bookRows.map((r) => ({
      id: String(r.id),
      isbn: String(r.isbn),
      title: String(r.title),
      author: String(r.author),
      category: String(r.category),
      totalCopies: Number(r.total_copies),
      availableCopies: Number(r.available_copies),
      shelf: String(r.shelf),
    }));

    const bookLoans: BookLoan[] = loanRows.map((r) => ({
      id: String(r.id),
      bookId: String(r.book_id),
      borrowerName: String(r.borrower_name),
      borrowerType: String(r.borrower_type) as BookLoan['borrowerType'],
      borrowerId: r.borrower_id ? String(r.borrower_id) : undefined,
      borrowedDate: String(r.borrowed_date),
      dueDate: String(r.due_date),
      returnedDate: r.returned_date ? String(r.returned_date) : undefined,
      status: String(r.status) as BookLoan['status'],
    }));

    const fees: FeeRecord[] = feeRows.map((r) => ({
      id: String(r.id),
      receiptNo: String(r.receipt_no),
      studentId: String(r.student_id),
      title: String(r.title),
      category: String(r.category) as FeeRecord['category'],
      amount: Number(r.amount),
      paidAmount: Number(r.paid_amount),
      paymentMethod: r.payment_method
        ? (String(r.payment_method) as FeeRecord['paymentMethod'])
        : undefined,
      dueDate: String(r.due_date),
      paidDate: r.paid_date ? String(r.paid_date) : undefined,
      status: String(r.status) as FeeRecord['status'],
      note: r.note ? String(r.note) : undefined,
    }));

    return {
      settings,
      students,
      teachers,
      classes,
      subjects,
      timetables,
      attendance,
      assignments,
      grades,
      reportCardRemarks,
      announcements,
      books,
      bookLoans,
      fees,
    };
  }

  return readLocalStore().data;
}

export async function saveSchoolData(nextData: SchoolData): Promise<void> {
  if (useMySQL) {
    const pool = await ensureMysqlInitialized();
    await seedMysqlData(pool, nextData);
    return;
  }
  const store = readLocalStore();
  store.data = nextData;
  writeLocalStore(store);
}

export async function getPublicContactSettings(): Promise<{
  schoolName: string;
  officeEmail: string;
  telegramHandle: string;
}> {
  const data = await getSchoolData();
  return {
    schoolName: data.settings.schoolName,
    officeEmail: data.settings.officeEmail,
    telegramHandle: data.settings.telegramHandle,
  };
}
