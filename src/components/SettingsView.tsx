import React, { useEffect, useRef, useState } from 'react';
import { Download, Mail, Plus, RotateCcw, Send, Trash2, Upload } from 'lucide-react';
import type {
  AuditLogEntry,
  AuthUser,
  GradingRule,
  SchoolData,
  SchoolSettings,
  UserRole,
} from '../types';
import { ROLE_LABELS } from '../utils/i18n';
import { DEFAULT_GRADING_SCALE, DEFAULT_PASS_MARK } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface SettingsViewProps {
  data: SchoolData;
  currentUser: AuthUser;
  authToken: string;
  onUpdateSettings: (settings: SchoolSettings) => void;
  onImportData: (nextData: SchoolData) => void;
  onResetData: () => void;
}

const ETHIOPIAN_REGIONS = [
  'Addis Ababa',
  'Dire Dawa',
  'Amhara',
  'Oromia',
  'Tigray',
  'SNNPR',
  'Sidama',
  'Somali',
  'Afar',
  'Benishangul-Gumuz',
  'Gambela',
  'Harari',
  'South West Ethiopia',
  'Central Ethiopia',
];

export function SettingsView({
  data,
  currentUser,
  authToken,
  onUpdateSettings,
  onImportData,
  onResetData,
}: SettingsViewProps) {
  const [form, setForm] = useState<SchoolSettings>({
    ...data.settings,
    region: data.settings.region ?? 'Addis Ababa',
    city: data.settings.city ?? 'Addis Ababa',
    ethiopianAcademicYear: data.settings.ethiopianAcademicYear ?? '2019 E.C.',
    currency: data.settings.currency ?? 'ETB',
    passMark: data.settings.passMark ?? DEFAULT_PASS_MARK,
    gradingScale: data.settings.gradingScale ?? DEFAULT_GRADING_SCALE,
  });
  const [savedNotice, setSavedNotice] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // User Accounts (Admin only)
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [usersError, setUsersError] = useState('');
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [newLinkedEntityId, setNewLinkedEntityId] = useState('');
  const [deleteUserTarget, setDeleteUserTarget] = useState<AuthUser | null>(null);

  // Audit Logs (Admin & Director)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const isAdmin = currentUser.role === 'admin';
  const canViewAudit = currentUser.role === 'admin' || currentUser.role === 'director';

  useEffect(() => {
    setForm({
      ...data.settings,
      region: data.settings.region ?? 'Addis Ababa',
      city: data.settings.city ?? 'Addis Ababa',
      ethiopianAcademicYear: data.settings.ethiopianAcademicYear ?? '2019 E.C.',
      currency: data.settings.currency ?? 'ETB',
      passMark: data.settings.passMark ?? DEFAULT_PASS_MARK,
      gradingScale: data.settings.gradingScale ?? DEFAULT_GRADING_SCALE,
    });
  }, [data.settings]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    fetch('/api/users', { headers: { Authorization: `Bearer ${authToken}` } })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && Array.isArray(json.users)) {
          setUsers(json.users);
          setUsersError('');
        } else {
          setUsersError(json.error || 'Unable to load user accounts.');
        }
      })
      .catch(() => {
        if (active) setUsersError('Unable to load user accounts.');
      });
    return () => {
      active = false;
    };
  }, [isAdmin, authToken]);

  useEffect(() => {
    if (!canViewAudit) return;
    let active = true;
    fetch('/api/audit-logs?limit=50', { headers: { Authorization: `Bearer ${authToken}` } })
      .then((res) => (res.ok ? res.json() : { logs: [] }))
      .then((json) => {
        if (active && Array.isArray(json.logs)) setAuditLogs(json.logs);
      })
      .catch(() => {
        // ignore quietly
      });
    return () => {
      active = false;
    };
  }, [canViewAudit, authToken]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanScale = (form.gradingScale ?? DEFAULT_GRADING_SCALE)
      .map((r) => ({
        letter: r.letter.trim() || '?',
        minScore: Math.max(0, Math.min(100, Number(r.minScore) || 0)),
        gpaPoints: Math.max(0, Math.min(4, Number(r.gpaPoints) || 0)),
        remark: r.remark.trim() || '—',
      }))
      .sort((a, b) => b.minScore - a.minScore);
    onUpdateSettings({
      ...form,
      passMark: Math.max(0, Math.min(100, Number(form.passMark) || DEFAULT_PASS_MARK)),
      gradingScale: cleanScale,
      telegramHandle: form.telegramHandle.replace(/^@/, '').trim(),
    });
    setSavedNotice('School settings and grading rules saved.');
    window.setTimeout(() => setSavedNotice(''), 3000);
  };

  const updateRule = (idx: number, patch: Partial<GradingRule>) => {
    const current = [...(form.gradingScale ?? DEFAULT_GRADING_SCALE)];
    current[idx] = { ...current[idx], ...patch };
    setForm({ ...form, gradingScale: current });
  };

  const addRule = () => {
    setForm({
      ...form,
      gradingScale: [
        ...(form.gradingScale ?? DEFAULT_GRADING_SCALE),
        { letter: 'B+', minScore: 85, gpaPoints: 3.5, remark: 'Good' },
      ],
    });
  };

  const removeRule = (idx: number) => {
    const current = [...(form.gradingScale ?? DEFAULT_GRADING_SCALE)];
    if (current.length <= 2) return;
    current.splice(idx, 1);
    setForm({ ...form, gradingScale: current });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsersError('');
    const cleanEmail = newUsername.trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setUsersError('Please enter a valid email address.');
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setUsersError(
        'Password must be at least 8 characters with uppercase, lowercase, and a number.'
      );
      return;
    }
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          email: cleanEmail,
          username: cleanEmail,
          displayName: newDisplayName.trim(),
          password: newPassword,
          role: newRole,
          linkedEntityId:
            newRole === 'student' || newRole === 'parent' || newRole === 'teacher'
              ? newLinkedEntityId || undefined
              : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !json.user) {
        setUsersError(json.error || 'Unable to create account.');
        return;
      }
      setUsers((prev) => [...prev, json.user!]);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('student');
      setNewLinkedEntityId('');
      setAddUserOpen(false);
    } catch {
      setUsersError('Unable to reach the server.');
    }
  };

  const handleDeleteUser = async (target: AuthUser) => {
    setUsersError('');
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setUsersError(json.error || 'Unable to delete account.');
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
    } catch {
      setUsersError('Unable to reach the server.');
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hsms-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportMessage('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SchoolData;
        if (
          !parsed ||
          !parsed.settings ||
          !Array.isArray(parsed.students) ||
          !Array.isArray(parsed.teachers) ||
          !Array.isArray(parsed.classes)
        ) {
          setImportError('Selected file is not a valid school backup JSON.');
          return;
        }
        onImportData({
          ...parsed,
          subjects: parsed.subjects ?? data.subjects ?? [],
          timetables: parsed.timetables ?? data.timetables ?? [],
          reportCardRemarks: parsed.reportCardRemarks ?? data.reportCardRemarks ?? [],
          books: parsed.books ?? data.books ?? [],
          bookLoans: parsed.bookLoans ?? data.bookLoans ?? [],
          fees: parsed.fees ?? data.fees ?? [],
        });
        setImportMessage('Backup restored successfully.');
      } catch {
        setImportError('Unable to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const safeTelegram = (form.telegramHandle || '')
    .replace(/^@/, '')
    .replace(/[^a-zA-Z0-9_]/g, '');

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">School Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure institution details, Ethiopian calendar & currency, grading rules, user roles, audit logs, and backups.
        </p>
      </div>

      {/* Institution Profile, Ethiopian Config & Grading Rules */}
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
      >
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Institution Profile & Ethiopian Configuration
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">School Name</span>
              <input
                type="text"
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Sub-City / Woreda / Office</span>
              <input
                type="text"
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Region</span>
              <select
                value={form.region ?? 'Addis Ababa'}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {ETHIOPIAN_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">City</span>
              <input
                type="text"
                value={form.city ?? ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Currency</span>
              <select
                value={form.currency ?? 'ETB'}
                onChange={(e) => setForm({ ...form, currency: e.target.value as 'ETB' | 'USD' })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="ETB">ETB (Ethiopian Birr)</option>
                <option value="USD">USD ($)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Academic Year (G.C.)</span>
              <input
                type="text"
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Academic Year (E.C.)</span>
              <input
                type="text"
                value={form.ethiopianAcademicYear ?? '2019 E.C.'}
                onChange={(e) => setForm({ ...form, ethiopianAcademicYear: e.target.value })}
                placeholder="2019 E.C."
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Current Term</span>
              <select
                value={form.currentTerm}
                onChange={(e) => setForm({ ...form, currentTerm: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="Semester 1">Semester 1</option>
                <option value="Semester 2">Semester 2</option>
                <option value="Summer Session">Summer Session</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Director / Principal</span>
              <input
                type="text"
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Contact Email</span>
              <input
                type="email"
                value={form.officeEmail}
                onChange={(e) => setForm({ ...form, officeEmail: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Telegram Username</span>
              <input
                type="text"
                value={form.telegramHandle}
                onChange={(e) => setForm({ ...form, telegramHandle: e.target.value })}
                placeholder="mariyamenatie21"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Office Phone</span>
              <input
                type="text"
                value={form.officePhone}
                onChange={(e) => setForm({ ...form, officePhone: e.target.value })}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              />
            </label>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-slate-700">Campus Address</span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>
        </div>

        {/* Configurable Grading Scale */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Configurable Grading Rules & Pass Mark
              </h2>
              <p className="text-xs text-slate-500">
                Applied across Gradebook, Report Cards, Promotion Reports, and Student/Parent Portals.
              </p>
            </div>
            <button
              type="button"
              onClick={addRule}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-navy-800 bg-navy-50 hover:bg-navy-100 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Band</span>
            </button>
          </div>

          <label className="block text-sm max-w-[180px]">
            <span className="font-medium text-slate-700">Pass Mark (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              value={form.passMark ?? DEFAULT_PASS_MARK}
              onChange={(e) => setForm({ ...form, passMark: Number(e.target.value) })}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
            />
          </label>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left">Letter</th>
                  <th className="px-3 py-2 text-left">Min Score (%)</th>
                  <th className="px-3 py-2 text-left">GPA Points</th>
                  <th className="px-3 py-2 text-left">Remark</th>
                  <th className="px-3 py-2 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(form.gradingScale ?? DEFAULT_GRADING_SCALE).map((rule, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rule.letter}
                        onChange={(e) => updateRule(idx, { letter: e.target.value })}
                        className="w-16 px-2 py-1 border border-slate-300 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={rule.minScore}
                        onChange={(e) => updateRule(idx, { minScore: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min="0"
                        max="4"
                        step="0.1"
                        value={rule.gpaPoints}
                        onChange={(e) => updateRule(idx, { gpaPoints: Number(e.target.value) })}
                        className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={rule.remark}
                        onChange={(e) => updateRule(idx, { remark: e.target.value })}
                        className="w-full min-w-[140px] px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeRule(idx)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Remove grade rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-4 text-sm text-slate-600">
          {form.officeEmail && (
            <a
              href={`mailto:${form.officeEmail}`}
              className="inline-flex items-center gap-1.5 hover:text-navy-800"
            >
              <Mail className="w-4 h-4 text-slate-400" />
              <span>{form.officeEmail}</span>
            </a>
          )}
          {safeTelegram && (
            <a
              href={`https://t.me/${safeTelegram}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-navy-800"
            >
              <Send className="w-4 h-4 text-slate-400" />
              <span>@{safeTelegram}</span>
            </a>
          )}
        </div>

        <div className="pt-3 flex items-center justify-between gap-4 border-t border-slate-100">
          <span className="text-sm text-emerald-700">{savedNotice}</span>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
          >
            Save Settings & Rules
          </button>
        </div>
      </form>

      {/* User Accounts (Admin only) */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">User Accounts & Roles</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Create logins for Super Admin, Director, Registrar, Teacher, Accountant, Student, and Parent roles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUsersError('');
                setAddUserOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add User</span>
            </button>
          </div>

          {usersError && (
            <p className="mx-6 mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {usersError}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-6 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Email (Username)</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-6 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-6 text-center text-slate-500">
                      Signed in with environment administrator credentials.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const linkedStudent =
                      u.role === 'student' || u.role === 'parent'
                        ? data.students.find((s) => s.id === u.linkedEntityId)
                        : undefined;
                    const linkedTeacher =
                      u.role === 'teacher'
                        ? data.teachers.find((t) => t.id === u.linkedEntityId)
                        : undefined;
                    return (
                      <tr key={u.id}>
                        <td className="px-6 py-3">
                          <p className="font-medium text-slate-900">{u.displayName}</p>
                          {linkedStudent && (
                            <p className="text-xs text-slate-500">
                              Linked student: {linkedStudent.firstName} {linkedStudent.lastName}
                            </p>
                          )}
                          {linkedTeacher && (
                            <p className="text-xs text-slate-500">
                              Linked faculty: {linkedTeacher.firstName} {linkedTeacher.lastName}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.username}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {ROLE_LABELS[u.role] || u.role}
                        </td>
                        <td className="px-6 py-3 text-right">
                          {u.id !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteUserTarget(u)}
                              aria-label={`Remove ${u.username}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Audit Logs (Admin & Director) */}
      {canViewAudit && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Security Audit Logs</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Recent logins, registrations, account updates, and record saves.
            </p>
          </div>
          {auditLogs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-5 py-2.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-2 font-mono text-slate-500 whitespace-nowrap">
                        {log.createdAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2 text-slate-800 whitespace-nowrap">
                        {log.username} · <span className="text-slate-500">{log.role}</span>
                      </td>
                      <td className="px-4 py-2 font-mono text-navy-800 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-5 py-2 text-slate-600">{log.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Database Backup & Restore */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Database Backup & Restore</h2>
          <p className="mt-1 text-sm text-slate-500">
            Connect MySQL via <span className="font-mono text-xs">.env</span> and the normalized schema in <span className="font-mono text-xs">database/schema.sql</span>. Export or restore full JSON backups anytime.
          </p>
        </div>

        {importMessage && (
          <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
            {importMessage}
          </p>
        )}
        {importError && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {importError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <Upload className="w-4 h-4" />
            <span>Import JSON Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          {isAdmin && (
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Sample Data</span>
            </button>
          )}
        </div>
      </section>

      <Modal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        title="Add User Account"
        subtitle="New accounts can sign in immediately with their email address and password."
        maxWidth="sm"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {usersError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {usersError}
            </p>
          )}
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Full Name</span>
            <input
              type="text"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="e.g. Hannah Keller"
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Email Address (Username)</span>
            <input
              type="email"
              maxLength={160}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="e.g. teacher@school.edu.et"
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Temporary Password</span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="8+ chars, A-Z, a-z, 0-9"
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
              minLength={8}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Role</span>
            <select
              value={newRole}
              onChange={(e) => {
                setNewRole(e.target.value as UserRole);
                setNewLinkedEntityId('');
              }}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
            >
              <option value="admin">Super Administrator</option>
              <option value="director">School Director</option>
              <option value="registrar">Registrar</option>
              <option value="teacher">Teacher</option>
              <option value="accountant">Accountant</option>
              <option value="student">Student</option>
              <option value="parent">Parent</option>
            </select>
          </label>
          {(newRole === 'student' || newRole === 'parent') && (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">
                {newRole === 'parent' ? 'Linked Child (Student)' : 'Linked Student Record'}
              </span>
              <select
                value={newLinkedEntityId}
                onChange={(e) => setNewLinkedEntityId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Select a student...</option>
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.studentCode} · Grade {s.grade})
                  </option>
                ))}
              </select>
            </label>
          )}
          {newRole === 'teacher' && (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Linked Teacher (optional)</span>
              <select
                value={newLinkedEntityId}
                onChange={(e) => setNewLinkedEntityId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Select a teacher...</option>
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.firstName} {t.lastName} ({t.department})
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setAddUserOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        onConfirm={() => deleteUserTarget && handleDeleteUser(deleteUserTarget)}
        title="Remove User Account"
        description={
          deleteUserTarget
            ? `Remove login access for "${deleteUserTarget.username}"?`
            : ''
        }
        confirmLabel="Remove Account"
        destructive
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          onResetData();
          setImportMessage('Sample records restored.');
        }}
        title="Reset All Workspace Data"
        description="This will replace all current records with the initial Ethiopian High School sample dataset."
        confirmLabel="Reset Data"
        destructive
      />
    </div>
  );
}
