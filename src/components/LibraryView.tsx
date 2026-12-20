import React, { useMemo, useState } from 'react';
import { BookOpen, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { Book, BookLoan, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { formatShortDate, nextId, studentFullName } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface LibraryViewProps {
  data: SchoolData;
  onAddBook: (book: Book) => void;
  onUpdateBook: (book: Book) => void;
  onDeleteBook: (bookId: string) => void;
  onIssueLoan: (loan: BookLoan) => void;
  onReturnLoan: (loanId: string) => void;
}

const BOOK_CATEGORIES = [
  'Academic',
  'Science',
  'Mathematics',
  'Literature',
  'History',
  'Computer Science',
  'Reference',
  'Fiction',
];

function isLoanOverdue(loan: BookLoan): boolean {
  if (loan.status === 'Returned') return false;
  return loan.dueDate < getTodayISO();
}

export function LibraryView({
  data,
  onAddBook,
  onUpdateBook,
  onDeleteBook,
  onIssueLoan,
  onReturnLoan,
}: LibraryViewProps) {
  const [tab, setTab] = useState<'catalog' | 'loans'>('catalog');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [deleteBookTarget, setDeleteBookTarget] = useState<Book | null>(null);

  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Academic');
  const [totalCopies, setTotalCopies] = useState(5);
  const [shelf, setShelf] = useState('');

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanBookId, setLoanBookId] = useState(data.books[0]?.id ?? '');
  const [borrowerType, setBorrowerType] = useState<'Student' | 'Teacher'>('Student');
  const [borrowerId, setBorrowerId] = useState(data.students[0]?.id ?? '');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });

  const books = data.books ?? [];
  const loans = data.bookLoans ?? [];

  const totalTitles = books.length;
  const totalAvailable = books.reduce((sum, b) => sum + b.availableCopies, 0);
  const activeLoans = loans.filter((l) => l.status === 'Borrowed');
  const overdueLoans = activeLoans.filter(isLoanOverdue);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => {
        if (catFilter !== 'all' && b.category !== catFilter) return false;
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q) ||
          b.shelf.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [books, query, catFilter]);

  const filteredLoans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...loans]
      .filter((l) => {
        if (!q) return true;
        const bk = books.find((b) => b.id === l.bookId);
        return (
          l.borrowerName.toLowerCase().includes(q) ||
          (bk ? bk.title.toLowerCase().includes(q) : false)
        );
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'Borrowed' ? -1 : 1;
        return b.borrowedDate.localeCompare(a.borrowedDate);
      });
  }, [loans, books, query]);

  const openAddBook = () => {
    setEditingBook(null);
    setIsbn('');
    setTitle('');
    setAuthor('');
    setCategory('Academic');
    setTotalCopies(5);
    setShelf('');
    setBookModalOpen(true);
  };

  const openEditBook = (book: Book) => {
    setEditingBook(book);
    setIsbn(book.isbn);
    setTitle(book.title);
    setAuthor(book.author);
    setCategory(book.category);
    setTotalCopies(book.totalCopies);
    setShelf(book.shelf);
    setBookModalOpen(true);
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) return;
    const total = Math.max(1, Number(totalCopies) || 1);
    if (editingBook) {
      const diff = total - editingBook.totalCopies;
      const nextAvail = Math.max(0, editingBook.availableCopies + diff);
      onUpdateBook({
        ...editingBook,
        isbn: isbn.trim(),
        title: title.trim(),
        author: author.trim(),
        category,
        totalCopies: total,
        availableCopies: Math.min(total, nextAvail),
        shelf: shelf.trim() || 'General',
      });
    } else {
      onAddBook({
        id: nextId('bk'),
        isbn: isbn.trim() || `ISBN-${Date.now().toString().slice(-6)}`,
        title: title.trim(),
        author: author.trim(),
        category,
        totalCopies: total,
        availableCopies: total,
        shelf: shelf.trim() || 'A-101',
      });
    }
    setBookModalOpen(false);
  };

  const openIssueLoan = (defaultBookId?: string) => {
    const availBook = defaultBookId
      ? books.find((b) => b.id === defaultBookId)
      : books.find((b) => b.availableCopies > 0);
    setLoanBookId(availBook?.id ?? books[0]?.id ?? '');
    setBorrowerType('Student');
    setBorrowerId(data.students[0]?.id ?? '');
    setLoanModalOpen(true);
  };

  const handleIssueLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const book = books.find((b) => b.id === loanBookId);
    if (!book || book.availableCopies <= 0) return;

    let borrowerName = '';
    if (borrowerType === 'Student') {
      const s = data.students.find((st) => st.id === borrowerId);
      if (!s) return;
      borrowerName = studentFullName(s);
    } else {
      const t = data.teachers.find((tr) => tr.id === borrowerId);
      if (!t) return;
      borrowerName = `${t.firstName} ${t.lastName}`;
    }

    onIssueLoan({
      id: nextId('loan'),
      bookId: book.id,
      borrowerName,
      borrowerType,
      borrowerId,
      borrowedDate: getTodayISO(),
      dueDate,
      status: 'Borrowed',
    });
    setLoanModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Library
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage book inventory, issue books to students and teachers, and track returns.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openIssueLoan()}
            disabled={!books.some((b) => b.availableCopies > 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>Issue Book</span>
          </button>
          <button
            type="button"
            onClick={openAddBook}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Book</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-sm text-slate-500">Book Titles</p>
          <p className="mt-1.5 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {totalTitles}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Available Copies</p>
          <p className="mt-1.5 font-mono text-3xl font-medium text-emerald-700 tabular-nums">
            {totalAvailable}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Currently Borrowed</p>
          <p className="mt-1.5 font-mono text-3xl font-medium text-slate-900 tabular-nums">
            {activeLoans.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Overdue Returns</p>
          <p className="mt-1.5 font-mono text-3xl font-medium text-red-700 tabular-nums">
            {overdueLoans.length}
          </p>
        </div>
      </section>

      {/* Tabs & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === 'catalog'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Book Catalog ({books.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('loans')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === 'loans'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Borrowed & Returns ({loans.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'catalog' ? 'Search title, author, ISBN...' : 'Search borrower or book...'}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            />
          </div>
          {tab === 'catalog' && (
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
            >
              <option value="all">All Categories</option>
              {BOOK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Catalog Table */}
      {tab === 'catalog' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredBooks.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No books match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Book</th>
                    <th className="px-4 py-3">ISBN</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Shelf</th>
                    <th className="px-4 py-3 text-right">Available / Total</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBooks.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{b.title}</p>
                        <p className="text-xs text-slate-500">{b.author}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {b.isbn}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {b.category}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {b.shelf}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className={b.availableCopies === 0 ? 'text-red-700 font-semibold' : 'text-emerald-700 font-medium'}>
                          {b.availableCopies}
                        </span>
                        <span className="text-slate-400"> / {b.totalCopies}</span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {b.availableCopies > 0 && (
                          <button
                            type="button"
                            onClick={() => openIssueLoan(b.id)}
                            className="text-xs font-medium text-navy-800 hover:underline mr-3"
                          >
                            Issue
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBook(b)}
                          aria-label={`Edit ${b.title}`}
                          className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteBookTarget(b)}
                          aria-label={`Delete ${b.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Loans Table */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredLoans.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No loan records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Book</th>
                    <th className="px-4 py-3">Borrower</th>
                    <th className="px-4 py-3">Borrowed</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLoans.map((l) => {
                    const book = books.find((b) => b.id === l.bookId);
                    const overdue = isLoanOverdue(l);
                    return (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {book ? book.title : 'Removed Book'}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {l.borrowerName}{' '}
                          <span className="text-xs text-slate-400">· {l.borrowerType}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatShortDate(l.borrowedDate)}
                        </td>
                        <td className={`px-4 py-3 tabular-nums whitespace-nowrap ${overdue ? 'text-red-700 font-medium' : 'text-slate-600'}`}>
                          {formatShortDate(l.dueDate)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium">
                          {l.status === 'Returned' ? (
                            <span className="text-slate-500">
                              Returned {l.returnedDate ? `· ${formatShortDate(l.returnedDate)}` : ''}
                            </span>
                          ) : overdue ? (
                            <span className="text-red-700">Overdue</span>
                          ) : (
                            <span className="text-emerald-700">Borrowed</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {l.status === 'Borrowed' && (
                            <button
                              type="button"
                              onClick={() => onReturnLoan(l.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-800 hover:underline"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Mark Returned</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Book Modal */}
      <Modal
        open={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        title={editingBook ? 'Edit Book' : 'Add Library Book'}
      >
        <form onSubmit={handleSaveBook} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Book Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
              required
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Author</span>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">ISBN</span>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978-..."
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {BOOK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Total Copies</span>
              <input
                type="number"
                min={1}
                value={totalCopies}
                onChange={(e) => setTotalCopies(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Shelf</span>
              <input
                type="text"
                value={shelf}
                onChange={(e) => setShelf(e.target.value)}
                placeholder="A-102"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
          </div>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              {editingBook ? 'Save Changes' : 'Add Book'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Book Modal */}
      <Modal
        open={loanModalOpen}
        onClose={() => setLoanModalOpen(false)}
        title="Issue Library Book"
        maxWidth="sm"
      >
        <form onSubmit={handleIssueLoan} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Book</span>
            <select
              value={loanBookId}
              onChange={(e) => setLoanBookId(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              required
            >
              {books.map((b) => (
                <option key={b.id} value={b.id} disabled={b.availableCopies <= 0}>
                  {b.title} ({b.availableCopies} available)
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Borrower Type</span>
              <select
                value={borrowerType}
                onChange={(e) => {
                  const type = e.target.value as 'Student' | 'Teacher';
                  setBorrowerType(type);
                  setBorrowerId(
                    type === 'Student'
                      ? data.students[0]?.id ?? ''
                      : data.teachers[0]?.id ?? ''
                  );
                }}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="Student">Student</option>
                <option value="Teacher">Teacher</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Return Due Date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">
              {borrowerType === 'Student' ? 'Student' : 'Teacher'}
            </span>
            <select
              value={borrowerId}
              onChange={(e) => setBorrowerId(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              required
            >
              {borrowerType === 'Student'
                ? data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {studentFullName(s)} ({s.studentCode})
                    </option>
                  ))
                : data.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.firstName} {t.lastName} ({t.department})
                    </option>
                  ))}
            </select>
          </label>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setLoanModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              Issue Book
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteBookTarget)}
        onClose={() => setDeleteBookTarget(null)}
        onConfirm={() => deleteBookTarget && onDeleteBook(deleteBookTarget.id)}
        title="Delete Book"
        description={
          deleteBookTarget
            ? `Remove "${deleteBookTarget.title}" and its loan history from the library catalog?`
            : ''
        }
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
