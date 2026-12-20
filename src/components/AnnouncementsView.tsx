import React, { useMemo, useState } from 'react';
import { Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import type { Announcement, AnnouncementAudience, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { formatShortDate, nextId } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface AnnouncementsViewProps {
  data: SchoolData;
  onAddAnnouncement: (item: Announcement) => void;
  onUpdateAnnouncement: (item: Announcement) => void;
  onDeleteAnnouncement: (id: string) => void;
}

const AUDIENCES: AnnouncementAudience[] = ['All', 'Faculty', 'Students', 'Parents'];
const CATEGORIES: Announcement['category'][] = ['Academic', 'Event', 'Administrative', 'Athletics'];

export function AnnouncementsView({
  data,
  onAddAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
}: AnnouncementsViewProps) {
  const [audienceFilter, setAudienceFilter] = useState<'AllView' | AnnouncementAudience>('AllView');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('All');
  const [category, setCategory] = useState<Announcement['category']>('Academic');
  const [pinned, setPinned] = useState(false);

  const filtered = useMemo(() => {
    return [...data.announcements]
      .filter((a) => (audienceFilter === 'AllView' ? true : a.audience === audienceFilter))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date));
  }, [data.announcements, audienceFilter]);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setBody('');
    setAudience('All');
    setCategory('Academic');
    setPinned(false);
    setIsAddOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setIsAddOpen(false);
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setAudience(item.audience);
    setCategory(item.category);
    setPinned(item.pinned);
  };

  const closeModal = () => {
    setIsAddOpen(false);
    setEditing(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    if (editing) {
      onUpdateAnnouncement({
        ...editing,
        title: title.trim(),
        body: body.trim(),
        audience,
        category,
        pinned,
      });
    } else {
      onAddAnnouncement({
        id: nextId('ann'),
        title: title.trim(),
        body: body.trim(),
        audience,
        category,
        pinned,
        author: data.settings.principalName,
        date: getTodayISO(),
      });
    }
    closeModal();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Announcements
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Publish notices for students, faculty, and families.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Notice</span>
        </button>
      </div>

      {/* Segmented Audience Filter */}
      <div className="inline-flex flex-wrap items-center p-1 bg-slate-200/70 rounded-md" role="group" aria-label="Filter by audience">
        {(['AllView', ...AUDIENCES] as const).map((aud) => (
          <button
            key={aud}
            type="button"
            onClick={() => setAudienceFilter(aud)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              audienceFilter === aud
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {aud === 'AllView' ? 'All Notices' : aud}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No notices in this category</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md"
          >
            Post Announcement
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {filtered.map((item) => (
            <article key={item.id} className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.pinned ? 'Pinned · ' : ''}
                    {item.audience} · {item.category} · {formatShortDate(item.date)} · {item.author}
                  </p>
                  <h2 className="mt-1.5 text-base font-semibold text-slate-900">
                    {item.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateAnnouncement({ ...item, pinned: !item.pinned })}
                    aria-label={item.pinned ? 'Unpin announcement' : 'Pin announcement'}
                    className={`p-1.5 rounded transition-colors ${
                      item.pinned
                        ? 'text-navy-800 bg-navy-50 hover:bg-navy-100'
                        : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label="Edit announcement"
                    className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Delete announcement"
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-4xl">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={isAddOpen || Boolean(editing)}
        onClose={closeModal}
        title={editing ? 'Edit Announcement' : 'New Announcement'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Headline</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Spring Sports Registration Open"
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Audience</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Announcement['category'])}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Message</span>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="rounded border-slate-300 text-navy-800"
            />
            <span>Pin notice to top of feed and overview</span>
          </label>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={closeModal}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              {editing ? 'Save Changes' : 'Publish Notice'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteAnnouncement(deleteTarget.id)}
        title="Delete Announcement"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently?` : ''}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
