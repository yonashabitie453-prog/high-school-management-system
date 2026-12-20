import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Pencil, Plus, Search, Trash2, Mail, Phone, MapPin } from 'lucide-react';
import type { GradeLevel, SchoolData, Student, StudentStatus } from '../types';
import {
  computeAttendanceRate,
  computeStudentClassAverage,
  computeStudentGpa,
  downloadCSV,
  formatShortDate,
  nextId,
  percentToLetter,
  studentFullName,
} from '../utils/schoolMath';
import { Avatar } from './ui/Avatar';
import { ConfirmDialog, Drawer, Modal } from './ui/Modal';

interface StudentsViewProps {
  data: SchoolData;
  onAddStudent: (student: Student) => void;
  onUpdateStudent: (student: Student) => void;
  onDeleteStudent: (studentId: string) => void;
  forceAddModalOpen?: boolean;
  onCloseForceAddModal?: () => void;
}

const STATUS_STYLE: Record<StudentStatus, string> = {
  Active: 'text-emerald-700',
  Probation: 'text-amber-700',
  Transferred: 'text-blue-700',
  Withdrawn: 'text-red-700',
  Inactive: 'text-slate-500',
};

const EMPTY_STUDENT = (count: number): Omit<Student, 'id'> => ({
  studentCode: `MHS-${2701 + count}`,
  firstName: '',
  lastName: '',
  email: '',
  grade: 9,
  section: 'A',
  status: 'Active',
  enrolledDate: new Date().toISOString().slice(0, 10),
  guardianName: '',
  guardianPhone: '',
  guardianEmail: '',
  address: '',
  notes: '',
});

