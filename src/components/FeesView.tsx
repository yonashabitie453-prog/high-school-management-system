import React, { useMemo, useState } from 'react';
import { Banknote, Download, Pencil, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type { FeeRecord, FeeStatus, SchoolData } from '../types';
import { getTodayISO } from '../data/seedData';
import { formatMoney, toEthiopianDate } from '../utils/i18n';
import { downloadCSV, formatShortDate, nextId, studentFullName } from '../utils/schoolMath';
import { ConfirmDialog, Modal } from './ui/Modal';

interface FeesViewProps {
  data: SchoolData;
  onAddFee: (fee: FeeRecord) => void;
  onUpdateFee: (fee: FeeRecord) => void;
  onDeleteFee: (feeId: string) => void;
}

const FEE_CATEGORIES: FeeRecord['category'][] = [
  'Tuition',
  'Library',
  'Lab',
  'Exam',
  'Transport',
  'Activity',
];

const PAYMENT_METHODS: NonNullable<FeeRecord['paymentMethod']>[] = [
  'Cash',
  'Telebirr',
  'CBE Birr',
  'Bank Transfer',
  'Cheque',
];

const STATUS_STYLE: Record<FeeStatus, string> = {
  Paid: 'text-emerald-700 font-medium',
  Partial: 'text-amber-700 font-medium',
  Pending: 'text-slate-600 font-medium',
  Overdue: 'text-red-700 font-medium',
};

function computeFeeStatus(amount: number, paidAmount: number, dueDate: string): FeeStatus {
  if (paidAmount >= amount && amount > 0) return 'Paid';
  if (paidAmount > 0 && paidAmount < amount) {
    return dueDate < getTodayISO() ? 'Overdue' : 'Partial';
  }
  return dueDate < getTodayISO() ? 'Overdue' : 'Pending';
}

export function FeesView({
  data,
  onAddFee,
  onUpdateFee,
  onDeleteFee,
}: FeesViewProps) {
  const currency = data.settings.currency ?? 'ETB';
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FeeStatus>('all');
  const [catFilter, setCatFilter] = useState<'all' | FeeRecord['category']>('all');

  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeeRecord | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<FeeRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<NonNullable<FeeRecord['paymentMethod']>>('Telebirr');
  const [receiptTarget, setReceiptTarget] = useState<FeeRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FeeRecord | null>(null);

  const [studentId, setStudentId] = useState(data.students[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FeeRecord['category']>('Tuition');
  const [amount, setAmount] = useState('1200');
  const [paidAmount, setPaidAmount] = useState('0');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [note, setNote] = useState('');

  const fees = data.fees ?? [];

  const totals = useMemo(() => {
    const billed = fees.reduce((s, f) => s + f.amount, 0);
    const collected = fees.reduce((s, f) => s + f.paidAmount, 0);
    const overdueCount = fees.filter((f) => f.status === 'Overdue').length;
    return {
      billed,
      collected,
      outstanding: Math.max(0, billed - collected),
      overdueCount,
    };
  }, [fees]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...fees]
      .filter((f) => {
        if (statusFilter !== 'all' && f.status !== statusFilter) return false;
        if (catFilter !== 'all' && f.category !== catFilter) return false;
        if (!q) return true;
        const st = data.students.find((s) => s.id === f.studentId);
        return (
          f.receiptNo.toLowerCase().includes(q) ||
          f.title.toLowerCase().includes(q) ||
          (st ? studentFullName(st).toLowerCase().includes(q) : false)
        );
      })
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  }, [fees, data.students, query, statusFilter, catFilter]);

  const openAdd = () => {
    setEditing(null);
    setStudentId(data.students[0]?.id ?? '');
    setTitle('');
    setCategory('Tuition');
    setAmount('1200');
    setPaidAmount('0');
    setDueDate(getTodayISO());
    setNote('');
    setFeeModalOpen(true);
  };

  const openEdit = (f: FeeRecord) => {
    setEditing(f);
    setStudentId(f.studentId);
    setTitle(f.title);
    setCategory(f.category);
    setAmount(String(f.amount));
    setPaidAmount(String(f.paidAmount));
    setDueDate(f.dueDate);
    setNote(f.note ?? '');
    setFeeModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(amount) || 0);
    const paid = Math.max(0, Math.min(amt, Number(paidAmount) || 0));
    if (!title.trim() || !studentId || amt <= 0) return;

    const status = computeFeeStatus(amt, paid, dueDate);
    if (editing) {
      onUpdateFee({
        ...editing,
        studentId,
        title: title.trim(),
        category,
        amount: amt,
        paidAmount: paid,
        dueDate,
        paidDate: paid > 0 ? editing.paidDate ?? getTodayISO() : undefined,
        status,
        note: note.trim() || undefined,
      });
    } else {
      onAddFee({
        id: nextId('fee'),
        receiptNo: `INV-${2701 + fees.length}-${Math.floor(10 + Math.random() * 89)}`,
        studentId,
        title: title.trim(),
        category,
        amount: amt,
        paidAmount: paid,
        dueDate,
        paidDate: paid > 0 ? getTodayISO() : undefined,
        status,
        note: note.trim() || undefined,
      });
    }
    setFeeModalOpen(false);
  };

  const openRecordPayment = (f: FeeRecord) => {
    setPaymentTarget(f);
    setPaymentAmount(String(Math.max(0, f.amount - f.paidAmount)));
    setPaymentMethod(f.paymentMethod ?? 'Telebirr');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const add = Math.max(0, Number(paymentAmount) || 0);
    if (add <= 0) return;
    const nextPaid = Math.min(paymentTarget.amount, paymentTarget.paidAmount + add);
    const updated: FeeRecord = {
      ...paymentTarget,
      paidAmount: nextPaid,
      paymentMethod,
      paidDate: getTodayISO(),
      status: computeFeeStatus(paymentTarget.amount, nextPaid, paymentTarget.dueDate),
    };
    onUpdateFee(updated);
    setPaymentTarget(null);
    setReceiptTarget(updated);
  };

  const handleExportCSV = () => {
    downloadCSV(
      'hsms-fees.csv',
      ['Invoice', 'Student', 'Title', 'Category', 'Method', `Amount (${currency})`, `Paid (${currency})`, `Balance (${currency})`, 'Due Date', 'Status'],
      filtered.map((f) => {
        const st = data.students.find((s) => s.id === f.studentId);
        return [
          f.receiptNo,
          st ? studentFullName(st) : 'Unknown',
          f.title,
          f.category,
          f.paymentMethod ?? '',
          f.amount.toFixed(2),
          f.paidAmount.toFixed(2),
          Math.max(0, f.amount - f.paidAmount).toFixed(2),
          f.dueDate,
          f.status,
        ];
      })
    );
  };

  const receiptStudent = receiptTarget
    ? data.students.find((s) => s.id === receiptTarget.studentId)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fees & Payments</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track tuition, lab, exam, and library charges in {currency} and print official receipts.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-sm text-slate-500">Total Billed</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-slate-900 tabular-nums">
            {formatMoney(totals.billed, currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Collected</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-emerald-700 tabular-nums">
            {formatMoney(totals.collected, currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Outstanding</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-amber-700 tabular-nums">
            {formatMoney(totals.outstanding, currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-sm text-slate-500">Overdue Invoices</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-red-700 tabular-nums">
            {totals.overdueCount}
          </p>
        </div>
      </section>

      {/* Filters */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice, student, or description..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | FeeStatus)}
          aria-label="Filter by status"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partial">Partial</option>
          <option value="Pending">Pending</option>
          <option value="Overdue">Overdue</option>
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | FeeRecord['category'])}
          aria-label="Filter by category"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-700"
        >
          <option value="all">All Categories</option>
          {FEE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Invoices Table */}
      <div className="no-print bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No fee records match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((f) => {
                  const st = data.students.find((s) => s.id === f.studentId);
                  const balance = Math.max(0, f.amount - f.paidAmount);
                  return (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {f.receiptNo}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {st ? studentFullName(st) : 'Removed Student'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-900">{f.title}</p>
                        <p className="text-xs text-slate-500">
                          {f.category}
                          {f.paymentMethod ? ` · ${f.paymentMethod}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {formatMoney(f.amount, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatMoney(f.paidAmount, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 font-medium tabular-nums whitespace-nowrap">
                        {formatMoney(balance, currency)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatShortDate(f.dueDate)}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap ${STATUS_STYLE[f.status]}`}>
                        {f.status}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {balance > 0 && (
                          <button
                            type="button"
                            onClick={() => openRecordPayment(f)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-navy-800 hover:underline mr-2"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Pay</span>
                          </button>
                        )}
                        {f.paidAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => setReceiptTarget(f)}
                            aria-label={`Print receipt ${f.receiptNo}`}
                            title="View / Print Receipt"
                            className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded mr-0.5"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(f)}
                          aria-label={`Edit ${f.receiptNo}`}
                          className="p-1.5 text-slate-400 hover:text-navy-800 hover:bg-slate-100 rounded"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(f)}
                          aria-label={`Delete ${f.receiptNo}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded ml-0.5"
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

      {/* Add / Edit Fee Modal */}
      <Modal
        open={feeModalOpen}
        onClose={() => setFeeModalOpen(false)}
        title={editing ? 'Edit Invoice' : 'Create Fee Invoice'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Student</span>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              required
            >
              {data.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {studentFullName(s)} ({s.studentCode} · Grade {s.grade})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Description</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Semester 1 Tuition"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FeeRecord['category'])}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                {FEE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Amount ({currency})</span>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Paid ({currency})</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Due Date</span>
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
            <span className="font-medium text-slate-700">Note (optional)</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </label>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setFeeModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              {editing ? 'Save Changes' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title="Record Payment"
        subtitle={
          paymentTarget
            ? `${paymentTarget.receiptNo} · Balance: ${formatMoney(
                Math.max(0, paymentTarget.amount - paymentTarget.paidAmount),
                currency
              )}`
            : undefined
        }
        maxWidth="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Payment Amount ({currency})</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={
                paymentTarget
                  ? Math.max(0.01, paymentTarget.amount - paymentTarget.paidAmount)
                  : undefined
              }
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md font-mono text-sm"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as NonNullable<FeeRecord['paymentMethod']>)
              }
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setPaymentTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
            >
              Record & Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Official Payment Receipt */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="Official Payment Receipt"
        maxWidth="md"
      >
        {receiptTarget && (
          <div className="space-y-5">
            <div className="print-sheet p-5 border border-slate-200 rounded-md space-y-4 bg-white text-slate-900">
              <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold">{data.settings.schoolName}</h3>
                  <p className="text-xs text-slate-500">
                    {data.settings.district} · {data.settings.officePhone}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-mono font-semibold text-navy-800">{receiptTarget.receiptNo}</p>
                  <p className="text-slate-500">
                    {receiptTarget.paidDate || getTodayISO()} ·{' '}
                    {toEthiopianDate(receiptTarget.paidDate || getTodayISO()).formatted}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Student</p>
                  <p className="font-medium">
                    {receiptStudent ? studentFullName(receiptStudent) : 'Student'}
                  </p>
                  <p className="text-xs font-mono text-slate-500">
                    {receiptStudent?.studentCode ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Payment Method</p>
                  <p className="font-medium">{receiptTarget.paymentMethod || 'Cash'}</p>
                  <p className="text-xs text-slate-500">Category: {receiptTarget.category}</p>
                </div>
              </div>
              <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">{receiptTarget.title}</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(receiptTarget.amount, currency)}
                  </span>
                </div>
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Amount Paid</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(receiptTarget.paidAmount, currency)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold border-t border-slate-200 pt-2">
                  <span>Remaining Balance</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(
                      Math.max(0, receiptTarget.amount - receiptTarget.paidAmount),
                      currency
                    )}
                  </span>
                </div>
              </div>
              <div className="pt-6 grid grid-cols-2 gap-6 text-center text-xs text-slate-500">
                <div className="border-t border-slate-300 pt-1.5">Cashier / Accountant</div>
                <div className="border-t border-slate-300 pt-1.5">Official Stamp</div>
              </div>
            </div>
            <div className="no-print flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && onDeleteFee(deleteTarget.id)}
        title="Delete Invoice"
        description={
          deleteTarget
            ? `Delete invoice ${deleteTarget.receiptNo} (${deleteTarget.title}) permanently?`
            : ''
        }
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
