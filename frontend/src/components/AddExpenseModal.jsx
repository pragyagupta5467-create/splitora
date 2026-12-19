import { useEffect, useMemo, useRef, useState } from 'react';
import { EXPENSE_CATEGORIES } from '../utils/categories';
import {
  formatPaise,
  paiseToDecimalString,
  parseRupeesToPaise,
  previewEqualSplit,
  previewExactSplit,
  previewPercentageSplit,
  previewSharesSplit,
} from '../utils/money';
import { createRecurringExpense } from '../services/recurringService';
import AlertBanner from './AlertBanner';
import PaymentStatusBadge from './PaymentStatusBadge';
import Spinner from './Spinner';
import UserAvatar from './UserAvatar';

function toDateInputValue(rawDate) {
  const d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().split('T')[0];
  }
  return d.toISOString().split('T')[0];
}

export default function AddExpenseModal({
  isOpen,
  onClose,
  groups = [],
  fixedGroup = null,
  currentUserId,
  editingExpense = null,
  onSaveExpense,
  onUpdateExpense,
  onRecurringCreated,
  onPayRequest,
}) {
  const availableGroups = useMemo(
    () => (fixedGroup ? [fixedGroup] : groups),
    [fixedGroup, groups]
  );

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Food & Dining');
  const [expenseDate, setExpenseDate] = useState(() => toDateInputValue());
  const [amountInput, setAmountInput] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState('equal');
  const [participantIds, setParticipantIds] = useState([]);
  const [exactInputs, setExactInputs] = useState({});
  const [percentageInputs, setPercentageInputs] = useState({});
  const [shareInputs, setShareInputs] = useState({});

  // Optional recurring schedule when creating an expense
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState('monthly');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedResult, setSavedResult] = useState(null);
  const submitLockRef = useRef(false);

  const isEditMode = Boolean(editingExpense);

  const activeGroup = useMemo(
    () => availableGroups.find((g) => g.id === selectedGroupId) || availableGroups[0] || null,
    [availableGroups, selectedGroupId]
  );
  const members = activeGroup?.members || [];

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setSavedResult(null);
    setIsRecurring(false);
    setFrequency('monthly');
    submitLockRef.current = false;

    const initialGroup = fixedGroup || availableGroups[0] || null;
    const grpMembers = initialGroup?.members || [];

    if (editingExpense) {
      setSelectedGroupId(initialGroup?.id || '');
      setDescription(editingExpense.description || '');
      setCategory(editingExpense.category || 'Food & Dining');
      setExpenseDate(toDateInputValue(editingExpense.expenseDate || editingExpense.createdAt));
      setAmountInput(paiseToDecimalString(editingExpense.amount));
      setPaidBy(editingExpense.paidBy?.id || currentUserId || grpMembers[0]?.id || '');

      const mode = editingExpense.splitType || 'equal';
      setSplitType(mode);

      const activeParticipantIds = (editingExpense.splits || []).map((s) => s.user?.id).filter(Boolean);
      setParticipantIds(
        activeParticipantIds.length >= 2 ? activeParticipantIds : grpMembers.map((m) => m.id)
      );

      const nextExact = {};
      const nextPercent = {};
      const nextShares = {};
      for (const s of editingExpense.splits || []) {
        const uid = s.user?.id;
        if (!uid) continue;
        nextExact[uid] = paiseToDecimalString(s.amount);
        if (editingExpense.splitMeta?.percentages?.[uid] !== undefined) {
          nextPercent[uid] = String(editingExpense.splitMeta.percentages[uid]);
        }
        if (editingExpense.splitMeta?.shares?.[uid] !== undefined) {
          nextShares[uid] = String(editingExpense.splitMeta.shares[uid]);
        }
      }
      setExactInputs(nextExact);
      setPercentageInputs(nextPercent);
      setShareInputs(nextShares);
      return;
    }

    setDescription('');
    setCategory('Food & Dining');
    setExpenseDate(toDateInputValue());
    setAmountInput('');
    setSplitType('equal');
    setExactInputs({});
    setPercentageInputs({});
    setShareInputs({});

    if (initialGroup) {
      setSelectedGroupId(initialGroup.id);
      const defaultPayer =
        grpMembers.find((m) => m.id === currentUserId)?.id || grpMembers[0]?.id || '';
      setPaidBy(defaultPayer);
      setParticipantIds(grpMembers.map((m) => m.id));
      const initialShares = {};
      for (const m of grpMembers) {
        initialShares[m.id] = '1';
      }
      setShareInputs(initialShares);
    } else {
      setSelectedGroupId('');
      setPaidBy('');
      setParticipantIds([]);
    }
  }, [isOpen, fixedGroup, availableGroups, currentUserId, editingExpense]);

  function seedDefaultSplitInputs(nextMembers, nextType, paise) {
    if (nextMembers.length === 0) return;
    if (nextType === 'shares') {
      setShareInputs((prev) => {
        const next = { ...prev };
        for (const m of nextMembers) {
          if (next[m.id] === undefined || next[m.id] === '') next[m.id] = '1';
        }
        return next;
      });
    } else if (nextType === 'percentage') {
      setPercentageInputs((prev) => {
        const hasExisting = nextMembers.some((m) => prev[m.id] !== undefined && prev[m.id] !== '');
        if (hasExisting) return prev;
        const baseBps = Math.floor(10000 / nextMembers.length);
        const remBps = 10000 % nextMembers.length;
        const next = {};
        nextMembers.forEach((m, idx) => {
          const bps = idx < remBps ? baseBps + 1 : baseBps;
          next[m.id] = (bps / 100).toString();
        });
        return next;
      });
    } else if (nextType === 'exact' && paise) {
      setExactInputs((prev) => {
        const hasExisting = nextMembers.some((m) => prev[m.id] !== undefined && prev[m.id] !== '');
        if (hasExisting) return prev;
        const equalArr = previewEqualSplit(paise, nextMembers.length);
        const next = {};
        nextMembers.forEach((m, idx) => {
          next[m.id] = paiseToDecimalString(equalArr[idx]);
        });
        return next;
      });
    }
  }

  function handleGroupChange(newGroupId) {
    setSelectedGroupId(newGroupId);
    const nextGroup = availableGroups.find((g) => g.id === newGroupId);
    const grpMembers = nextGroup?.members || [];
    const defaultPayer =
      grpMembers.find((m) => m.id === currentUserId)?.id || grpMembers[0]?.id || '';
    setPaidBy(defaultPayer);
    setParticipantIds(grpMembers.map((m) => m.id));
    setExactInputs({});
    setPercentageInputs({});
    const nextShares = {};
    for (const m of grpMembers) nextShares[m.id] = '1';
    setShareInputs(nextShares);
    setError('');
  }

  function handleSplitTypeChange(nextType) {
    setSplitType(nextType);
    setError('');
    const ordered = members.filter((m) => participantIds.includes(m.id));
    const parsed = amountInput.trim() ? parseRupeesToPaise(amountInput) : null;
    seedDefaultSplitInputs(ordered, nextType, parsed?.paise || null);
  }

  function toggleParticipant(memberId) {
    setParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  }

  function handleSelectAllParticipants() {
    setParticipantIds(members.map((m) => m.id));
  }

  if (!isOpen) return null;

  // Preserve member order from group for deterministic preview matching backend
  const orderedParticipants = members.filter((m) => participantIds.includes(m.id));
  const parsedPreview = amountInput.trim() ? parseRupeesToPaise(amountInput) : null;

  let splitPreview = [];
  let previewWarning = null;
  if (parsedPreview?.paise && orderedParticipants.length >= 2) {
    if (splitType === 'equal') {
      splitPreview = previewEqualSplit(parsedPreview.paise, orderedParticipants.length);
    } else if (splitType === 'exact') {
      const res = previewExactSplit(parsedPreview.paise, orderedParticipants, exactInputs);
      splitPreview = res.amounts;
      previewWarning = res.error;
    } else if (splitType === 'percentage') {
      const res = previewPercentageSplit(
        parsedPreview.paise,
        orderedParticipants,
        percentageInputs
      );
      splitPreview = res.amounts;
      previewWarning = res.error;
    } else if (splitType === 'shares') {
      const res = previewSharesSplit(parsedPreview.paise, orderedParticipants, shareInputs);
      splitPreview = res.amounts;
      previewWarning = res.error;
    }
  }

  const remainderCount =
    splitType === 'equal' && parsedPreview?.paise && orderedParticipants.length >= 2
      ? parsedPreview.paise % orderedParticipants.length
      : 0;
  const payerObj = members.find((m) => m.id === paidBy);

  function buildSplitPayload(paise) {
    const ids = orderedParticipants.map((m) => m.id);
    if (splitType === 'equal') {
      return { splitType: 'equal', participantIds: ids };
    }
    if (splitType === 'exact') {
      const { error: exactErr } = previewExactSplit(paise, orderedParticipants, exactInputs);
      if (exactErr) throw new Error(exactErr);
      const exactAmounts = {};
      for (const m of orderedParticipants) {
        const parsed = parseRupeesToPaise(exactInputs[m.id] ?? '0', { minPaise: 0 });
        if (parsed.error) throw new Error(parsed.error);
        exactAmounts[m.id] = parsed.paise;
      }
      return { splitType: 'exact', participantIds: ids, exactAmounts };
    }
    if (splitType === 'percentage') {
      const { error: pctErr } = previewPercentageSplit(paise, orderedParticipants, percentageInputs);
      if (pctErr) throw new Error(pctErr);
      const percentages = {};
      for (const m of orderedParticipants) {
        percentages[m.id] = percentageInputs[m.id] ?? '0';
      }
      return { splitType: 'percentage', participantIds: ids, percentages };
    }

    const { error: shareErr } = previewSharesSplit(paise, orderedParticipants, shareInputs);
    if (shareErr) throw new Error(shareErr);
    const shares = {};
    for (const m of orderedParticipants) {
      shares[m.id] = shareInputs[m.id] ?? '1';
    }
    return { splitType: 'shares', participantIds: ids, shares };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    setError('');

    if (!activeGroup) {
      setError('Please select a group first.');
      return;
    }

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Please enter an expense description.');
      return;
    }

    const { paise, error: amountError } = parseRupeesToPaise(amountInput);
    if (amountError) {
      setError(amountError);
      return;
    }

    if (!paidBy) {
      setError('Please select who paid for this expense.');
      return;
    }

    if (orderedParticipants.length < 2) {
      setError('Select at least 2 participating members to split this expense.');
      return;
    }

    let splitPayload;
    try {
      splitPayload = buildSplitPayload(paise);
    } catch (validationErr) {
      setError(validationErr.message);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        description: trimmedDesc,
        category,
        amount: paise,
        paidBy,
        expenseDate,
        ...splitPayload,
      };

      if (isEditMode && onUpdateExpense) {
        await onUpdateExpense(activeGroup.id, editingExpense.id, payload);
        onClose();
        return;
      }

      if (isRecurring) {
        const createdRule = await createRecurringExpense({
          groupId: activeGroup.id,
          ...payload,
          frequency,
          startDate: expenseDate,
        });
        if (onRecurringCreated) {
          await onRecurringCreated(createdRule);
        }
        onClose();
        return;
      }

      const result = await onSaveExpense(activeGroup.id, payload);
      setSavedResult(result);
    } catch (err) {
      setError(err.message || 'Failed to save expense.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  function handleResetForAnother() {
    setSavedResult(null);
    setDescription('');
    setAmountInput('');
    setError('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-expense-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="add-expense-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              {savedResult
                ? 'Expense Saved & Split'
                : isEditMode
                  ? 'Edit Expense'
                  : 'Add Expense'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {savedResult
                ? 'Balances updated and payment requests generated in MongoDB.'
                : 'Enter an expense, pick split method, and preview exact paise shares.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {savedResult ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    {savedResult.expense.description}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                    Paid by {savedResult.expense.paidBy?.name} · Split ({savedResult.expense.splitType})
                    among {savedResult.expense.splits?.length} members
                  </p>
                </div>
                <span className="text-lg font-bold text-emerald-800 tabular-nums dark:text-emerald-200">
                  {formatPaise(savedResult.expense.amount)}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Generated Payment Requests ({savedResult.paymentRequests?.length || 0})
              </h3>
              {(savedResult.paymentRequests || []).length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  No payment requests owed.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {savedResult.paymentRequests.map((reqItem) => {
                    const isMyDebt = reqItem.fromUser?.id === currentUserId;
                    return (
                      <div
                        key={reqItem.id}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-navy-950/60 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {reqItem.fromUser?.name} owes {reqItem.toUser?.name}
                            </span>
                            <PaymentStatusBadge status={reqItem.status} />
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            Ref: {reqItem.transactionRef}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 sm:justify-end">
                          <span className="text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                            {formatPaise(reqItem.amount)}
                          </span>
                          {isMyDebt && onPayRequest && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onPayRequest(reqItem);
                              }}
                              className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-lavender-500"
                            >
                              Pay Now
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleResetForAnother}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
              >
                + Add another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-lavender-500"
              >
                Done
              </button>
            </div>
          </div>
        ) : availableGroups.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-navy-950">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Create a group first
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              You need at least one group with 2 or more registered members before adding an expense.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white dark:bg-lavender-500"
            >
              Got it
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

            {/* Select Group + Split Method */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="modal-expense-group"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Group
                </label>
                <select
                  id="modal-expense-group"
                  value={activeGroup?.id || ''}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  disabled={Boolean(fixedGroup) || isEditMode || submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white dark:disabled:bg-slate-800"
                >
                  {availableGroups.map((grp) => (
                    <option key={grp.id} value={grp.id}>
                      {grp.name} ({grp.members?.length || 0} members)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="modal-expense-split-type"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Split Method
                </label>
                <select
                  id="modal-expense-split-type"
                  value={splitType}
                  onChange={(e) => handleSplitTypeChange(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-lavender-200 bg-lavender-50/70 px-3 py-2.5 text-sm font-medium text-lavender-950 focus:border-lavender-500 focus:outline-none dark:border-lavender-500/30 dark:bg-lavender-500/10 dark:text-lavender-100"
                >
                  <option value="equal">Equal Split</option>
                  <option value="exact">Exact Amounts (₹)</option>
                  <option value="percentage">Percentage (%)</option>
                  <option value="shares">By Shares (weights)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="modal-expense-desc"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Expense Title / Description
                </label>
                <input
                  id="modal-expense-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Dinner at Bistro, Airport cab"
                  maxLength={160}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="modal-expense-date"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Date
                </label>
                <input
                  id="modal-expense-date"
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="modal-expense-amount"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Total Amount (₹)
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-slate-500">
                    ₹
                  </span>
                  <input
                    id="modal-expense-amount"
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="900.00"
                    disabled={submitting}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-8 pr-3 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-expense-paid-by"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Paid By
                </label>
                <select
                  id="modal-expense-paid-by"
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} {member.id === currentUserId ? '(You)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="modal-expense-category"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Category
                </label>
                <select
                  id="modal-expense-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Participating Members */}
            <div>
              <div className="flex items-center justify-between">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Participating Members ({orderedParticipants.length} of {members.length})
                </span>
                {orderedParticipants.length < members.length && (
                  <button
                    type="button"
                    onClick={handleSelectAllParticipants}
                    className="text-xs font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
                  >
                    Select all
                  </button>
                )}
              </div>

              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {members.map((member) => {
                  const checked = participantIds.includes(member.id);
                  return (
                    <div
                      key={member.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                        checked
                          ? 'border-lavender-500 bg-lavender-50/50 dark:border-lavender-400 dark:bg-lavender-500/10'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-navy-950/60'
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(member.id)}
                          disabled={submitting}
                          className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
                        />
                        <UserAvatar name={member.name} size="sm" />
                        <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                          {member.name}
                          {member.id === currentUserId ? ' (You)' : ''}
                        </span>
                      </label>

                      {checked && splitType === 'exact' && (
                        <input
                          type="text"
                          inputMode="decimal"
                          value={exactInputs[member.id] ?? ''}
                          onChange={(e) =>
                            setExactInputs((p) => ({ ...p, [member.id]: e.target.value }))
                          }
                          placeholder="₹0.00"
                          aria-label={`Exact amount for ${member.name}`}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs text-slate-900 tabular-nums focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-900 dark:text-white"
                        />
                      )}

                      {checked && splitType === 'percentage' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={percentageInputs[member.id] ?? ''}
                            onChange={(e) =>
                              setPercentageInputs((p) => ({ ...p, [member.id]: e.target.value }))
                            }
                            placeholder="0"
                            aria-label={`Percentage for ${member.name}`}
                            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs text-slate-900 tabular-nums focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-900 dark:text-white"
                          />
                          <span className="text-[11px] text-slate-400">%</span>
                        </div>
                      )}

                      {checked && splitType === 'shares' && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={shareInputs[member.id] ?? '1'}
                            onChange={(e) =>
                              setShareInputs((p) => ({ ...p, [member.id]: e.target.value }))
                            }
                            placeholder="1"
                            aria-label={`Shares for ${member.name}`}
                            className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs text-slate-900 tabular-nums focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-900 dark:text-white"
                          />
                          <span className="text-[10px] text-slate-400">sh</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {!isEditMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-navy-950/60">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    disabled={submitting}
                    className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
                  />
                  <span>Schedule as recurring expense (rent, bills, subscriptions)</span>
                </label>

                {isRecurring && (
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    disabled={submitting}
                    aria-label="Recurrence frequency"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                )}
              </div>
            )}

            {/* Live Split Preview & Breakdown */}
            <div className="rounded-xl border border-lavender-200 bg-lavender-50/60 p-4 dark:border-lavender-500/30 dark:bg-lavender-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-lavender-950 dark:text-lavender-100">
                  Live Split Preview ({splitType})
                </p>
                {remainderCount > 0 && (
                  <span className="rounded-md bg-lavender-200/70 px-2 py-0.5 text-[10px] font-semibold text-lavender-800 dark:bg-lavender-500/30 dark:text-lavender-200">
                    +{remainderCount}p remainder distributed
                  </span>
                )}
              </div>

              {previewWarning ? (
                <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {previewWarning}
                </p>
              ) : splitPreview.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {orderedParticipants.length < 2
                    ? 'Select at least 2 participating members to calculate shares.'
                    : 'Enter a valid amount (₹1.00 – ₹1,00,000.00) to preview exact shares.'}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-lavender-200/70 bg-white/80 p-2.5 text-xs dark:border-lavender-500/20 dark:bg-navy-900/80">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">Who paid</span>
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {payerObj?.name || 'Member'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400">Participants</span>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {orderedParticipants.length} members
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase text-slate-400">Total</span>
                      <p className="font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatPaise(parsedPreview.paise)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {orderedParticipants.map((member, idx) => {
                      const isPayer = member.id === paidBy;
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between rounded-lg border border-lavender-200/70 bg-white px-3 py-1.5 text-xs dark:border-lavender-500/20 dark:bg-navy-900"
                        >
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {member.name}
                            {splitType === 'equal' && idx < remainderCount && (
                              <span className="ml-1 text-[10px] text-lavender-600 dark:text-lavender-300">
                                (+1p)
                              </span>
                            )}
                            <span className="ml-2 text-[11px] text-slate-400">
                              {isPayer
                                ? 'own share'
                                : `owes ${payerObj?.name?.split(' ')[0] || 'payer'}`}
                            </span>
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              isPayer
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatPaise(splitPreview[idx])}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(previewWarning)}
                className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
              >
                {submitting && <Spinner size="sm" className="border-white/40 border-t-white" />}
                <span>
                  {submitting
                    ? 'Saving...'
                    : isEditMode
                      ? 'Save Changes'
                      : isRecurring
                        ? 'Save Recurring Expense'
                        : 'Save Expense'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
