export type NavSection =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'classes'
  | 'subjects'
  | 'timetable'
  | 'attendance'
  | 'gradebook'
  | 'report-cards'
  | 'library'
  | 'fees'
  | 'reports'
  | 'announcements'
  | 'settings';

export type GradeLevel = 9 | 10 | 11 | 12;

export type StudentStatus = 'Active' | 'Probation' | 'Transferred' | 'Withdrawn' | 'Inactive';

export type AttendanceStatus = 'Present' | 'Late' | 'Absent' | 'Excused';

export type AnnouncementAudience = 'All' | 'Faculty' | 'Students' | 'Parents';

export type AppLanguage = 'en' | 'am';

export type AppTheme = 'light' | 'dark';

export interface GradingRule {
  letter: string;
  minScore: number;
  gpaPoints: number;
  remark: string;
}

export type StudentStream = 'General' | 'Natural Science' | 'Social Science';

export interface Student {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  grade: GradeLevel;
  stream?: StudentStream;
  section: string;
  status: StudentStatus;
  gender?: 'Male' | 'Female';
  dateOfBirth?: string; // YYYY-MM-DD
  photoUrl?: string;
  enrolledDate: string;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  country?: string;
  region?: string;
  zone?: string;
  woreda?: string;
  kebele?: string;
  address: string;
  notes?: string;
}

export interface Teacher {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  department: string;
  title: string;
  qualification?: string;
  officeRoom: string;
  hireDate: string;
  avatarUrl?: string;
}

export interface CourseClass {
  id: string;
  courseCode: string;
  name: string;
  department: string;
  gradeLevel: GradeLevel | 'Mixed';
  period: string;
  scheduleDays: string;
  room: string;
  teacherId: string;
  studentIds: string[];
  credits: number;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: string;
  gradeLevel: GradeLevel | 'All';
  creditHours: number;
  teacherId: string;
}

export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';

export interface TimetableSlot {
  id: string;
  day: Weekday;
  period: string; // e.g. 'Period 1'
  timeRange: string; // e.g. '08:15–09:00'
  classId: string;
  subjectId: string;
  teacherId: string;
  room: string;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  classId: string;
  studentId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface Assignment {
  id: string;
  classId: string;
  title: string;
  category: 'Homework' | 'Quiz' | 'Lab' | 'Midterm' | 'Project' | 'Final' | 'Practical';
  maxPoints: number;
  weight: number; // percentage weight within class
  dueDate: string; // YYYY-MM-DD
}

export interface GradeEntry {
  assignmentId: string;
  studentId: string;
  score: number | null;
}

export interface ReportCardRemark {
  studentId: string;
  term: string;
  teacherComment: string;
  principalRemark: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  author: string;
  date: string; // YYYY-MM-DD
  pinned: boolean;
  category: 'Academic' | 'Event' | 'Administrative' | 'Athletics';
}

export type UserRole =
  | 'admin'
  | 'director'
  | 'registrar'
  | 'teacher'
  | 'accountant'
  | 'student'
  | 'parent'
  | 'staff';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  email?: string;
  phone?: string;
  gradeLevel?: GradeLevel;
  stream?: StudentStream;
  classSection?: string;
  country?: string;
  region?: string;
  zone?: string;
  woreda?: string;
  kebele?: string;
  photoUrl?: string;
  linkedEntityId?: string;
  createdAt: string;
}

export interface SchoolSettings {
  schoolName: string;
  district: string;
  region?: string;
  city?: string;
  academicYear: string;
  ethiopianAcademicYear?: string;
  currentTerm: string;
  currency?: 'ETB' | 'USD';
  passMark?: number;
  gradingScale?: GradingRule[];
  principalName: string;
  officeEmail: string;
  officePhone: string;
  telegramHandle: string;
  address: string;
}

export interface Book {
  id: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  shelf: string;
}

export interface BookLoan {
  id: string;
  bookId: string;
  borrowerName: string;
  borrowerType: 'Student' | 'Teacher';
  borrowerId?: string;
  borrowedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  returnedDate?: string; // YYYY-MM-DD
  status: 'Borrowed' | 'Returned';
}

export type FeeStatus = 'Paid' | 'Partial' | 'Pending' | 'Overdue';

export interface FeeRecord {
  id: string;
  receiptNo: string;
  studentId: string;
  title: string;
  category: 'Tuition' | 'Library' | 'Lab' | 'Exam' | 'Transport' | 'Activity';
  amount: number;
  paidAmount: number;
  dueDate: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
  paymentMethod?: 'Cash' | 'Telebirr' | 'CBE Birr' | 'Bank Transfer' | 'Cheque';
  status: FeeStatus;
  note?: string;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  username: string;
  role: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface SchoolData {
  settings: SchoolSettings;
  students: Student[];
  teachers: Teacher[];
  classes: CourseClass[];
  subjects: Subject[];
  timetables: TimetableSlot[];
  attendance: AttendanceRecord[];
  assignments: Assignment[];
  grades: GradeEntry[];
  reportCardRemarks: ReportCardRemark[];
  announcements: Announcement[];
  books: Book[];
  bookLoans: BookLoan[];
  fees: FeeRecord[];
}
