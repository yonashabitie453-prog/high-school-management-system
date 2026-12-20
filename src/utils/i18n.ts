import type { AppLanguage, NavSection, UserRole } from '../types';

export const ETHIOPIAN_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miyazya',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
];

export const ETHIOPIAN_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜ',
];

/**
 * Convert a Gregorian date (YYYY-MM-DD or Date) to an Ethiopian Calendar date string.
 * Uses the standard Julian Day Number conversion algorithm.
 */
export function toEthiopianDate(
  input: string | Date,
  lang: AppLanguage = 'en'
): { year: number; month: number; day: number; formatted: string } {
  const d =
    typeof input === 'string'
      ? (() => {
          const [y, m, day] = input.split('-').map(Number);
          return new Date(y, (m || 1) - 1, day || 1);
        })()
      : input;

  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();

  // Gregorian to JDN
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  // JDN to Ethiopian
  const era = 1723856; // Ethiopian epoch in JDN
  const r = (jdn - era) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear =
    4 * Math.floor((jdn - era) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const ethMonth = Math.floor(n / 30) + 1;
  const ethDay = (n % 30) + 1;

  const months = lang === 'am' ? ETHIOPIAN_MONTHS_AM : ETHIOPIAN_MONTHS_EN;
  const monthName = months[Math.min(Math.max(ethMonth - 1, 0), 12)];
  return {
    year: ethYear,
    month: ethMonth,
    day: ethDay,
    formatted: `${monthName} ${ethDay}, ${ethYear} ${lang === 'am' ? 'ዓ.ም' : 'E.C.'}`,
  };
}

export function formatMoney(amount: number, currency: 'ETB' | 'USD' = 'ETB'): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'USD' ? `$${formatted}` : `${formatted} ETB`;
}

export const NAV_LABELS: Record<AppLanguage, Record<NavSection, string>> = {
  en: {
    overview: 'Overview',
    students: 'Students',
    teachers: 'Teachers',
    classes: 'Classes',
    subjects: 'Subjects',
    timetable: 'Timetable',
    attendance: 'Attendance',
    gradebook: 'Gradebook',
    'report-cards': 'Report Cards',
    library: 'Library',
    fees: 'Fees',
    reports: 'Reports',
    announcements: 'Announcements',
    settings: 'Settings',
  },
  am: {
    overview: 'አጠቃላይ እይታ',
    students: 'ተማሪዎች',
    teachers: 'መምህራን',
    classes: 'ክፍሎች',
    subjects: 'ትምህርቶች',
    timetable: 'ሰንጠረዥ',
    attendance: 'መገኘት',
    gradebook: 'ውጤቶች',
    'report-cards': 'ሪፖርት ካርድ',
    library: 'ቤተ-መጽሐፍት',
    fees: 'ክፍያዎች',
    reports: 'ሪፖርቶች',
    announcements: 'ማስታወቂያዎች',
    settings: 'ቅንብሮች',
  },
};

export const UI_TEXT: Record<
  AppLanguage,
  {
    addStudent: string;
    signOut: string;
    takeAttendance: string;
    openGradebook: string;
    totalStudents: string;
    totalTeachers: string;
    totalSubjects: string;
    collectedFees: string;
    outstandingFees: string;
    attendanceRate: string;
    schoolAverage: string;
    lightMode: string;
    darkMode: string;
    search: string;
    exportCsv: string;
    printPdf: string;
    saveChanges: string;
    cancel: string;
    ethiopianDate: string;
    pass: string;
    fail: string;
  }
> = {
  en: {
    addStudent: 'Add Student',
    signOut: 'Sign Out',
    takeAttendance: 'Take Attendance',
    openGradebook: 'Open Gradebook',
    totalStudents: 'Total Students',
    totalTeachers: 'Teachers & Classes',
    totalSubjects: 'Total Subjects',
    collectedFees: 'Collected Fees',
    outstandingFees: 'Outstanding Fees',
    attendanceRate: 'Attendance Rate',
    schoolAverage: 'Grade Average',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    search: 'Search...',
    exportCsv: 'Export Excel/CSV',
    printPdf: 'Print / PDF',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    ethiopianDate: 'Ethiopian Date',
    pass: 'Promoted / Pass',
    fail: 'Needs Support / Fail',
  },
  am: {
    addStudent: 'ተማሪ ጨምር',
    signOut: 'ውጣ',
    takeAttendance: 'መገኘት መዝግብ',
    openGradebook: 'ውጤት ክፈት',
    totalStudents: 'ጠቅላላ ተማሪዎች',
    totalTeachers: 'መምህራን እና ክፍሎች',
    totalSubjects: 'ጠቅላላ ትምህርቶች',
    collectedFees: 'የተሰበሰበ ክፍያ',
    outstandingFees: 'ያልተከፈለ ክፍያ',
    attendanceRate: 'የመገኘት መጠን',
    schoolAverage: 'አማካይ ውጤት',
    lightMode: 'ብርሃን ገጽታ',
    darkMode: 'ጨለማ ገጽታ',
    search: 'ፈልግ...',
    exportCsv: 'ወደ Excel/CSV አውጣ',
    printPdf: 'አትም / PDF',
    saveChanges: 'ለውጦችን አስቀምጥ',
    cancel: 'ሰርዝ',
    ethiopianDate: 'የኢትዮጵያ ቀን',
    pass: 'አልፏል',
    fail: 'አላለፈም',
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Super Administrator',
  director: 'School Director',
  registrar: 'Registrar',
  teacher: 'Teacher',
  accountant: 'Accountant',
  student: 'Student',
  parent: 'Parent',
  staff: 'Staff',
};

export function getAllowedNavSections(role: UserRole): NavSection[] {
  switch (role) {
    case 'admin':
    case 'director':
      return [
        'overview',
        'students',
        'teachers',
        'classes',
        'subjects',
        'timetable',
        'attendance',
        'gradebook',
        'report-cards',
        'library',
        'fees',
        'reports',
        'announcements',
        'settings',
      ];
    case 'registrar':
      return [
        'overview',
        'students',
        'classes',
        'subjects',
        'timetable',
        'attendance',
        'report-cards',
        'reports',
        'announcements',
        'settings',
      ];
    case 'teacher':
    case 'staff':
      return [
        'overview',
        'students',
        'classes',
        'subjects',
        'timetable',
        'attendance',
        'gradebook',
        'report-cards',
        'library',
        'announcements',
        'settings',
      ];
    case 'accountant':
      return ['overview', 'students', 'fees', 'reports', 'announcements', 'settings'];
    default:
      return ['overview', 'announcements'];
  }
}
