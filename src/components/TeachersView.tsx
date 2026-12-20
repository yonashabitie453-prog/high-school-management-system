import React, { useMemo, useState } from 'react';
import { Mail, Pencil, Phone, Plus, Search, Trash2 } from 'lucide-react';
import type { SchoolData, Teacher } from '../types';
import { formatShortDate, nextId } from '../utils/schoolMath';
import { Avatar } from './ui/Avatar';
import { ConfirmDialog, Modal } from './ui/Modal';

interface TeachersViewProps {
  data: SchoolData;
  onAddTeacher: (teacher: Teacher) => void;
  onUpdateTeacher: (teacher: Teacher) => void;
  onDeleteTeacher: (teacherId: string) => void;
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

const EMPTY_TEACHER = (count: number): Omit<Teacher, 'id'> => ({
  employeeCode: `FAC-${101 + count}`,
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  department: 'Science',
  title: '',
  officeRoom: '',
  hireDate: new Date().toISOString().slice(0, 10),
});

export function TeachersView({
  data,
  onAddTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
}: TeachersViewProps) {
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [form, setForm] = useState<Omit<Teacher, 'id'>>(EMPTY_TEACHER(data.teachers.length));
  const [formError, setFormError] = useState('');

  const deptOptions = useMemo(() => {
    const unique = new Set(data.teachers.map((t) => t.department));
    return Array.from(unique).sort();
  }, [data.teachers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.teachers
      .filter((t) => {
        if (deptFilter !== 'all' && t.department !== deptFilter) return false;
        if (!q) return true;
        return (
          `${t.firstName} ${t.lastName}`.toLowerCase().includes(q) ||
          t.department.toLowerCase().includes(q) ||
          t.employeeCode.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [data.teachers, query, deptFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_TEACHER(data.teachers.length));
    setFormError('');
    setIsAddOpen(true);
  };

  const openEdit = (teacher: Teacher) => {
    setIsAddOpen(false);
    setEditing(teacher);
    const { id: _id, ...rest } = teacher;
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
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError('First and last name are required.');
      return;
    }
    if (editing) {
      onUpdateTeacher({ id: editing.id, ...form });
    } else {
      onAddTeacher({ id: nextId('tch'), ...form });
    }
    closeModal();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Faculty Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {filtered.length} of {data.teachers.length} faculty members
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Teacher</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search faculty by name, ID, or department..."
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
          {deptOptions.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No faculty records found</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md"
          >
            Add Faculty Member
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((t) => {
            const assignedClasses = data.classes.filter((c) => c.teacherId === t.id);
            return (
              <article
                key={t.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        firstName={t.firstName}
                        lastName={t.lastName}
                        src={t.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-slate-900 truncate">
                          {t.firstName} {t.lastName}
                        </h2>
                        <p className="text-xs text-slate-500 truncate">
                          {t.department} · <span className="font-mono">{t.employeeCode}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        aria-label={`Edit ${t.firstName} ${t.lastName}`}
                        className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        aria-label={`Delete ${t.firstName} ${t.lastName}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {t.title && (
                    <p className="mt-3 text-sm text-slate-700">{t.title}</p>
                  )}

                  <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                    <p className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{t.email || '—'}</span>
                    </p>
                    <p className="flex items-center gap-2 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{t.phone || '—'}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 gap-2">
                  <span className="truncate">
                    {t.officeRoom || 'No room'} · Joined {formatShortDate(t.hireDate)}
                  </span>
                  <span className="font-mono text-slate-700 shrink-0 tabular-nums">
                    {assignedClasses.length} {assignedClasses.length === 1 ? 'class' : 'classes'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={isAddOpen || Boolean(editing)}
        onClose={closeModal}
        title={editing ? 'Edit Faculty Member' : 'Add Faculty Member'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Employee ID</span>
              <input
                type="text"
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">First Name</span>
              <input
                type="text"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Last Name</span>
              <input
                type="text"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <span className="font-medium text-slate-700">Title / Role</span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Physics Instructor"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Phone</span>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Office / Classroom</span>
              <input
                type="text"
                value={form.officeRoom}
                onChange={(e) => setForm({ ...form, officeRoom: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Hire Date</span>
              <input
                type="date"
                value={form.hireDate}
                onChange={(e) => setForm({ ...form, hireDate: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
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
              {editing ? 'Save Changes' : 'Add Teacher'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteTeacher(deleteTarget.id)}
        title="Remove Faculty Member"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.firstName} ${deleteTarget.lastName} from the faculty directory? Any classes they teach will be marked unassigned.`
            : ''
        }
        confirmLabel="Remove"
        destructive
      />
    </div>
  );
}
