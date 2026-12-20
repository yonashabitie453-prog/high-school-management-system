import { useMemo, useState } from 'react';
import { CheckCheck, Download } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { downloadCSV, formatShortDate, studentFullName } from '../utils/schoolMath';
import { Avatar } from './ui/Avatar';

interface AttendanceViewProps {
  data: SchoolData;
  onSetAttendance: (
    date: string,
    classId: string,
    studentId: string,
    status: AttendanceStatus,
    note?: string
  ) => void;
  onMarkAllPresent: (date: string, classId: string) => void;
}

const STATUSES: AttendanceStatus[] = ['Present', 'Late', 'Excused', 'Absent'];

const ACTIVE_STATUS_CLASS: Record<AttendanceStatus, string> = {
  Present: 'bg-emerald-600 text-white border-emerald-600',
  Late: 'bg-amber-600 text-white border-amber-600',
  Excused: 'bg-slate-600 text-white border-slate-600',
  Absent: 'bg-red-600 text-white border-red-600',
};

export function AttendanceView({
  data,
  onSetAttendance,
  onMarkAllPresent,
}: AttendanceViewProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    data.classes[0]?.id ?? ''
  );
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());

  const activeClass =
    data.classes.find((c) => c.id === selectedClassId) ?? data.classes[0] ?? null;

  const rosterStudents = useMemo(() => {
    if (!activeClass) return [];
    return activeClass.studentIds
      .map((id) => data.students.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [activeClass, data.students]);

  const recordByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!activeClass) return map;
    for (const r of data.attendance) {
      if (r.classId === activeClass.id && r.date === selectedDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [data.attendance, activeClass, selectedDate]);

  const dailySummary = useMemo(() => {
    const counts = { Present: 0, Late: 0, Excused: 0, Absent: 0, Unmarked: 0 };
    for (const s of rosterStudents) {
      const rec = recordByStudent.get(s.id);
      if (!rec) counts.Unmarked += 1;
      else counts[rec.status] += 1;
    }
    return counts;
  }, [rosterStudents, recordByStudent]);

  // Recent logged dates for the selected class
  const recentDates = useMemo(() => {
    if (!activeClass) return [];
    const grouped = new Map<string, { present: number; late: number; absent: number; excused: number; total: number }>();
    for (const r of data.attendance) {
      if (r.classId !== activeClass.id) continue;
      const entry = grouped.get(r.date) ?? { present: 0, late: 0, absent: 0, excused: 0, total: 0 };
      entry.total += 1;
      if (r.status === 'Present') entry.present += 1;
      if (r.status === 'Late') entry.late += 1;
      if (r.status === 'Absent') entry.absent += 1;
      if (r.status === 'Excused') entry.excused += 1;
      grouped.set(r.date, entry);
    }
    return Array.from(grouped.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 7);
  }, [data.attendance, activeClass]);

  const handleExportCSV = () => {
    if (!activeClass) return;
    downloadCSV(
      `attendance-${activeClass.courseCode}-${selectedDate}.csv`,
      ['Date', 'Course', 'Student ID', 'Student Name', 'Status', 'Note'],
      rosterStudents.map((s) => {
        const rec = recordByStudent.get(s.id);
        return [
          selectedDate,
          activeClass.courseCode,
          s.studentCode,
          studentFullName(s),
          rec?.status ?? 'Unmarked',
          rec?.note ?? '',
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daily Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record roll call for each class and review recent attendance history.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!activeClass}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => activeClass && onMarkAllPresent(selectedDate, activeClass.id)}
            disabled={!activeClass || rosterStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 disabled:opacity-50 whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Mark All Present</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <label className="text-sm flex items-center gap-2">
          <span className="font-medium text-slate-600 whitespace-nowrap">Class</span>
          <select
            value={activeClass?.id ?? ''}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 min-w-[240px]"
          >
            {data.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm flex items-center gap-2">
          <span className="font-medium text-slate-600 whitespace-nowrap">Date</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md font-mono text-slate-900"
          />
        </label>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Present</p>
          <p className="mt-1 font-mono text-2xl font-medium text-emerald-700 tabular-nums">
            {dailySummary.Present}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Late</p>
          <p className="mt-1 font-mono text-2xl font-medium text-amber-700 tabular-nums">
            {dailySummary.Late}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Excused</p>
          <p className="mt-1 font-mono text-2xl font-medium text-slate-700 tabular-nums">
            {dailySummary.Excused}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Absent</p>
          <p className="mt-1 font-mono text-2xl font-medium text-red-700 tabular-nums">
            {dailySummary.Absent}
          </p>
        </div>
        <div className="p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-500">Unmarked</p>
          <p className="mt-1 font-mono text-2xl font-medium text-slate-500 tabular-nums">
            {dailySummary.Unmarked}
          </p>
        </div>
      </div>

      {/* Roll Call Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {!activeClass || rosterStudents.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No students enrolled in this class yet. Open Classes to enroll students.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rosterStudents.map((s) => {
                  const rec = recordByStudent.get(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <Avatar firstName={s.firstName} lastName={s.lastName} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {studentFullName(s)}
                            </p>
                            <p className="text-xs font-mono text-slate-500 tabular-nums">
                              {s.studentCode} · Grade {s.grade}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5" role="group" aria-label={`Attendance for ${studentFullName(s)}`}>
                          {STATUSES.map((status) => {
                            const active = rec?.status === status;
                            return (
                              <button
                                key={status}
                                type="button"
                                onClick={() =>
                                  onSetAttendance(
                                    selectedDate,
                                    activeClass.id,
                                    s.id,
                                    status,
                                    rec?.note
                                  )
                                }
                                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                                  active
                                    ? ACTIVE_STATUS_CLASS[status]
                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {status}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <input
                          type="text"
                          value={rec?.note ?? ''}
                          onChange={(e) =>
                            onSetAttendance(
                              selectedDate,
                              activeClass.id,
                              s.id,
                              rec?.status ?? 'Present',
                              e.target.value
                            )
                          }
                          placeholder="Optional note..."
                          className="w-full min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:border-navy-800 focus:outline-none bg-white"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Session History */}
      {activeClass && recentDates.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Sessions · {activeClass.name}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Present</th>
                  <th className="px-4 py-2.5 text-right">Late</th>
                  <th className="px-4 py-2.5 text-right">Excused</th>
                  <th className="px-4 py-2.5 text-right">Absent</th>
                  <th className="px-6 py-2.5 text-right">Attendance Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDates.map(([date, stats]) => {
                  const rate = Math.round(
                    ((stats.present + stats.late + stats.excused) / Math.max(1, stats.total)) * 100
                  );
                  return (
                    <tr
                      key={date}
                      onClick={() => setSelectedDate(date)}
                      className={`hover:bg-slate-50 cursor-pointer ${
                        date === selectedDate ? 'bg-navy-50/60' : ''
                      }`}
                    >
                      <td className="px-6 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {formatShortDate(date)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700 tabular-nums">
                        {stats.present}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-amber-700 tabular-nums">
                        {stats.late}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                        {stats.excused}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-red-700 tabular-nums">
                        {stats.absent}
                      </td>
                      <td className="px-6 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {rate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
