import { useState } from 'react';
import { ArrowRight, Pin } from 'lucide-react';
import type { AppLanguage, GradeLevel, NavSection, SchoolData } from '../types';
import { CAMPUS_BANNER_URL, getTodayISO } from '../data/seedData';
import { formatMoney, toEthiopianDate, UI_TEXT } from '../utils/i18n';
import {
  computeAttendanceRate,
  computeStudentClassAverage,
  formatShortDate,
} from '../utils/schoolMath';

interface OverviewViewProps {
  data: SchoolData;
  language: AppLanguage;
  onNavigate: (section: NavSection) => void;
  onOpenAttendance: () => void;
}

export function OverviewView({
  data,
  language,
  onNavigate,
  onOpenAttendance,
}: OverviewViewProps) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const t = UI_TEXT[language];
  const currency = data.settings.currency ?? 'ETB';
  const ethDate = toEthiopianDate(getTodayISO(), language);

  const activeStudents = data.students.filter((s) => s.status === 'Active').length;
  const totalStudents = data.students.length;
  const totalTeachers = data.teachers.length;
  const totalClasses = data.classes.length;
  const totalSubjects = (data.subjects ?? []).length;
  const attendanceRate = computeAttendanceRate(data.attendance);

  const billedFees = (data.fees ?? []).reduce((s, f) => s + f.amount, 0);
  const collectedFees = (data.fees ?? []).reduce((s, f) => s + f.paidAmount, 0);
  const outstandingFees = Math.max(0, billedFees - collectedFees);
  const overdueBooks = (data.bookLoans ?? []).filter(
    (l) => l.status === 'Borrowed' && l.dueDate < getTodayISO()
  ).length;

  // Average score across all classes
  const classAverages = data.classes.map((cls) => {
    const clsAssignments = data.assignments.filter((a) => a.classId === cls.id);
    const stuAvgs = cls.studentIds
      .map((sid) => computeStudentClassAverage(sid, clsAssignments, data.grades))
      .filter((v): v is number => v !== null);
    const mean =
      stuAvgs.length > 0
        ? Math.round((stuAvgs.reduce((a, b) => a + b, 0) / stuAvgs.length) * 10) / 10
        : null;
    const teacher = data.teachers.find((tr) => tr.id === cls.teacherId);
    return {
      id: cls.id,
      code: cls.courseCode,
      name: cls.name,
      teacher: teacher ? `${teacher.firstName} ${teacher.lastName}` : 'Unassigned',
      avg: mean,
      enrolled: cls.studentIds.length,
    };
  });

  const overallGradeAvg = (() => {
    const valid = classAverages.map((c) => c.avg).filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
  })();

  const gradeLevels: GradeLevel[] = [9, 10, 11, 12];
  const gradeCounts = gradeLevels.map((g) => ({
    grade: g,
    count: data.students.filter((s) => s.grade === g).length,
  }));
  const maxGradeCount = Math.max(1, ...gradeCounts.map((g) => g.count));

  // Attendance breakdown counts
  const presentCount = data.attendance.filter((r) => r.status === 'Present').length;
  const lateCount = data.attendance.filter((r) => r.status === 'Late').length;
  const excusedCount = data.attendance.filter((r) => r.status === 'Excused').length;
  const absentCount = data.attendance.filter((r) => r.status === 'Absent').length;
  const totalAttendance = Math.max(1, data.attendance.length);

  const sortedAnnouncements = [...data.announcements]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date))
    .slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Campus Hero Split */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-sm text-slate-500">
              {data.settings.region ? `${data.settings.region} · ` : ''}
              {data.settings.district} · {data.settings.currentTerm}{' '}
              {data.settings.academicYear} ({data.settings.ethiopianAcademicYear || '2019 E.C.'})
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {data.settings.schoolName}
            </h1>
            <p className="mt-2 text-[15px] text-slate-600 max-w-xl leading-relaxed">
              {ethDate.formatted} · Manage student records, subjects, timetables, attendance, report cards, library books, and school fees in {currency}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenAttendance}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-navy-800 hover:bg-navy-700 rounded-md transition-colors whitespace-nowrap"
            >
              <span>{t.takeAttendance}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report-cards')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <span>Report Cards</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <span>Reports</span>
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-0 bg-slate-100">
          {!bannerFailed ? (
            <img
              src={CAMPUS_BANNER_URL}
              alt={`${data.settings.schoolName} campus courtyard`}
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full min-h-[200px] bg-gradient-to-br from-navy-800 to-navy-950 flex items-center justify-center p-6 text-center">
              <span className="font-display text-xl font-semibold text-white/90">
                {data.settings.schoolName}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-sm text-slate-500">{t.totalStudents}</p>
          <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {totalStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeStudents} active · {totalStudents - activeStudents} review/transfer
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">{t.totalTeachers}</p>
          <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {totalTeachers}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {totalClasses} classes · {totalSubjects} subjects
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">{t.attendanceRate}</p>
          <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {attendanceRate !== null ? `${attendanceRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {data.attendance.length} logged marks · {overdueBooks} overdue books
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">{t.schoolAverage}</p>
          <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {overallGradeAvg !== null ? `${overallGradeAvg}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {data.assignments.length} graded assessments
          </p>
        </div>
      </section>

      {/* Financial Snapshot Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">{t.collectedFees}</p>
          <p className="mt-1 font-mono text-xl font-medium text-emerald-700 tabular-nums">
            {formatMoney(collectedFees, currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">{t.outstandingFees}</p>
          <p className="mt-1 font-mono text-xl font-medium text-amber-700 tabular-nums">
            {formatMoney(outstandingFees, currency)}
          </p>
        </div>
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Total Subjects</p>
            <p className="mt-1 font-mono text-xl font-medium text-slate-900 tabular-nums">
              {totalSubjects}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('fees')}
            className="text-xs font-medium text-navy-800 hover:underline whitespace-nowrap"
          >
            Manage Fees →
          </button>
        </div>
      </section>

      {/* Main Split: Class Performance & Right Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Course Summary Table */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">Active Courses</h2>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-sm font-medium text-navy-800 hover:underline whitespace-nowrap"
            >
              View all classes
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Course</th>
                  <th className="px-4 py-3">Instructor</th>
                  <th className="px-4 py-3 text-right">Students</th>
                  <th className="px-6 py-3 text-right">Average</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classAverages.map((cls) => (
                  <tr
                    key={cls.id}
                    onClick={() => onNavigate('gradebook')}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-3">
                      <p className="font-medium text-slate-900">{cls.name}</p>
                      <p className="text-xs font-mono text-slate-500">{cls.code}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{cls.teacher}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {cls.enrolled}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {cls.avg !== null ? `${cls.avg}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Stack */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-base font-semibold text-slate-900">Enrollment by Grade Level</h2>
            <div className="mt-5 space-y-3.5">
              {gradeCounts.map(({ grade, count }) => {
                const pct = Math.round((count / maxGradeCount) * 100);
                return (
                  <div key={grade} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-700">Grade {grade}</span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {count} {count === 1 ? 'student' : 'students'}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
                      <div className="h-full bg-navy-800 rounded-sm" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-base font-semibold text-slate-900">Attendance Breakdown</h2>
            <div className="mt-4 h-3 w-full bg-slate-100 rounded-sm overflow-hidden flex">
              <div
                className="bg-emerald-600 h-full"
                style={{ width: `${(presentCount / totalAttendance) * 100}%` }}
              />
              <div
                className="bg-amber-500 h-full"
                style={{ width: `${(lateCount / totalAttendance) * 100}%` }}
              />
              <div
                className="bg-slate-400 h-full"
                style={{ width: `${(excusedCount / totalAttendance) * 100}%` }}
              />
              <div
                className="bg-red-600 h-full"
                style={{ width: `${(absentCount / totalAttendance) * 100}%` }}
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Present</span>
                <span className="font-mono text-emerald-700 font-medium tabular-nums">
                  {presentCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Late</span>
                <span className="font-mono text-amber-700 font-medium tabular-nums">
                  {lateCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Excused</span>
                <span className="font-mono text-slate-700 font-medium tabular-nums">
                  {excusedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Absent</span>
                <span className="font-mono text-red-700 font-medium tabular-nums">
                  {absentCount}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Announcements Preview */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">Recent Announcements</h2>
          <button
            type="button"
            onClick={() => onNavigate('announcements')}
            className="text-sm font-medium text-navy-800 hover:underline whitespace-nowrap"
          >
            Manage notices
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {sortedAnnouncements.map((item) => (
            <article key={item.id} className="px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  {item.pinned && (
                    <Pin className="w-3.5 h-3.5 text-navy-800 shrink-0" aria-label="Pinned" />
                  )}
                  <span>{item.title}</span>
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {item.audience} · {item.category} · {formatShortDate(item.date)}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed max-w-4xl">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
