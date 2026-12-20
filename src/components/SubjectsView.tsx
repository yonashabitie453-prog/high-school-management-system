import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { GradeLevel, SchoolData, Subject } from '../types';
import { nextId } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface SubjectsViewProps {
  data: SchoolData;
  onAddSubject: (subject: Subject) => void;
  onUpdateSubject: (subject: Subject) => void;
  onDeleteSubject: (id: string) => void;
}

const DEPARTMENTS = [
  'Science',
  'Mathematics',
  'English',
  'Amharic',
  'History',
  'Geography',
  'Civics',
  'Computer Science',
  'Arts',
  'Physical Education',
];

export function SubjectsView({
  data,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
}: SubjectsViewProps) {
  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'all' | 'All' | GradeLevel>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Science');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel | 'All'>('All');
  const [creditHours, setCreditHours] = useState('4');
  const [teacherId, setTeacherId] = useState('');

  const subjects = data.subjects ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subjects.filter((s) => {
      if (gradeFilter !== 'all' && s.gradeLevel !== gradeFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      );
    });
  }, [subjects, query, gradeFilter]);

  const openAdd = () => {
    setEditing(null);
    setCode('');
    setName('');
    setDepartment('Science');
    setGradeLevel('All');
    setCreditHours('4');
    setTeacherId(data.teachers[0]?.id ?? '');
    setModalOpen(true);
  };

  const openEdit = (s: Subject) => {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setDepartment(s.department);
    setGradeLevel(s.gradeLevel);
    setCreditHours(String(s.creditHours));
    setTeacherId(s.teacherId);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const payload: Subject = {
      id: editing ? editing.id : nextId('sub'),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      department,
      gradeLevel,
      creditHours: Math.max(1, Number(creditHours) || 1),
      teacherId,
    };
    if (editing) onUpdateSubject(payload);
    else onAddSubject(payload);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Subjects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure curriculum subjects, credit hours, grade levels, and assigned teachers.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Subject</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subject code, name, or department..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
          />
        </div>
        <select
          value={String(gradeFilter)}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'all' || v === 'All') setGradeFilter(v);
            else setGradeFilter(Number(v) as GradeLevel);
          }}
          aria-label="Filter by grade"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
        >
          <option value="all">All Grade Filters</option>
          <option value="All">Shared (All Grades)</option>
          <option value="9">Grade 9</option>
          <option value="10">Grade 10</option>
          <option value="11">Grade 11</option>
          <option value="12">Grade 12</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No subjects match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Subject Name</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3 text-right">Hours / Week</th>
                  <th className="px-4 py-3">Lead Teacher</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const teacher = data.teachers.find((t) => t.id === s.teacherId);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {s.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                      <td className="px-4 py-3 text-slate-600">{s.department}</td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {s.gradeLevel === 'All' ? 'Grades 9–12' : `Grade ${s.gradeLevel}`}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 tabular-nums">
                        {s.creditHours}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {teacher ? `${teacher.firstName} ${teacher.lastName}` : 'Unassigned'}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          aria-label={`Edit ${s.name}`}
                          className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Delete ${s.name}`}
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
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Subject' : 'Register Subject'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Subject Code</span>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. PHYS-11"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono uppercase"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Subject Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Physics"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Department</span>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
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
                value={String(gradeLevel)}
                onChange={(e) =>
                  setGradeLevel(
                    e.target.value === 'All' ? 'All' : (Number(e.target.value) as GradeLevel)
                  )
                }
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="All">All Grades (9–12)</option>
                <option value="9">Grade 9</option>
                <option value="10">Grade 10</option>
                <option value="11">Grade 11</option>
                <option value="12">Grade 12</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Credit / Hours</span>
              <input
                type="number"
                min="1"
                max="12"
                value={creditHours}
                onChange={(e) => setCreditHours(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Assigned Teacher</span>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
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
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              {editing ? 'Save Changes' : 'Add Subject'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteSubject(deleteTarget.id)}
        title="Delete Subject"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" (${deleteTarget.code}) from the curriculum?`
            : ''
        }
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