export function StudentsView({
  data,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  forceAddModalOpen,
  onCloseForceAddModal,
}: StudentsViewProps) {
  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'all' | GradeLevel>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const [form, setForm] = useState<Omit<Student, 'id'>>(EMPTY_STUDENT(data.students.length));
  const [formError, setFormError] = useState('');

  const modalOpen = isAddOpen || Boolean(editingStudent) || Boolean(forceAddModalOpen);

  const openAddModal = () => {
    setEditingStudent(null);
    setForm(EMPTY_STUDENT(data.students.length));
    setFormError('');
    setIsAddOpen(true);
  };

  const openEditModal = (student: Student) => {
    setIsAddOpen(false);
    setEditingStudent(student);
    const { id: _ignored, ...rest } = student;
    void _ignored;
    setForm({ ...rest, notes: rest.notes ?? '' });
    setFormError('');
  };

  const closeModal = () => {
    setIsAddOpen(false);
    setEditingStudent(null);
    setFormError('');
    onCloseForceAddModal?.();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError('First name and last name are required.');
      return;
    }
    if (!form.studentCode.trim()) {
      setFormError('Student ID code is required.');
      return;
    }
    if (editingStudent) {
      onUpdateStudent({ id: editingStudent.id, ...form });
    } else {
      onAddStudent({ id: nextId('stu'), ...form });
    }
    closeModal();
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFormError('Upload a PNG, JPEG, or WebP photo.');
      return;
    }
    if (file.size > 400 * 1024) {
      setFormError('Photo must be smaller than 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.startsWith('data:image/')) {
        setForm((prev) => ({ ...prev, photoUrl: result }));
        setFormError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePromoteStudent = (student: Student) => {
    if (student.grade >= 12) return;
    onUpdateStudent({ ...student, grade: (student.grade + 1) as GradeLevel });
  };

  const gradingScale = data.settings.gradingScale;

  const studentMetrics = useMemo(() => {
    const map = new Map<string, { gpa: number | null; attendance: number | null; classCount: number }>();
    for (const s of data.students) {
      const enrolledClasses = data.classes.filter((c) => c.studentIds.includes(s.id));
      const gpa = computeStudentGpa(
        s.id,
        enrolledClasses.map((c) => c.id),
        data.assignments,
        data.grades,
        gradingScale
      );
      const records = data.attendance.filter((r) => r.studentId === s.id);
      map.set(s.id, {
        gpa,
        attendance: computeAttendanceRate(records),
        classCount: enrolledClasses.length,
      });
    }
    return map;
  }, [data.students, data.classes, data.assignments, data.grades, data.attendance, gradingScale]);

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.students
      .filter((s) => {
        if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          studentFullName(s).toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.lastName.localeCompare(b.lastName));
  }, [data.students, query, gradeFilter, statusFilter]);

  const selectedStudent = selectedStudentId
    ? data.students.find((s) => s.id === selectedStudentId) ?? null
    : null;

  const handleExportCSV = () => {
    downloadCSV(
      'meridian-high-students.csv',
      ['Student ID', 'First Name', 'Last Name', 'Grade', 'Section', 'Status', 'GPA', 'Attendance %', 'Email', 'Guardian', 'Guardian Phone'],
      filteredStudents.map((s) => {
        const m = studentMetrics.get(s.id);
        return [
          s.studentCode,
          s.firstName,
          s.lastName,
          s.grade,
          s.section,
          s.status,
          m?.gpa !== null && m?.gpa !== undefined ? m.gpa.toFixed(2) : '',
          m?.attendance !== null && m?.attendance !== undefined ? m.attendance : '',
          s.email,
          s.guardianName,
          s.guardianPhone,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            Showing {filteredStudents.length} of {data.students.length} enrolled students
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Student</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, ID, email, or guardian..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:border-navy-800 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-md" role="group" aria-label="Filter by grade">
            {(['all', 9, 10, 11, 12] as const).map((g) => (
              <button
                key={String(g)}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  gradeFilter === g
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'all' ? 'All Grades' : `Grade ${g}`}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | StudentStatus)}
            aria-label="Filter by status"
            className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Probation">Probation</option>
            <option value="Transferred">Transferred</option>
            <option value="Withdrawn">Withdrawn</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No students match these filters</p>
            <p className="mt-1 text-sm text-slate-500">
              Try adjusting your search query or register a new student.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              Add First Student
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Grade / Section</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">GPA</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                  <th className="px-4 py-3">Guardian</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => {
                  const m = studentMetrics.get(s.id);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedStudentId(s.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar firstName={s.firstName} lastName={s.lastName} src={s.photoUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {studentFullName(s)}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[200px]">
                              {s.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {s.studentCode}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap tabular-nums">
                        Grade {s.grade} · {s.section}
                      </td>
                      <td className={`px-4 py-3 font-medium whitespace-nowrap ${STATUS_STYLE[s.status]}`}>
                        {s.status}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                        {m?.gpa !== null && m?.gpa !== undefined ? m.gpa.toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {m?.attendance !== null && m?.attendance !== undefined
                          ? `${m.attendance}%`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {s.guardianName || '—'}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          aria-label={`Edit ${studentFullName(s)}`}
                          className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Delete ${studentFullName(s)}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors ml-1"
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

      {/* Student Profile Drawer */}
      <Drawer
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudentId(null)}
        title={selectedStudent ? studentFullName(selectedStudent) : ''}
        subtitle={
          selectedStudent
            ? `${selectedStudent.studentCode} · Grade ${selectedStudent.grade} · Section ${selectedStudent.section} · ${selectedStudent.status}`
            : undefined
        }
      >
        {selectedStudent && (() => {
          const enrolled = data.classes.filter((c) => c.studentIds.includes(selectedStudent.id));
          const attRecords = data.attendance.filter((r) => r.studentId === selectedStudent.id);
          const m = studentMetrics.get(selectedStudent.id);

          return (
            <div className="space-y-6">
              <div className="grid grid-cols-3 border border-slate-200 rounded-md divide-x divide-slate-200">
                <div className="p-3.5 text-center">
                  <p className="text-xs text-slate-500">GPA</p>
                  <p className="mt-1 font-mono text-lg font-medium text-slate-900 tabular-nums">
                    {m?.gpa !== null && m?.gpa !== undefined ? m.gpa.toFixed(2) : '—'}
                  </p>
                </div>
                <div className="p-3.5 text-center">
                  <p className="text-xs text-slate-500">Attendance</p>
                  <p className="mt-1 font-mono text-lg font-medium text-slate-900 tabular-nums">
                    {m?.attendance !== null && m?.attendance !== undefined
                      ? `${m.attendance}%`
                      : '—'}
                  </p>
                </div>
                <div className="p-3.5 text-center">
                  <p className="text-xs text-slate-500">Courses</p>
                  <p className="mt-1 font-mono text-lg font-medium text-slate-900 tabular-nums">
                    {enrolled.length}
                  </p>
                </div>
              </div>

              <section className="space-y-2.5 text-sm">
                <h3 className="font-semibold text-slate-900">Contact & Guardian</h3>
                <div className="space-y-2 text-slate-600">
                  <p className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{selectedStudent.email || '—'}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{selectedStudent.address || '—'}</span>
                  </p>
                  <div className="pt-2 mt-2 border-t border-slate-100">
                    <p className="font-medium text-slate-800">
                      Guardian: {selectedStudent.guardianName || '—'}
                    </p>
                    <p className="mt-1 flex items-center gap-2">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="tabular-nums">{selectedStudent.guardianPhone || '—'}</span>
                    </p>
                    <p className="mt-1 flex items-center gap-2">
                      <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{selectedStudent.guardianEmail || '—'}</span>
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 pt-1">
                    Enrolled {formatShortDate(selectedStudent.enrolledDate)}
                  </p>
                </div>
              </section>

              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">Enrolled Courses</h3>
                {enrolled.length === 0 ? (
                  <p className="text-sm text-slate-500">Not enrolled in any classes yet.</p>
                ) : (
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {enrolled.map((cls) => {
                      const clsAsgs = data.assignments.filter((a) => a.classId === cls.id);
                      const avg = computeStudentClassAverage(selectedStudent.id, clsAsgs, data.grades);
                      const teacher = data.teachers.find((t) => t.id === cls.teacherId);
                      return (
                        <div key={cls.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{cls.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {cls.courseCode} · {teacher ? `${teacher.firstName} ${teacher.lastName}` : 'TBA'}
                            </p>
                          </div>
                          <div className="text-right shrink-0 font-mono text-sm tabular-nums">
                            <span className="font-medium text-slate-900">
                              {avg !== null ? `${avg}%` : '—'}
                            </span>
                            <span className="ml-2 text-xs text-slate-500">
                              {percentToLetter(avg, gradingScale)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">Recent Attendance</h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {attRecords.filter((r) => r.status === 'Present').length} present ·{' '}
                  {attRecords.filter((r) => r.status === 'Late').length} late ·{' '}
                  {attRecords.filter((r) => r.status === 'Excused').length} excused ·{' '}
                  {attRecords.filter((r) => r.status === 'Absent').length} absent
                </p>
              </section>

              {selectedStudent.notes && (
                <section className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-slate-900">Advisor Notes</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{selectedStudent.notes}</p>
                </section>
              )}

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
                {selectedStudent.grade < 12 && (
                  <button
                    type="button"
                    onClick={() => handlePromoteStudent(selectedStudent)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-navy-800 bg-navy-50 rounded-md hover:bg-navy-100"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    <span>Promote to Grade {selectedStudent.grade + 1}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedStudent;
                    setSelectedStudentId(null);
                    setDeleteTarget(target);
                  }}
                  className="px-3.5 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedStudent)}
                  className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
                >
                  Edit Student
                </button>
              </div>
            </div>
          );
        })()}
      </Drawer>

      {/* Add / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingStudent ? 'Edit Student Record' : 'Register New Student'}
        subtitle="Changes are saved automatically to your local workspace."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Student ID</span>
              <input
                type="text"
                value={form.studentCode}
                onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Grade Level</span>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: Number(e.target.value) as GradeLevel })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value={9}>Grade 9</option>
                <option value={10}>Grade 10</option>
                <option value={11}>Grade 11</option>
                <option value={12}>Grade 12</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Section</span>
              <input
                type="text"
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value.toUpperCase() })}
                maxLength={2}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Status</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="Active">Active</option>
                <option value="Probation">Probation</option>
                <option value="Transferred">Transferred</option>
                <option value="Withdrawn">Withdrawn</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Gender</span>
              <select
                value={form.gender ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gender: e.target.value ? (e.target.value as 'Male' | 'Female') : undefined,
                  })
                }
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Unspecified</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Date of Birth</span>
              <input
                type="date"
                value={form.dateOfBirth ?? ''}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value || undefined })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Student Photo</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                className="mt-1 w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded file:border-0 file:bg-navy-50 file:text-navy-800 file:font-medium"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Student Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Enrollment Date</span>
              <input
                type="date"
                value={form.enrolledDate}
                onChange={(e) => setForm({ ...form, enrolledDate: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Guardian Name</span>
              <input
                type="text"
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Guardian Phone</span>
              <input
                type="text"
                value={form.guardianPhone}
                onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Guardian Email</span>
              <input
                type="email"
                value={form.guardianEmail}
                onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-slate-700">Home Address</span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-slate-700">Advisor Notes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>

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
              {editingStudent ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteStudent(deleteTarget.id);
            if (selectedStudentId === deleteTarget.id) setSelectedStudentId(null);
          }
        }}
        title="Remove Student Record"
        description={
          deleteTarget
            ? `Remove ${studentFullName(deleteTarget)} (${deleteTarget.studentCode}) from the school directory and all class rosters? Their historical grades and attendance marks will also be cleared.`
            : ''
        }
        confirmLabel="Remove Student"
        destructive
      />
    </div>
  );
}
