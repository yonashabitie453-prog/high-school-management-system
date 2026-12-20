-- Meridian High School Management System (HSMS)
-- Complete Normalized MySQL 8.0+ / MariaDB 10.6+ Schema
-- Suitable for Ethiopian High Schools (Grades 9–12, ETB, Ethiopian Calendar)

CREATE DATABASE IF NOT EXISTS meridian_high_sms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE meridian_high_sms;

CREATE TABLE IF NOT EXISTS roles (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (id, name, description) VALUES
  ('admin', 'Super Administrator', 'Full system access, user management, settings, audit logs'),
  ('director', 'School Director', 'Monitor performance, academic operations, approvals'),
  ('registrar', 'Registrar', 'Student registration, transfers, promotions, records'),
  ('teacher', 'Teacher', 'Assigned classes, attendance, examinations, grades'),
  ('accountant', 'Accountant', 'Fees, receipts, outstanding balances, financial reports'),
  ('student', 'Student', 'Read-only personal academic, attendance, library, and fee portal'),
  ('parent', 'Parent', 'Read-only child academic, attendance, fee, and notice portal');

CREATE TABLE IF NOT EXISTS users (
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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS academic_years (
  id VARCHAR(64) PRIMARY KEY,
  gregorian_label VARCHAR(32) NOT NULL,
  ethiopian_label VARCHAR(32) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS school_settings (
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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS parents (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(64) NOT NULL,
  email VARCHAR(160) NULL,
  address VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teachers (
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
  avatar_url VARCHAR(255) NULL,
  INDEX idx_teachers_dept (department)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS students (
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
  parent_id VARCHAR(64) NULL,
  guardian_name VARCHAR(120) NOT NULL,
  guardian_phone VARCHAR(64) NOT NULL,
  guardian_email VARCHAR(160) NOT NULL,
  country VARCHAR(80) NULL DEFAULT 'Ethiopia',
  region VARCHAR(80) NULL,
  zone VARCHAR(80) NULL,
  woreda VARCHAR(80) NULL,
  kebele VARCHAR(80) NULL,
  address VARCHAR(255) NOT NULL,
  notes TEXT NULL,
  INDEX idx_students_grade_section (grade, section),
  INDEX idx_students_status (status),
  CONSTRAINT fk_students_parent FOREIGN KEY (parent_id) REFERENCES parents(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sections (
  id VARCHAR(64) PRIMARY KEY,
  grade TINYINT NOT NULL,
  name VARCHAR(16) NOT NULL,
  capacity INT NOT NULL DEFAULT 45,
  homeroom_teacher_id VARCHAR(64) NULL,
  UNIQUE KEY uq_grade_section (grade, name),
  CONSTRAINT fk_sections_teacher FOREIGN KEY (homeroom_teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS classes (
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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS subjects (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  department VARCHAR(80) NOT NULL,
  grade_level VARCHAR(16) NOT NULL,
  credit_hours DECIMAL(4,1) NOT NULL DEFAULT 3.0,
  teacher_id VARCHAR(64) NULL,
  CONSTRAINT fk_subjects_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teacher_subjects (
  teacher_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (teacher_id, subject_id),
  CONSTRAINT fk_ts_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
  CONSTRAINT fk_ts_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollments (
  class_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) NOT NULL,
  enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (class_id, student_id),
  CONSTRAINT fk_enroll_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_enroll_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS timetables (
  id VARCHAR(64) PRIMARY KEY,
  day_of_week ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday') NOT NULL,
  period_label VARCHAR(32) NOT NULL,
  time_range VARCHAR(32) NOT NULL,
  class_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  room VARCHAR(80) NOT NULL,
  INDEX idx_tt_day_period (day_of_week, period_label),
  CONSTRAINT fk_tt_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(128) PRIMARY KEY,
  attendance_date DATE NOT NULL,
  class_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) NOT NULL,
  status ENUM('Present', 'Late', 'Absent', 'Excused') NOT NULL,
  note VARCHAR(255) NULL,
  UNIQUE KEY uq_attendance_day (attendance_date, class_id, student_id),
  INDEX idx_att_date (attendance_date),
  CONSTRAINT fk_att_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS examinations (
  id VARCHAR(64) PRIMARY KEY,
  class_id VARCHAR(64) NOT NULL,
  title VARCHAR(160) NOT NULL,
  category ENUM('Homework', 'Quiz', 'Lab', 'Midterm', 'Project', 'Final', 'Practical') NOT NULL,
  max_points DECIMAL(6,2) NOT NULL DEFAULT 100.00,
  weight DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  due_date DATE NOT NULL,
  CONSTRAINT fk_exam_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS exam_results (
  examination_id VARCHAR(64) NOT NULL,
  student_id VARCHAR(64) NOT NULL,
  score DECIMAL(6,2) NULL,
  PRIMARY KEY (examination_id, student_id),
  CONSTRAINT fk_result_exam FOREIGN KEY (examination_id) REFERENCES examinations(id) ON DELETE CASCADE,
  CONSTRAINT fk_result_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS report_cards (
  id VARCHAR(128) PRIMARY KEY,
  student_id VARCHAR(64) NOT NULL,
  term VARCHAR(64) NOT NULL,
  teacher_comment TEXT NULL,
  principal_remark TEXT NULL,
  updated_at DATE NOT NULL,
  UNIQUE KEY uq_rc_student_term (student_id, term),
  CONSTRAINT fk_rc_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fee_structures (
  id VARCHAR(64) PRIMARY KEY,
  grade TINYINT NOT NULL,
  category ENUM('Tuition', 'Library', 'Lab', 'Exam', 'Transport', 'Activity') NOT NULL,
  title VARCHAR(160) NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  currency ENUM('ETB', 'USD') NOT NULL DEFAULT 'ETB'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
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
  INDEX idx_payments_status (status),
  CONSTRAINT fk_payment_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS books (
  id VARCHAR(64) PRIMARY KEY,
  isbn VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  total_copies INT NOT NULL DEFAULT 1,
  available_copies INT NOT NULL DEFAULT 1,
  shelf VARCHAR(64) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS book_borrowings (
  id VARCHAR(64) PRIMARY KEY,
  book_id VARCHAR(64) NOT NULL,
  borrower_name VARCHAR(160) NOT NULL,
  borrower_type ENUM('Student', 'Teacher') NOT NULL,
  borrower_id VARCHAR(64) NULL,
  borrowed_date DATE NOT NULL,
  due_date DATE NOT NULL,
  returned_date DATE NULL,
  status ENUM('Borrowed', 'Returned') NOT NULL DEFAULT 'Borrowed',
  INDEX idx_borrow_status (status),
  CONSTRAINT fk_borrow_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  audience ENUM('All', 'Faculty', 'Students', 'Parents') NOT NULL,
  author VARCHAR(120) NOT NULL,
  notice_date DATE NOT NULL,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  category ENUM('Academic', 'Event', 'Administrative', 'Athletics') NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  audience ENUM('All', 'Faculty', 'Students', 'Parents') NOT NULL DEFAULT 'All',
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  username VARCHAR(64) NOT NULL,
  role VARCHAR(32) NOT NULL,
  action VARCHAR(80) NOT NULL,
  detail VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;
