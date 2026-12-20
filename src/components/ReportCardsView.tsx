import { useMemo, useState } from 'react';
import { Printer, Save } from 'lucide-react';
import type { AppLanguage, ReportCardRemark, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { toEthiopianDate } from '../utils/i18n';
import {
  computeAttendanceRate,
  computeStudentClassAverage,
  DEFAULT_PASS_MARK,
  percentToLetter,
  percentToRemark,
  studentFullName,
} from '../utils/schoolMath';

interface ReportCardsViewProps {
  data: SchoolData;
  language: AppLanguage;
  onSaveRemark: (remark: ReportCardRemark) => void;
}

export function ReportCardsView({ data, language, onSaveRemark }: ReportCardsViewProps) {
  const [selectedStudentId, setSelectedStudentId] = useState(data.students[0]?.id ?? '');
  const term = data.settings.currentTerm;
  const gradingScale = data.settings.gradingScale;
  const passMark = data.settings.passMark ?? DEFAULT_PASS_MARK;

  const student = data.students.find((s) => s.id === selectedStudentId) ?? data.students[0];

  const existingRemark = (data.reportCardRemarks ?? []).find(
    (r) => r.studentId === student?.id && r.term === term
  );
  const [teacherComment, setTeacherComment] = useState(existingRemark?.teacherComment ?? '');
  const [principalRemark, setPrincipalRemark] = useState(existingRemark?.principalRemark ?? '');
  const [savedMsg, setSavedMsg] = useState('');

  const handleSelectStudent = (id: string) => {
    setSelectedStudentId(id);
    const rm = (data.reportCardRemarks ?? []).find((r) => r.studentId === id && r.term === term);
    setTeacherComment(rm?.teacherComment ?? '');
    setPrincipalRemark(rm?.principalRemark ?? '');
    setSavedMsg('');
  };

  const reportStats = useMemo(() => {
    if (!student) return null;
    const studentClasses = data.classes.filter((c) => c.studentIds.includes(student.id));
    const rows = studentClasses.map((cls) => {
      const asgs = data.assignments.filter((a) => a.classId === cls.id);
      const avg = computeStudentClassAverage(student.id, asgs, data.grades);
      const quizAvg = (() => {
        const qs = asgs.filter((a) => a.category === 'Quiz' || a.category === 'Homework');
        return qs.length > 0 ? computeStudentClassAverage(student.id, qs, data.grades) : null;
      })();
      const midAvg = (() => {
        const ms = asgs.filter((a) => a.category === 'Midterm' || a.category === 'Lab' || a.category === 'Project');
        return ms.length > 0 ? computeStudentClassAverage(student.id, ms, data.grades) : null;
      })();
      const finalAvg = (() => {
        const fs = asgs.filter((a) => a.category === 'Final' || a.category === 'Practical');
        return fs.length > 0 ? computeStudentClassAverage(student.id, fs, data.grades) : null;
      })();
      return {
        classId: cls.id,
        courseCode: cls.courseCode,
        name: cls.name,
        credits: cls.credits,
        quizAvg,
        midAvg,
        finalAvg,
        total: avg,
        letter: percentToLetter(avg, gradingScale),
        remark: percentToRemark(avg, gradingScale),
      };
    });

    const validTotals = rows.map((r) => r.total).filter((v): v is number => v !== null);
    const overallSum = validTotals.reduce((a, b) => a + b, 0);
    const overallAvg =
      validTotals.length > 0 ? Math.round((overallSum / validTotals.length) * 10) / 10 : null;

    // Class rank among peers in same grade
    const peers = data.students.filter((s) => s.grade === student.grade);
    const peerScores = peers
      .map((p) => {
        const pClasses = data.classes.filter((c) => c.studentIds.includes(p.id));
        const avgs = pClasses
          .map((c) =>
            computeStudentClassAverage(
              p.id,
              data.assignments.filter((a) => a.classId === c.id),
              data.grades
            )
          )
          .filter((v): v is number => v !== null);
        return {
          id: p.id,
          avg: avgs.length > 0 ? avgs.reduce((a, b) => a + b, 0) / avgs.length : -1,
        };
      })
      .sort((a, b) => b.avg - a.avg);
    const rankIndex = peerScores.findIndex((p) => p.id === student.id);
    const rank = rankIndex >= 0 ? rankIndex + 1 : null;

    const studentAtt = data.attendance.filter((r) => r.studentId === student.id);
    const attRate = computeAttendanceRate(studentAtt);

    return {
      rows,
      overallSum: Math.round(overallSum * 10) / 10,
      overallAvg,
      overallLetter: percentToLetter(overallAvg, gradingScale),
      passed: overallAvg !== null ? overallAvg >= passMark : null,
      rank,
      totalPeers: peers.length,
      attRate,
    };
  }, [student, data, gradingScale, passMark]);

  const handleSaveRemarks = () => {
    if (!student) return;
    onSaveRemark({
      studentId: student.id,
      term,
      teacherComment: teacherComment.trim(),
      principalRemark: principalRemark.trim(),
      updatedAt: getTodayISO(),
    });
    setSavedMsg('Comments saved to report card.');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  if (!student || !reportStats) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-lg text-sm text-slate-500">
        Register students first to generate report cards.
      </div>
    );
  }

  const ethToday = toEthiopianDate(getTodayISO(), language);

  return (
    <div className="space-y-6">
      {/* Controls bar (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Report Cards</h1>
          <p className="mt-1 text-sm text-slate-500">
            Official printable student report cards using your configured grading scale (Pass mark:{' '}
            {passMark}%).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={student.id}
            onChange={(e) => handleSelectStudent(e.target.value)}
            aria-label="Select student"
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-800"
          >
            {data.students.map((s) => (
              <option key={s.id} value={s.id}>
                {studentFullName(s)} ({s.studentCode} · Gr {s.grade}{s.section})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Download PDF</span>
          </button>
        </div>
      </div>

      {/* Printable Official Report Card Sheet */}
      <article className="print-sheet bg-white border border-slate-200 rounded-lg p-6 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-navy-800">
          <div className="flex items-center gap-3.5">
            <svg width="44" height="44" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect width="28" height="28" rx="6" fill="#1e3a5f" />
              <path
                d="M7 19.5V9.5L14 14.5L21 9.5V19.5"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {data.settings.schoolName}
              </h2>
              <p className="text-xs text-slate-600">
                {data.settings.region ? `${data.settings.region} · ` : ''}
                {data.settings.district}
              </p>
              <p className="text-xs text-slate-500">
                {data.settings.officePhone} · {data.settings.officeEmail}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 space-y-0.5">
            <p className="text-sm font-semibold text-navy-800 uppercase tracking-wide">
              Official Student Report Card
            </p>
            <p>
              Academic Year: {data.settings.academicYear} ({data.settings.ethiopianAcademicYear || '2019 E.C.'})
            </p>
            <p>Term: {term}</p>
            <p>Issued: {getTodayISO()} · {ethToday.formatted}</p>
          </div>
        </div>

        {/* Student Details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm bg-slate-50/70 p-4 rounded-md border border-slate-200">
          <div>
            <p className="text-xs text-slate-500">Student Name</p>
            <p className="font-semibold text-slate-900 mt-0.5">{studentFullName(student)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Student ID</p>
            <p className="font-mono font-medium text-slate-900 mt-0.5">{student.studentCode}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Grade & Section</p>
            <p className="font-medium text-slate-900 mt-0.5">
              Grade {student.grade} · Section {student.section}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Grade Rank / Attendance</p>
            <p className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
              {reportStats.rank ? `${reportStats.rank} / ${reportStats.totalPeers}` : '—'} ·{' '}
              {reportStats.attRate !== null ? `${reportStats.attRate}%` : '—'}
            </p>
          </div>
        </div>

        {/* Subject Scores Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm border border-slate-200">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-left text-xs font-medium text-slate-600">
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Subject / Course</th>
                <th className="px-3 py-2.5 text-right">Quiz/CW</th>
                <th className="px-3 py-2.5 text-right">Mid/Lab</th>
                <th className="px-3 py-2.5 text-right">Final</th>
                <th className="px-3 py-2.5 text-right">Total %</th>
                <th className="px-3 py-2.5 text-center">Grade</th>
                <th className="px-4 py-2.5">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reportStats.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                    No enrolled subjects found for this student.
                  </td>
                </tr>
              ) : (
                reportStats.rows.map((r) => (
                  <tr key={r.classId}>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {r.courseCode}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {r.quizAvg !== null ? `${r.quizAvg}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {r.midAvg !== null ? `${r.midAvg}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {r.finalAvg !== null ? `${r.finalAvg}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {r.total !== null ? `${r.total}%` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono font-semibold text-navy-800">
                      {r.letter}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.remark}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t-2 border-slate-300 font-semibold">
                <td colSpan={5} className="px-4 py-2.5 text-right text-slate-700">
                  Total Marks Sum: {reportStats.overallSum} · Overall Average
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                  {reportStats.overallAvg !== null ? `${reportStats.overallAvg}%` : '—'}
                </td>
                <td className="px-3 py-2.5 text-center font-mono text-navy-800">
                  {reportStats.overallLetter}
                </td>
                <td
                  className={`px-4 py-2.5 ${
                    reportStats.passed === true
                      ? 'text-emerald-700'
                      : reportStats.passed === false
                        ? 'text-red-700'
                        : 'text-slate-500'
                  }`}
                >
                  {reportStats.passed === true
                    ? 'Promoted / Pass'
                    : reportStats.passed === false
                      ? 'Below Pass Mark'
                      : 'Pending'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Comments */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 border border-slate-200 rounded-md space-y-1.5">
            <p className="text-xs font-semibold text-slate-600 uppercase">
              Homeroom Teacher Comments
            </p>
            <p className="text-sm text-slate-800 min-h-[44px]">
              {teacherComment || 'No teacher comments recorded yet.'}
            </p>
          </div>
          <div className="p-4 border border-slate-200 rounded-md space-y-1.5">
            <p className="text-xs font-semibold text-slate-600 uppercase">
              Director / Principal Remarks
            </p>
            <p className="text-sm text-slate-800 min-h-[44px]">
              {principalRemark || 'No director remarks recorded yet.'}
            </p>
          </div>
        </div>

        {/* Signatures */}
        <div className="pt-8 grid grid-cols-3 gap-6 text-center text-xs text-slate-600">
          <div>
            <div className="border-t border-slate-400 pt-2">Homeroom Teacher Signature</div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2">
              Director ({data.settings.principalName})
            </div>
          </div>
          <div>
            <div className="border-t border-slate-400 pt-2">Parent / Guardian Signature</div>
          </div>
        </div>
      </article>

      {/* Edit Remarks Form (hidden on print) */}
      <section className="no-print bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Edit Report Card Remarks</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Teacher Comment</span>
            <textarea
              rows={3}
              value={teacherComment}
              onChange={(e) => setTeacherComment(e.target.value)}
              placeholder="Write student conduct and academic progress notes..."
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Director / Principal Remark</span>
            <textarea
              rows={3}
              value={principalRemark}
              onChange={(e) => setPrincipalRemark(e.target.value)}
              placeholder="e.g. Promoted to Grade 12 with distinction."
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-emerald-700">{savedMsg}</span>
          <button
            type="button"
            onClick={handleSaveRemarks}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
          >
            <Save className="w-4 h-4" />
            <span>Save Remarks</span>
          </button>
        </div>
      </section>
    </div>
  );
}
