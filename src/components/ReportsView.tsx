import { Download, Printer } from 'lucide-react';
import type { GradeLevel, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { formatMoney } from '../utils/i18n';
import {
  computeAttendanceRate,
  computeStudentClassAverage,
  DEFAULT_PASS_MARK,
  downloadCSV,
  percentToLetter,
  studentFullName,
} from '../utils/schoolMath';

interface ReportsViewProps {
  data: SchoolData;
}

export function ReportsView({ data }: ReportsViewProps) {
  const currency = data.settings.currency ?? 'ETB';
  const passMark = data.settings.passMark ?? DEFAULT_PASS_MARK;
  const gradingScale = data.settings.gradingScale;

  const billed = (data.fees ?? []).reduce((s, f) => s + f.amount, 0);
  const collected = (data.fees ?? []).reduce((s, f) => s + f.paidAmount, 0);
  const outstanding = Math.max(0, billed - collected);
  const collectedPct = billed > 0 ? Math.round((collected / billed) * 100) : 0;

  const gradeLevels: GradeLevel[] = [9, 10, 11, 12];
  const gradeCounts = gradeLevels.map((g) => ({
    grade: g,
    count: data.students.filter((s) => s.grade === g).length,
  }));
  const maxGrade = Math.max(1, ...gradeCounts.map((x) => x.count));

  const classPerformance = data.classes.map((cls) => {
    const asgs = data.assignments.filter((a) => a.classId === cls.id);
    const avgs = cls.studentIds
      .map((sid) => computeStudentClassAverage(sid, asgs, data.grades))
      .filter((v): v is number => v !== null);
    const avg = avgs.length > 0 ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : 0;
    return { code: cls.courseCode, name: cls.name, avg, count: cls.studentIds.length };
  });

  const exportStudents = () =>
    downloadCSV(
      `hsms-students-${getTodayISO()}.csv`,
      ['ID', 'Name', 'Grade', 'Section', 'Gender', 'Status', 'Guardian', 'Phone', 'Email', 'Address'],
      data.students.map((s) => [
        s.studentCode,
        studentFullName(s),
        s.grade,
        s.section,
        s.gender ?? '',
        s.status,
        s.guardianName,
        s.guardianPhone,
        s.email,
        s.address,
      ])
    );

  const exportTeachers = () =>
    downloadCSV(
      `hsms-teachers-${getTodayISO()}.csv`,
      ['Code', 'Name', 'Department', 'Title', 'Qualification', 'Email', 'Phone', 'Room', 'Hire Date'],
      data.teachers.map((t) => [
        t.employeeCode,
        `${t.firstName} ${t.lastName}`,
        t.department,
        t.title,
        t.qualification ?? '',
        t.email,
        t.phone,
        t.officeRoom,
        t.hireDate,
      ])
    );

  const exportAttendance = () =>
    downloadCSV(
      `hsms-attendance-${getTodayISO()}.csv`,
      ['Date', 'Student', 'Class', 'Status', 'Note'],
      data.attendance.map((r) => {
        const s = data.students.find((st) => st.id === r.studentId);
        const c = data.classes.find((cl) => cl.id === r.classId);
        return [
          r.date,
          s ? studentFullName(s) : r.studentId,
          c ? `${c.courseCode} ${c.name}` : r.classId,
          r.status,
          r.note ?? '',
        ];
      })
    );

  const exportPromotionAndGrades = () =>
    downloadCSV(
      `hsms-promotion-report-${getTodayISO()}.csv`,
      ['ID', 'Student', 'Grade', 'Section', 'Average %', 'Letter', 'Attendance %', 'Result'],
      data.students.map((s) => {
        const clsIds = data.classes.filter((c) => c.studentIds.includes(s.id));
        const avgs = clsIds
          .map((c) =>
            computeStudentClassAverage(
              s.id,
              data.assignments.filter((a) => a.classId === c.id),
              data.grades
            )
          )
          .filter((v): v is number => v !== null);
        const avg = avgs.length > 0 ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null;
        const att = computeAttendanceRate(data.attendance.filter((r) => r.studentId === s.id));
        return [
          s.studentCode,
          studentFullName(s),
          s.grade,
          s.section,
          avg !== null ? avg : '',
          percentToLetter(avg, gradingScale),
          att !== null ? att : '',
          avg === null ? 'Pending' : avg >= passMark ? 'Promoted' : 'Retained / Support',
        ];
      })
    );

  const exportFees = () =>
    downloadCSV(
      `hsms-financial-report-${getTodayISO()}.csv`,
      ['Receipt', 'Student', 'Title', 'Category', 'Method', `Amount (${currency})`, `Paid (${currency})`, `Balance (${currency})`, 'Due', 'Status'],
      (data.fees ?? []).map((f) => {
        const s = data.students.find((st) => st.id === f.studentId);
        return [
          f.receiptNo,
          s ? studentFullName(s) : 'Unknown',
          f.title,
          f.category,
          f.paymentMethod ?? '',
          f.amount.toFixed(2),
          f.paidAmount.toFixed(2),
          Math.max(0, f.amount - f.paidAmount).toFixed(2),
          f.dueDate,
          f.status,
        ];
      })
    );

  const exportLibrary = () =>
    downloadCSV(
      `hsms-library-report-${getTodayISO()}.csv`,
      ['ISBN', 'Title', 'Author', 'Category', 'Total', 'Available', 'Shelf'],
      (data.books ?? []).map((b) => [
        b.isbn,
        b.title,
        b.author,
        b.category,
        b.totalCopies,
        b.availableCopies,
        b.shelf,
      ])
    );

  const reportCards = [
    {
      title: 'Student Directory Report',
      desc: `${data.students.length} students across Grades 9–12 with guardian contacts.`,
      onDownload: exportStudents,
    },
    {
      title: 'Teacher Roster Report',
      desc: `${data.teachers.length} faculty members with qualifications and departments.`,
      onDownload: exportTeachers,
    },
    {
      title: 'Attendance Log Report',
      desc: `${data.attendance.length} recorded attendance marks by class and date.`,
      onDownload: exportAttendance,
    },
    {
      title: 'Grades & Promotion Report',
      desc: `Average scores, letter grades, and pass/fail status (pass mark ${passMark}%).`,
      onDownload: exportPromotionAndGrades,
    },
    {
      title: 'Financial & Payment Report',
      desc: `Billed ${formatMoney(billed, currency)} · Collected ${formatMoney(collected, currency)}.`,
      onDownload: exportFees,
    },
    {
      title: 'Library Inventory Report',
      desc: `${(data.books ?? []).length} catalog titles and availability counts.`,
      onDownload: exportLibrary,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live database analytics and Excel/CSV or PDF exports across every school module.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          <span>Print Summary PDF</span>
        </button>
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Enrollment by Grade</h2>
          <div className="space-y-3">
            {gradeCounts.map(({ grade, count }) => (
              <div key={grade} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">Grade {grade}</span>
                  <span className="font-mono text-slate-900 tabular-nums">{count}</span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-navy-800 rounded-sm"
                    style={{ width: `${Math.round((count / maxGrade) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Fee Collection Progress</h2>
          <div className="space-y-2">
            <p className="font-mono text-3xl font-medium text-emerald-700 tabular-nums">
              {collectedPct}%
            </p>
            <div className="h-3 bg-slate-100 rounded-sm overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-sm"
                style={{ width: `${collectedPct}%` }}
              />
            </div>
          </div>
          <div className="space-y-1.5 text-sm pt-2 border-t border-slate-100">
            <div className="flex justify-between">
              <span className="text-slate-500">Collected</span>
              <span className="font-mono text-emerald-700 tabular-nums">
                {formatMoney(collected, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Outstanding</span>
              <span className="font-mono text-amber-700 tabular-nums">
                {formatMoney(outstanding, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Billed</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {formatMoney(billed, currency)}
              </span>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Class Performance Averages</h2>
          <div className="space-y-3">
            {classPerformance.map((cp) => (
              <div key={cp.code} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 truncate pr-2">{cp.name}</span>
                  <span className="font-mono text-slate-900 tabular-nums">{cp.avg}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className={`h-full rounded-sm ${cp.avg >= passMark ? 'bg-navy-700' : 'bg-red-600'}`}
                    style={{ width: `${Math.min(100, cp.avg)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Export Cards */}
      <section className="no-print bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Exportable Reports (Excel / CSV)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            UTF-8 formatted spreadsheets open cleanly in Microsoft Excel and Google Sheets.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {reportCards.map((rc) => (
            <div key={rc.title} className="p-5 flex flex-col justify-between gap-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{rc.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{rc.desc}</p>
              </div>
              <button
                type="button"
                onClick={rc.onDownload}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy-800 bg-navy-50 hover:bg-navy-100 rounded-md transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
