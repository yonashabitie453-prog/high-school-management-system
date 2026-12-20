import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import type { SchoolData, TimetableSlot, Weekday } from '../types';
import { nextId } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface TimetableViewProps {
  data: SchoolData;
  onAddSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (id: string) => void;
}

const DAYS: Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const PERIODS = [
  { label: 'Period 1', range: '08:15–09:00' },
  { label: 'Period 2', range: '09:10–09:55' },
  { label: 'Period 3', range: '10:15–11:00' },
  { label: 'Period 4', range: '12:15–13:00' },
  { label: 'Period 5', range: '13:15–14:00' },
  { label: 'Period 6', range: '14:10–14:55' },
];

export function TimetableView({ data, onAddSlot, onDeleteSlot }: TimetableViewProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'class' | 'teacher'>('all');
  const [filterValue, setFilterValue] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TimetableSlot | null>(null);

  const [day, setDay] = useState<Weekday>('Monday');
  const [period, setPeriod] = useState('Period 1');
  const [classId, setClassId] = useState(data.classes[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState((data.subjects ?? [])[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(data.teachers[0]?.id ?? '');
  const [room, setRoom] = useState('North Hall 101');
  const [conflictWarning, setConflictWarning] = useState('');

  const slots = data.timetables ?? [];

  const filteredSlots = useMemo(() => {
    if (filterMode === 'all' || !filterValue) return slots;
    if (filterMode === 'class') return slots.filter((s) => s.classId === filterValue);
    return slots.filter((s) => s.teacherId === filterValue);
  }, [slots, filterMode, filterValue]);

  const conflicts = useMemo(() => {
    const issues: string[] = [];
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        if (a.day === b.day && a.period === b.period) {
          if (a.room && a.room.toLowerCase() === b.room.toLowerCase()) {
            issues.push(`Room conflict: ${a.room} double-booked on ${a.day} (${a.period}).`);
          }
          if (a.teacherId && a.teacherId === b.teacherId) {
            const t = data.teachers.find((tr) => tr.id === a.teacherId);
            issues.push(
              `Teacher conflict: ${t ? `${t.firstName} ${t.lastName}` : a.teacherId} scheduled twice on ${a.day} (${a.period}).`
            );
          }
        }
      }
    }
    return issues;
  }, [slots, data.teachers]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setConflictWarning('');
    if (!classId || !subjectId || !teacherId || !room.trim()) return;

    const roomClash = slots.find(
      (s) =>
        s.day === day &&
        s.period === period &&
        s.room.toLowerCase() === room.trim().toLowerCase()
    );
    if (roomClash) {
      setConflictWarning(`Room "${room.trim()}" is already booked for ${day} ${period}.`);
      return;
    }
    const teacherClash = slots.find(
      (s) => s.day === day && s.period === period && s.teacherId === teacherId
    );
    if (teacherClash) {
      setConflictWarning(`That teacher already has a class on ${day} ${period}.`);
      return;
    }
    const classClash = slots.find(
      (s) => s.day === day && s.period === period && s.classId === classId
    );
    if (classClash) {
      setConflictWarning(`That class already has a session on ${day} ${period}.`);
      return;
    }

    const pObj = PERIODS.find((p) => p.label === period);
    onAddSlot({
      id: nextId('tt'),
      day,
      period,
      timeRange: pObj?.range ?? '08:15–09:00',
      classId,
      subjectId,
      teacherId,
      room: room.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Weekly Timetable</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage class, teacher, and room schedules with automatic conflict detection.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setConflictWarning('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Period</span>
        </button>
      </div>

      {conflicts.length > 0 && (
        <div
          role="alert"
          className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 space-y-1"
        >
          <p className="font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Schedule Conflicts Detected ({conflicts.length})</span>
          </p>
          {conflicts.map((c, idx) => (
            <p key={idx} className="pl-6 text-xs">
              {c}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={filterMode}
          onChange={(e) => {
            setFilterMode(e.target.value as 'all' | 'class' | 'teacher');
            setFilterValue('');
          }}
          aria-label="Timetable view mode"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
        >
          <option value="all">Full School Schedule</option>
          <option value="class">Filter by Class</option>
          <option value="teacher">Filter by Teacher</option>
        </select>

        {filterMode === 'class' && (
          <select
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
          >
            <option value="">All Classes</option>
            {data.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} · {c.name}
              </option>
            ))}
          </select>
        )}

        {filterMode === 'teacher' && (
          <select
            value={filterValue}
            onChange={(e) => setFilterValue(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
          >
            <option value="">All Teachers</option>
            {data.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.firstName} {t.lastName}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="px-4 py-3 w-36">Period</th>
                {DAYS.map((d) => (
                  <th key={d} className="px-3 py-3 border-l border-slate-200">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {PERIODS.map((p) => (
                <tr key={p.label} className="align-top">
                  <td className="px-4 py-3 bg-slate-50/50">
                    <p className="font-medium text-slate-900 text-xs">{p.label}</p>
                    <p className="font-mono text-[11px] text-slate-500">{p.range}</p>
                  </td>
                  {DAYS.map((d) => {
                    const cellSlots = filteredSlots.filter(
                      (s) => s.day === d && s.period === p.label
                    );
                    return (
                      <td
                        key={d}
                        className="px-2.5 py-2.5 border-l border-slate-200 min-w-[140px]"
                      >
                        {cellSlots.length === 0 ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : (
                          <div className="space-y-2">
                            {cellSlots.map((slot) => {
                              const sub = (data.subjects ?? []).find((x) => x.id === slot.subjectId);
                              const cls = data.classes.find((x) => x.id === slot.classId);
                              const tch = data.teachers.find((x) => x.id === slot.teacherId);
                              return (
                                <div
                                  key={slot.id}
                                  className="p-2 rounded border border-slate-200 bg-navy-50/60 group relative"
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <p className="text-xs font-semibold text-navy-800 leading-tight">
                                      {sub?.name ?? cls?.name ?? 'Class'}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(slot)}
                                      aria-label="Remove scheduled period"
                                      className="p-0.5 text-slate-400 hover:text-red-600 shrink-0"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <p className="text-[11px] text-slate-600 mt-0.5">
                                    {cls?.courseCode ?? '—'} · {slot.room}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {tch ? `${tch.firstName} ${tch.lastName}` : 'TBA'}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Timetable Period"
        subtitle="Conflicts with teachers, classes, or rooms are checked automatically."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {conflictWarning && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md"
            >
              {conflictWarning}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Day</span>
              <select
                value={day}
                onChange={(e) => setDay(e.target.value as Weekday)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Period</span>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {PERIODS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label} ({p.range})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Class</span>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
                required
              >
                {data.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode} · {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Subject</span>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
                required
              >
                {(data.subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Teacher</span>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
                required
              >
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.firstName} {t.lastName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Room</span>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. North Hall 312"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
          </div>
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
              Add to Timetable
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteSlot(deleteTarget.id)}
        title="Remove Timetable Slot"
        description={
          deleteTarget
            ? `Remove the scheduled ${deleteTarget.day} ${deleteTarget.period} slot in ${deleteTarget.room}?`
            : ''
        }
        confirmLabel="Remove"
        destructive
      />
    </div>
  );
}
