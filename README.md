# Meridian High School Management System (HSMS)

A full-stack High School Management System tailored for **Ethiopian high schools** (Grades 9–12, Ethiopian Calendar conversion, ETB currency, English/Amharic UI toggle, configurable grading rules, printable PDF report cards & payment receipts).

## Features & Modules

- **Role-Based Access Control (7 Roles)**: Super Administrator, School Director, Registrar, Teacher, Accountant, Student, and Parent.
- **Dashboard (Overview)**: Live database KPIs — Total Students, Teachers & Classes, Total Subjects, Attendance Rate, Grade Average, Collected & Outstanding Fees (ETB), Overdue Library Books, Ethiopian Calendar Date, and Recent Announcements.
- **Student Management**: Registration, unique IDs, gender, date of birth, photo upload (PNG/JPEG/WebP), statuses (`Active`, `Probation`, `Transferred`, `Withdrawn`, `Inactive`), one-click grade promotion (9 → 12), guardian info, search/filter, CSV export.
- **Teacher Management**: Faculty profiles, codes, departments, contact info, office rooms, assignments.
- **Class & Section Management**: Grades 9–12, section rosters, assigned teachers, credits.
- **Subjects Management**: Subject registration, codes, grade level mapping, credit hours/week, lead teachers.
- **Weekly Timetable**: Mon–Fri × Periods 1–6 schedule grid with class/teacher filtering and **automatic room, teacher, and class conflict detection**.
- **Attendance Management**: Daily roll call (`Present`, `Late`, `Absent`, `Excused`), mark all present, historical summary.
- **Gradebook**: Quizzes, homework, labs, midterms, projects, practicals, and final exams with weighted averages using configurable grading rules.
- **Report Cards (Printable / PDF)**: Official report card with school crest, Gregorian & Ethiopian dates, subject totals/averages/letter grades/remarks, grade rank, pass/fail result, editable teacher & director remarks, and signature lines.
- **Library Management**: Book catalog (ISBN, author, category, shelf, copies), issue/return tracking, overdue book alerts.
- **Financial Management (Fees & Receipts)**: ETB/USD currency support, tuition/lab/exam/library invoices, payment methods (`Cash`, `Telebirr`, `CBE Birr`, `Bank Transfer`, `Cheque`), printable official payment receipts, and CSV export.
- **Reports & Analytics**: Visual enrollment, fee collection, and class performance charts plus UTF-8 Excel/CSV exports (opens English & Amharic cleanly) and PDF printing.
- **Localization & Theme**: English / Amharic (`አማርኛ`) toggle, Light / Dark mode toggle, Ethiopian date conversion (`E.C.`).
- **Settings, Security & Backups**: Editable school profile, region/city, Ethiopian academic year, currency, pass mark & grading bands, user accounts, security **Audit Logs**, and JSON backup/restore.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Backend**: Node.js, Express 4, `scrypt` password hashing, opaque Bearer session tokens
- **Database**: MySQL 8.0+ (`mysql2/promise` with parameterized queries) — automatically falls back to atomic server-side JSON storage (`./data/meridian_store.json`) when `MYSQL_*` env vars are not set.

## Setup & Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your MySQL connection values:
   ```env
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=your_password
   MYSQL_DATABASE=meridian_high_sms

   # Optional seed admin login:
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=ChangeMe123
   ```

3. **Create the MySQL database schema**:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
   The schema defines normalized tables with primary keys, foreign keys, and indexes: `roles`, `users`, `sessions`, `academic_years`, `school_settings`, `parents`, `teachers`, `students`, `sections`, `classes`, `subjects`, `teacher_subjects`, `enrollments`, `timetables`, `attendance`, `examinations`, `exam_results`, `report_cards`, `fee_structures`, `payments`, `books`, `book_borrowings`, `announcements`, `notifications`, and `audit_logs`.

4. **Start the application**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`. If no users exist yet, the first screen lets you create the Super Administrator account.

5. **Production build**:
   ```bash
   npm run build
   npm start
   ```

## REST API Overview

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/status` | Public | Portal setup status & school contact details |
| `POST` | `/api/auth/setup` | Public (first run) | Create initial Super Administrator |
| `POST` | `/api/auth/register` | Public | Register `student`, `parent`, or `teacher` |
| `POST` | `/api/auth/login` | Public | Sign in and obtain opaque session token |
| `POST` | `/api/auth/logout` | Bearer | Revoke session token |
| `GET` | `/api/auth/me` | Bearer | Current signed-in user |
| `GET` | `/api/users` | Admin | List user accounts |
| `POST` | `/api/users` | Admin | Create user account with any HSMS role |
| `DELETE` | `/api/users/:id` | Admin | Remove user account |
| `GET` | `/api/audit-logs` | Admin / Director | Recent security audit trail |
| `GET` | `/api/school-data` | Bearer | Load school data (filtered read-only for Student/Parent) |
| `PUT` | `/api/school-data` | Staff roles | Persist updated school data |
| `POST` | `/api/school-data/reset` | Admin | Reset sample development data |
