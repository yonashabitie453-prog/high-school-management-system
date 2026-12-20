import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import type { Assignment, SchoolData } from '../types';
import {
  computeStudentClassAverage,
  downloadCSV,
  nextId,
  percentToLetter,
  studentFullName,
} from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface GradebookViewProps {
  data: SchoolData;
  onAddAssignment: (assignment: Assignment) => void;
  onDeleteAssignment: (assignmentId: string) => void;
  onUpdateGrade: (assignmentId: string, studentId: string, score: number | null) => void;
}

const CATEGORIES: Assignment['category'][] = [
  'Homework',
  'Quiz',
  'Lab',
  'Practical',
  'Project',
  'Midterm',
  'Final',
];

export function GradebookView({
  data,
  onAddAssignment,
  onDeleteAssignment,
  onUpdateGrade,
}: GradebookViewProps) {
  const [selectedClassId, setSelectedClassId] = useState(data.classes[0]?.id ?? '');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<Assignment['category']>('Quiz');
  const [newMaxPoints, setNewMaxPoints] = useState(100);
  const [newWeight, setNewWeight] = useState(20);
  const [newDueDate, setNewDueDate] = useState(new Date().toISOString().slice(0, 10));

  const gradingScale = data.settings.gradingScale;
  const activeClass =
    data.classes.find((c) => c.id === selectedClassId) ?? data.classes[0] ?? null;

  const assignments = useMemo(
    () =>
      activeClass
        ? data.assignments
            .filter((a) => a.classId === activeClass.id)
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        : [],
    [data.assignments, activeClass]
  );

  const rosterStudents = useMemo(() => {
    if (!activeClass) return [];
    return activeClass.studentIds
      .map((id) => data.students.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [activeClass, data.students]);

  const gradeMap = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const g of data.grades) {
      map.set(`${g.assignmentId}::${g.studentId}`, g.score);
    }
    return map;
  }, [data.grades]);

  const assignmentAverages = useMemo(() => {
    return assignments.map((asg) => {
      const scores = rosterStudents
        .map((s) => gradeMap.get(`${asg.id}::${s.id}`))
        .filter((v): v is number => v !== undefined && v !== null);
      if (scores.length === 0) return null;
      return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
    });
  }, [assignments, rosterStudents, gradeMap]);

  const studentAverages = useMemo(() => {
    return rosterStudents.map((s) =>
      computeStudentClassAverage(s.id, assignments, data.grades)
    );
  }, [rosterStudents, assignments, data.grades]);

  const classOverallAvg = useMemo(() => {
    const valid = studentAverages.filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
  }, [studentAverages]);

  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !newTitle.trim()) return;
    onAddAssignment({
      id: nextId('asg'),
      classId: activeClass.id,
      title: newTitle.trim(),
      category: newCategory,
      maxPoints: Math.max(1, Number(newMaxPoints) || 100),
      weight: Math.max(1, Number(newWeight) || 10),
      dueDate: newDueDate,
    });
    setNewTitle('');
    setNewCategory('Quiz');
    setNewMaxPoints(100);
    setNewWeight(20);
    setAddModalOpen(false);
  };

  const handleExportCSV = () => {
    if (!activeClass) return;
    const headers = [
      'Student ID',
      'Student Name',
      ...assignments.map((a) => `${a.title} (/${a.maxPoints})`),
      'Weighted Avg %',
      'Letter Grade',
    ];
    const rows = rosterStudents.map((s, idx) => {
      const avg = studentAverages[idx];
      return [
        s.studentCode,
        studentFullName(s),
        ...assignments.map((a) => {
          const val = gradeMap.get(`${a.id}::${s.id}`);
          return val !== undefined && val !== null ? val : '';
        }),
        avg !== null ? avg : '',
        percentToLetter(avg, gradingScale),
      ];
    });
    downloadCSV(`gradebook-${activeClass.courseCode}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Gradebook
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Edit scores inline. Weighted averages and letter grades update immediately.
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
            onClick={() => setAddModalOpen(true)}
            disabled={!activeClass}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Assignment</span>
          </button>
        </div>
      </div>

      {/* Selector & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="text-sm flex items-center gap-2">
          <span className="font-medium text-slate-600 whitespace-nowrap">Course</span>
          <select
            value={activeClass?.id ?? ''}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 min-w-[260px]"
          >
            {data.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </label>

        {activeClass && (
          <p className="text-sm text-slate-600 tabular-nums">
            {rosterStudents.length} students · {assignments.length} assignments · Class avg{' '}
            <span className="font-mono font-semibold text-slate-900">
              {classOverallAvg !== null ? `${classOverallAvg}%` : '—'}
            </span>
          </p>
        )}
      </div>

      {/* Spreadsheet Grade Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {!activeClass || rosterStudents.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Enroll students in this class from the Classes view to enter grades.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3 min-w-[210px] sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                    Student
                  </th>
                  {assignments.map((asg) => (
                    <th key={asg.id} className="px-3 py-3 min-w-[140px] border-r border-slate-100">
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate" title={asg.title}>
                            {asg.title}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                            {asg.category} · /{asg.maxPoints} · {asg.weight}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(asg)}
                          aria-label={`Delete ${asg.title}`}
                          className="p-1 text-slate-300 hover:text-red-600 rounded shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right min-w-[100px]">Weighted</th>
                  <th className="px-5 py-3 text-right min-w-[70px]">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rosterStudents.map((s, sIdx) => {
                  const avg = studentAverages[sIdx];
                  const letter = percentToLetter(avg, gradingScale);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-2.5 sticky left-0 bg-white border-r border-slate-200">
                        <p className="font-medium text-slate-900 truncate">
                          {studentFullName(s)}
                        </p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          {s.studentCode}
                        </p>
                      </td>
                      {assignments.map((asg) => {
                        const raw = gradeMap.get(`${asg.id}::${s.id}`);
                        return (
                          <td key={asg.id} className="px-3 py-2 border-r border-slate-100">
                            <input
                              type="number"
                              min={0}
                              max={asg.maxPoints}
                              step="0.5"
                              value={raw !== undefined && raw !== null ? raw : ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '') {
                                  onUpdateGrade(asg.id, s.id, null);
                                } else {
                                  const num = Math.max(0, Math.min(asg.maxPoints, Number(val)));
                                  onUpdateGrade(asg.id, s.id, Number.isNaN(num) ? null : num);
                                }
                              }}
                              aria-label={`${studentFullName(s)} score for ${asg.title}`}
                              placeholder="—"
                              className="w-20 px-2 py-1 text-right font-mono text-sm tabular-nums bg-white border border-slate-200 rounded hover:border-slate-300 focus:border-navy-800 focus:outline-none"
                            />
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {avg !== null ? `${avg}%` : '—'}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono font-semibold text-slate-800">
                        {letter}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                  <td className="px-5 py-3 sticky left-0 bg-slate-50 border-r border-slate-200">
                    Class Average
                  </td>
                  {assignmentAverages.map((avg, i) => (
                    <td
                      key={assignments[i].id}
                      className="px-3 py-3 font-mono text-slate-800 tabular-nums border-r border-slate-100"
                    >
                      {avg !== null ? `${avg} / ${assignments[i].maxPoints}` : '—'}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {classOverallAvg !== null ? `${classOverallAvg}%` : '—'}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-slate-900">
                    {percentToLetter(classOverallAvg, gradingScale)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Add Assignment Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Assignment"
        subtitle={activeClass ? `Adding column to ${activeClass.name}` : undefined}
        maxWidth="sm"
      >
        <form onSubmit={handleAddAssignment} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Title</span>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Chapter 6 Quiz"
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Category</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as Assignment['category'])}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Due Date</span>
              <input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Max Points</span>
              <input
                type="number"
                min="1"
                value={newMaxPoints}
                onChange={(e) => setNewMaxPoints(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Weight (%)</span>
              <input
                type="number"
                min="1"
                max="100"
                value={newWeight}
                onChange={(e) => setNewWeight(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
          </div>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              Add Assignment
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteAssignment(deleteTarget.id)}
        title="Delete Assignment"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.title}" and all entered student scores for it?`
            : ''
        }
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
