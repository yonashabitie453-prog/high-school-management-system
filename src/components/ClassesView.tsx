import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import type { CourseClass, GradeLevel, SchoolData } from '../types';
import { nextId, studentFullName } from '../utils/schoolMath';
import { Avatar } from './ui/Avatar';
import { ConfirmDialog, Drawer, Modal } from './ui/Modal';

interface ClassesViewProps {
  data: SchoolData;
  onAddClass: (cls: CourseClass) => void;
  onUpdateClass: (cls: CourseClass) => void;
  onDeleteClass: (classId: string) => void;
}

const DEPARTMENTS = [
  'Science',
  'Mathematics',
  'English',
  'History',
  'Computer Science',
  'Arts',
  'Languages',
  'Physical Education',
];

const EMPTY_CLASS = (defaultTeacherId: string): Omit<CourseClass, 'id'> => ({
  courseCode: '',
  name: '',
  department: 'Science',
  gradeLevel: 'Mixed',
  period: 'Period 1 · 08:15–09:10',
  scheduleDays: 'Mon, Wed, Fri',
  room: '',
  teacherId: defaultTeacherId,
  studentIds: [],
  credits: 1.0,
});

export function ClassesView({
  data,
  onAddClass,
  onUpdateClass,
  onDeleteClass,
}: ClassesViewProps) {
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editing, setEditing] = useState<CourseClass | null>(null);
  const [rosterClassId, setRosterClassId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CourseClass | null>(null);
  const [rosterQuery, setRosterQuery] = useState('');

  const [form, setForm] = useState<Omit<CourseClass, 'id'>>(
    EMPTY_CLASS(data.teachers[0]?.id ?? '')
  );
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.classes
      .filter((c) => {
        if (deptFilter !== 'all' && c.department !== deptFilter) return false;
        if (!q) return true;
        const teacher = data.teachers.find((t) => t.id === c.teacherId);
        return (
          c.name.toLowerCase().includes(q) ||
          c.courseCode.toLowerCase().includes(q) ||
          c.room.toLowerCase().includes(q) ||
          (teacher ? `${teacher.firstName} ${teacher.lastName}`.toLowerCase().includes(q) : false)
        );
      })
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [data.classes, data.teachers, query, deptFilter]);

  const rosterClass = rosterClassId
    ? data.classes.find((c) => c.id === rosterClassId) ?? null
    : null;

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_CLASS(data.teachers[0]?.id ?? ''));
    setFormError('');
    setIsAddOpen(true);
  };

  const openEdit = (cls: CourseClass) => {
    setIsAddOpen(false);
    setEditing(cls);
    const { id: _id, ...rest } = cls;
    void _id;
    setForm(rest);
    setFormError('');
  };

  const closeModal = () => {
    setIsAddOpen(false);
    setEditing(null);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.courseCode.trim() || !form.name.trim()) {
      setFormError('Course code and title are required.');
      return;
    }
    if (editing) {
      onUpdateClass({ id: editing.id, ...form, studentIds: editing.studentIds });
    } else {
      onAddClass({ id: nextId('cls'), ...form });
    }
    closeModal();
  };

  const toggleStudentInRoster = (cls: CourseClass, studentId: string) => {
    const exists = cls.studentIds.includes(studentId);
    const nextIds = exists
      ? cls.studentIds.filter((id) => id !== studentId)
      : [...cls.studentIds, studentId];
    onUpdateClass({ ...cls, studentIds: nextIds });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Classes & Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {filtered.length} of {data.classes.length} courses · {data.settings.currentTerm}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Class</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by course, code, room, or teacher..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          aria-label="Filter by department"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
        >
          <option value="all">All Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No courses match your filters</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md"
          >
            Create First Class
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Course</th>
                  <th className="px-4 py-3">Department / Grade</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Instructor</th>
                  <th className="px-4 py-3 text-right">Roster</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((cls) => {
                  const teacher = data.teachers.find((t) => t.id === cls.teacherId);
                  return (
                    <tr key={cls.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{cls.name}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {cls.courseCode} · {cls.credits.toFixed(1)} cr
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {cls.department} ·{' '}
                        {cls.gradeLevel === 'Mixed' ? 'Mixed' : `Grade ${cls.gradeLevel}`}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-slate-900 tabular-nums">{cls.period}</p>
                        <p className="text-xs text-slate-500">{cls.scheduleDays}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {cls.room || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                        {teacher ? `${teacher.firstName} ${teacher.lastName}` : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setRosterQuery('');
                            setRosterClassId(cls.id);
                          }}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:underline tabular-nums"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{cls.studentIds.length} students</span>
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(cls)}
                          aria-label={`Edit ${cls.name}`}
                          className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cls)}
                          aria-label={`Delete ${cls.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Class Modal */}
      <Modal
        open={isAddOpen || Boolean(editing)}
        onClose={closeModal}
        title={editing ? 'Edit Class' : 'Create New Class'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Course Code</span>
              <input
                type="text"
                value={form.courseCode}
                onChange={(e) => setForm({ ...form, courseCode: e.target.value.toUpperCase() })}
                placeholder="BIO-201"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-slate-700">Course Title</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Honors Biology"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Department</span>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Grade Level</span>
              <select
                value={String(form.gradeLevel)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gradeLevel:
                      e.target.value === 'Mixed'
                        ? 'Mixed'
                        : (Number(e.target.value) as GradeLevel),
                  })
                }
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="Mixed">Mixed Grades</option>
                <option value="9">Grade 9</option>
                <option value="10">Grade 10</option>
                <option value="11">Grade 11</option>
                <option value="12">Grade 12</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Credits</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="2"
                value={form.credits}
                onChange={(e) => setForm({ ...form, credits: Number(e.target.value) || 0.5 })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Period & Time</span>
              <input
                type="text"
                value={form.period}
                onChange={(e) => setForm({ ...form, period: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Meeting Days</span>
              <input
                type="text"
                value={form.scheduleDays}
                onChange={(e) => setForm({ ...form, scheduleDays: e.target.value })}
                placeholder="Mon, Wed, Fri"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Instructor</span>
              <select
                value={form.teacherId}
                onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Unassigned</option>
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.firstName} {t.lastName} ({t.department})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Room</span>
              <input
                type="text"
                value={form.room}
                onChange={(e) => setForm({ ...form, room: e.target.value })}
                placeholder="North Hall 210"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={closeModal}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              {editing ? 'Save Changes' : 'Create Class'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Roster Enrollment Drawer */}
      <Drawer
        open={Boolean(rosterClass)}
        onClose={() => setRosterClassId(null)}
        title={rosterClass ? `${rosterClass.name} Roster` : ''}
        subtitle={
          rosterClass
            ? `${rosterClass.courseCode} · ${rosterClass.studentIds.length} students enrolled`
            : undefined
        }
      >
        {rosterClass && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={rosterQuery}
                onChange={(e) => setRosterQuery(e.target.value)}
                placeholder="Search students to enroll or remove..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
              {data.students
                .filter((s) => {
                  const q = rosterQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    studentFullName(s).toLowerCase().includes(q) ||
                    s.studentCode.toLowerCase().includes(q)
                  );
                })
                .sort((a, b) => a.lastName.localeCompare(b.lastName))
                .map((student) => {
                  const enrolled = rosterClass.studentIds.includes(student.id);
                  return (
                    <div
                      key={student.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar firstName={student.firstName} lastName={student.lastName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {studentFullName(student)}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {student.studentCode} · Grade {student.grade}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleStudentInRoster(rosterClass, student.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          enrolled
                            ? 'text-red-700 bg-red-50 hover:bg-red-100'
                            : 'text-navy-800 bg-navy-50 hover:bg-navy-100'
                        }`}
                      >
                        {enrolled ? 'Remove' : 'Enroll'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteClass(deleteTarget.id)}
        title="Delete Class"
        description={
          deleteTarget
            ? `Delete ${deleteTarget.name} (${deleteTarget.courseCode}) along with its assignments, grades, and attendance logs?`
            : ''
        }
        confirmLabel="Delete Class"
        destructive
      />
    </div>
  );
}
