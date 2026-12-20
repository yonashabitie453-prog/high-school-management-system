import { LogOut, Mail, Pin, Send } from 'lucide-react';
import type { AuthUser, SchoolData } from '../types';
import { formatMoney } from '../utils/i18n';
import {
  computeAttendanceRate,
  computeStudentClassAverage,
  computeStudentGpa,
  formatShortDate,
  percentToLetter,
  studentFullName,
} from '../utils/schoolMath';
import { Avatar } from './ui/Avatar';

interface PortalViewProps {
  data: SchoolData;
  currentUser: AuthUser;
  onLogout: () => void;
}

const ATT_STYLE = {
  Present: 'text-emerald-700 font-medium',
  Late: 'text-amber-700 font-medium',
  Excused: 'text-slate-600 font-medium',
  Absent: 'text-red-700 font-medium',
};

export function PortalView({ data, currentUser, onLogout }: PortalViewProps) {
  const isParent = currentUser.role === 'parent';
  const student = data.students[0] ?? null;
  const safeTelegram = (data.settings.telegramHandle || '')
    .replace(/^@/, '')
    .replace(/[^a-zA-Z0-9_]/g, '');

  const enrolledClasses = data.classes;
  const currency = data.settings.currency ?? 'ETB';
  const gradingScale = data.settings.gradingScale;
  const gpa = student
    ? computeStudentGpa(
        student.id,
        enrolledClasses.map((c) => c.id),
        data.assignments,
        data.grades,
        gradingScale
      )
    : null;
  const attendanceRate = computeAttendanceRate(data.attendance);

  const recentAttendance = [...data.attendance]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);

  const notices = [...data.announcements].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date)
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Clean Single-Line Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#1e3a5f" />
            <path
              d="M7 19.5V9.5L14 14.5L21 9.5V19.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 truncate whitespace-nowrap">
            {data.settings.schoolName}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Welcome Header */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar
              firstName={student ? student.firstName : currentUser.displayName}
              lastName={student ? student.lastName : ''}
              src={student?.photoUrl || currentUser.photoUrl}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {isParent ? 'Parent Portal' : 'Student Portal'} · {data.settings.currentTerm}{' '}
                {data.settings.academicYear}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 truncate">
                {student
                  ? isParent
                    ? `${studentFullName(student)} (Child Record)`
                    : studentFullName(student)
                  : currentUser.displayName}
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                {student
                  ? `${student.studentCode} · Grade ${student.grade} · Section ${student.section} · ${student.status}`
                  : 'No student record is linked to this account yet. Contact the school administrator.'}
              </p>
            </div>
          </div>

          <div className="text-sm text-slate-500 sm:text-right shrink-0">
            <p className="font-medium text-slate-800">{currentUser.displayName}</p>
            <p className="font-mono text-xs">{currentUser.username}</p>
          </div>
        </section>

        {student && (
          <>
            {/* KPI Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-5">
                <p className="text-sm text-slate-500">Current GPA</p>
                <p className="mt-1.5 font-mono text-3xl font-medium text-slate-900 tabular-nums">
                  {gpa !== null ? gpa.toFixed(2) : '—'}
                </p>
              </div>
              <div className="p-5">
                <p className="text-sm text-slate-500">Attendance Rate</p>
                <p className="mt-1.5 font-mono text-3xl font-medium text-slate-900 tabular-nums">
                  {attendanceRate !== null ? `${attendanceRate}%` : '—'}
                </p>
              </div>
              <div className="p-5">
                <p className="text-sm text-slate-500">Enrolled Courses</p>
                <p className="mt-1.5 font-mono text-3xl font-medium text-slate-900 tabular-nums">
                  {enrolledClasses.length}
                </p>
              </div>
            </section>

            {/* Courses & Grades */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Courses & Grades
                </h2>
              </div>
              {enrolledClasses.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No enrolled courses yet.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {enrolledClasses.map((cls) => {
                    const clsAssignments = data.assignments
                      .filter((a) => a.classId === cls.id)
                      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
                    const avg = computeStudentClassAverage(
                      student.id,
                      clsAssignments,
                      data.grades
                    );
                    const teacher = data.teachers.find((t) => t.id === cls.teacherId);
                    return (
                      <div key={cls.id} className="p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <h3 className="text-base font-semibold text-slate-900">
                              {cls.name}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              <span className="font-mono">{cls.courseCode}</span> ·{' '}
                              {teacher ? `${teacher.firstName} ${teacher.lastName}` : 'TBA'} ·{' '}
                              {cls.period} · {cls.room}
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <span className="text-lg font-semibold text-slate-900">
                              {avg !== null ? `${avg}%` : '—'}
                            </span>
                            <span className="ml-2 text-sm text-slate-500">
                              {percentToLetter(avg, gradingScale)}
                            </span>
                          </div>
                        </div>

                        {clsAssignments.length > 0 && (
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                                  <th className="py-2 pr-4">Assignment</th>
                                  <th className="py-2 px-3">Category</th>
                                  <th className="py-2 px-3">Due Date</th>
                                  <th className="py-2 pl-3 text-right">Score</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {clsAssignments.map((asg) => {
                                  const g = data.grades.find(
                                    (entry) =>
                                      entry.assignmentId === asg.id &&
                                      entry.studentId === student.id
                                  );
                                  return (
                                    <tr key={asg.id}>
                                      <td className="py-2 pr-4 text-slate-900">
                                        {asg.title}
                                      </td>
                                      <td className="py-2 px-3 text-slate-600">
                                        {asg.category}
                                      </td>
                                      <td className="py-2 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                                        {formatShortDate(asg.dueDate)}
                                      </td>
                                      <td className="py-2 pl-3 text-right font-mono text-slate-900 tabular-nums">
                                        {g && g.score !== null
                                          ? `${g.score} / ${asg.maxPoints}`
                                          : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Attendance */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Attendance History
                </h2>
              </div>
              {recentAttendance.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No attendance marks recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                        <th className="px-6 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Course</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-6 py-2.5">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentAttendance.map((r) => {
                        const cls = enrolledClasses.find((c) => c.id === r.classId);
                        return (
                          <tr key={r.id}>
                            <td className="px-6 py-2.5 text-slate-900 whitespace-nowrap tabular-nums">
                              {formatShortDate(r.date)}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">
                              {cls ? cls.name : r.classId}
                            </td>
                            <td className={`px-4 py-2.5 ${ATT_STYLE[r.status]}`}>
                              {r.status}
                            </td>
                            <td className="px-6 py-2.5 text-slate-500">
                              {r.note || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            {/* Fees */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Fees & Balance
                </h2>
              </div>
              {(data.fees ?? []).length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No fee invoices issued.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                        <th className="px-6 py-2.5">Invoice</th>
                        <th className="px-4 py-2.5">Description</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                        <th className="px-4 py-2.5 text-right">Paid</th>
                        <th className="px-4 py-2.5">Due</th>
                        <th className="px-6 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data.fees ?? []).map((f) => (
                        <tr key={f.id}>
                          <td className="px-6 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {f.receiptNo}
                          </td>
                          <td className="px-4 py-2.5 text-slate-900">
                            {f.title} · <span className="text-slate-500">{f.category}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMoney(f.amount, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                            {formatMoney(f.paidAmount, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                            {formatShortDate(f.dueDate)}
                          </td>
                          <td className="px-6 py-2.5 font-medium text-slate-800">
                            {f.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Borrowed Library Books */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Borrowed Library Books
                </h2>
              </div>
              {(data.bookLoans ?? []).length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No books currently borrowed.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                        <th className="px-6 py-2.5">Book</th>
                        <th className="px-4 py-2.5">Borrowed</th>
                        <th className="px-4 py-2.5">Due Date</th>
                        <th className="px-6 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data.bookLoans ?? []).map((l) => {
                        const bk = (data.books ?? []).find((b) => b.id === l.bookId);
                        return (
                          <tr key={l.id}>
                            <td className="px-6 py-2.5 font-medium text-slate-900">
                              {bk ? bk.title : 'Library Book'}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                              {formatShortDate(l.borrowedDate)}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                              {formatShortDate(l.dueDate)}
                            </td>
                            <td className="px-6 py-2.5 font-medium text-slate-700">
                              {l.status}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* Announcements */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              School Announcements
            </h2>
          </div>
          {notices.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No announcements at this time.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notices.map((n) => (
                <article key={n.id} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      {n.pinned && <Pin className="w-3.5 h-3.5 text-navy-800 shrink-0" />}
                      <span>{n.title}</span>
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {n.category} · {formatShortDate(n.date)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{n.body}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-[1120px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>{data.settings.schoolName}</span>
          <div className="flex flex-wrap items-center gap-4">
            {data.settings.officeEmail && (
              <a
                href={`mailto:${data.settings.officeEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-navy-800"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{data.settings.officeEmail}</span>
              </a>
            )}
            {safeTelegram && (
              <a
                href={`https://t.me/${safeTelegram}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-navy-800"
              >
                <Send className="w-3.5 h-3.5" />
                <span>@{safeTelegram}</span>
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
