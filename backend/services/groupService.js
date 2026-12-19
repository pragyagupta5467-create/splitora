const mongoose = require('mongoose');
const Group = require('../models/Group');
const { GROUP_ICONS } = require('../models/Group');
const User = require('../models/User');
const Expense = require('../models/Expense');
const { EXPENSE_CATEGORIES } = require('../models/Expense');
const ExpenseShare = require('../models/ExpenseShare');
const PaymentRequest = require('../models/PaymentRequest');
const Settlement = require('../models/Settlement');
const AppError = require('../utils/appError');
const { MAX_AMOUNT_PAISE, formatPaise } = require('../utils/money');
const { computeExpenseSplits } = require('./splitService');
const { calculateMemberBalances, calculateWhoPaysWhom } = require('./balanceService');
const paymentService = require('./paymentService');

function ensureValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
}

function formatUserSummary(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

/**
 * Fetches a group by ID and verifies the requesting user is a member.
 * Returns HTTP 400 on invalid ObjectId, 404 if missing, 403 if non-member.
 */
async function getAuthorizedGroup(groupId, userId) {
  ensureValidObjectId(groupId, 'group ID');

  const group = await Group.findById(groupId)
    .populate('members', 'name email')
    .populate('createdBy', 'name email');

  if (!group) {
    throw new AppError('Group not found', 404);
  }

  const isMember = group.members.some((member) => member._id.toString() === userId);
  if (!isMember) {
    throw new AppError('You are not a member of this group', 403);
  }

  return group;
}

async function createGroup({ name, icon, memberIds, creatorId }) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    throw new AppError('Group name is required', 400);
  }

  let resolvedIcon = 'wallet';
  if (icon !== undefined && icon !== null && icon !== '') {
    if (typeof icon !== 'string' || !GROUP_ICONS.includes(icon)) {
      throw new AppError(`Group icon must be one of: ${GROUP_ICONS.join(', ')}`, 400);
    }
    resolvedIcon = icon;
  }

  const rawIds = Array.isArray(memberIds) ? memberIds : [];
  for (const id of rawIds) {
    ensureValidObjectId(id, 'member user ID');
  }

  // Group creator automatically becomes a member; deduplicate preserving order
  const uniqueIdSet = new Set([creatorId.toString(), ...rawIds.map((id) => id.toString())]);
  const finalMemberIds = Array.from(uniqueIdSet);

  if (finalMemberIds.length < 2) {
    throw new AppError('A group must have at least 2 members', 400);
  }

  const foundUsers = await User.find({ _id: { $in: finalMemberIds } }).select('_id');
  if (foundUsers.length !== finalMemberIds.length) {
    throw new AppError('One or more selected members do not exist', 400);
  }

  const group = await Group.create({
    name: trimmedName,
    icon: resolvedIcon,
    createdBy: creatorId,
    members: finalMemberIds,
  });

  const populated = await Group.findById(group._id)
    .populate('members', 'name email')
    .populate('createdBy', 'name email');

  return formatGroupSummary(populated, 0, 0);
}

function formatGroupSummary(group, expenseCount = 0, totalSpentPaise = 0, myBalancePaise = 0) {
  return {
    id: group._id.toString(),
    name: group.name,
    icon: group.icon || 'wallet',
    createdBy: formatUserSummary(group.createdBy),
    members: group.members.map(formatUserSummary),
    expenseCount,
    totalSpentPaise,
    myBalancePaise,
    createdAt: group.createdAt,
  };
}

async function getGroupsForUser(userId) {
  const groups = await Group.find({ members: userId })
    .populate('members', 'name email')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 });

  if (groups.length === 0) {
    return [];
  }

  const groupIds = groups.map((g) => g._id);
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: { $in: groupIds } }).select('group amount paidBy splits'),
    Settlement.find({ group: { $in: groupIds } }).select('group fromUser toUser amount'),
  ]);

  const expensesByGroup = new Map();
  for (const exp of expenses) {
    const gid = exp.group.toString();
    if (!expensesByGroup.has(gid)) expensesByGroup.set(gid, []);
    expensesByGroup.get(gid).push(exp);
  }

  const settlementsByGroup = new Map();
  for (const s of settlements) {
    const gid = s.group.toString();
    if (!settlementsByGroup.has(gid)) settlementsByGroup.set(gid, []);
    settlementsByGroup.get(gid).push(s);
  }

  return groups.map((group) => {
    const gid = group._id.toString();
    const grpExpenses = expensesByGroup.get(gid) || [];
    const grpSettlements = settlementsByGroup.get(gid) || [];
    const totalSpentPaise = grpExpenses.reduce((sum, e) => sum + e.amount, 0);
    const balances = calculateMemberBalances(group.members, grpExpenses, grpSettlements);
    const myEntry = balances.find((b) => b.user.id === userId.toString());
    return formatGroupSummary(
      group,
      grpExpenses.length,
      totalSpentPaise,
      myEntry ? myEntry.balancePaise : 0
    );
  });
}

async function getGroupDetails(groupId, userId) {
  const group = await getAuthorizedGroup(groupId, userId);

  const [expenses, settlements, paymentRequests] = await Promise.all([
    Expense.find({ group: group._id })
      .populate('paidBy', 'name email')
      .populate('splits.user', 'name email')
      .sort({ expenseDate: -1, createdAt: -1 }),
    Settlement.find({ group: group._id })
      .populate('fromUser', 'name email')
      .populate('toUser', 'name email')
      .sort({ createdAt: -1 }),
    PaymentRequest.find({ group: group._id })
      .populate('group', 'name')
      .populate('fromUser', 'name email upiDetails')
      .populate('toUser', 'name email upiDetails')
      .sort({ createdAt: -1 }),
  ]);

  const balances = calculateMemberBalances(group.members, expenses, settlements);
  const whoPaysWhom = calculateWhoPaysWhom(balances);
  const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amount, 0);
  const myBalanceEntry = balances.find((b) => b.user.id === userId.toString());

  return {
    group: formatGroupSummary(
      group,
      expenses.length,
      totalSpentPaise,
      myBalanceEntry ? myBalanceEntry.balancePaise : 0
    ),
    balances,
    whoPaysWhom,
    expenses: expenses.map((expense) => ({
      id: expense._id.toString(),
      description: expense.description,
      category: expense.category || 'General',
      amount: expense.amount,
      expenseDate: expense.expenseDate || expense.createdAt,
      splitType: expense.splitType || 'equal',
      splitMeta: expense.splitMeta || null,
      recurringExpenseId: expense.recurringExpense ? expense.recurringExpense.toString() : null,
      paidBy: formatUserSummary(expense.paidBy),
      splits: expense.splits.map((s) => ({
        user: formatUserSummary(s.user),
        amount: s.amount,
      })),
      createdAt: expense.createdAt,
    })),
    settlements: settlements.map((settlement) => ({
      id: settlement._id.toString(),
      fromUser: formatUserSummary(settlement.fromUser),
      toUser: formatUserSummary(settlement.toUser),
      amount: settlement.amount,
      note: settlement.note,
      verificationMethod: settlement.verificationMethod || 'MANUAL_RECORD',
      transactionRef: settlement.transactionRef || null,
      createdAt: settlement.createdAt,
    })),
    paymentRequests: paymentRequests.map(paymentService.formatPaymentRequest),
  };
}

function validateAndComputeExpensePayload(group, payload) {
  const {
    description,
    category,
    amount,
    paidBy,
    participantIds,
    splitType = 'equal',
    exactAmounts,
    percentages,
    shares,
    expenseDate,
    date,
  } = payload;

  const trimmedDescription = typeof description === 'string' ? description.trim() : '';
  if (!trimmedDescription) {
    throw new AppError('Expense description is required', 400);
  }

  let resolvedCategory = 'General';
  if (category !== undefined && category !== null && category !== '') {
    if (typeof category !== 'string' || !EXPENSE_CATEGORIES.includes(category)) {
      throw new AppError(
        `Category must be one of: ${EXPENSE_CATEGORIES.join(', ')}`,
        400
      );
    }
    resolvedCategory = category;
  }

  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) {
    throw new AppError('Amount must be an integer in paise (e.g. ₹100 = 10000)', 400);
  }

  if (amount < 100 || amount > MAX_AMOUNT_PAISE) {
    throw new AppError('Amount must be between ₹1 and ₹1,00,000', 400);
  }

  if (!paidBy || !mongoose.Types.ObjectId.isValid(paidBy)) {
    throw new AppError('A valid paidBy user ID is required', 400);
  }

  const groupMemberIds = group.members.map((m) => m._id.toString());
  const groupMemberSet = new Set(groupMemberIds);

  const paidByStr = paidBy.toString();
  if (!groupMemberSet.has(paidByStr)) {
    throw new AppError('paidBy user must belong to the group', 400);
  }

  let targetParticipantIds = groupMemberIds;
  if (participantIds !== undefined) {
    if (!Array.isArray(participantIds)) {
      throw new AppError('participantIds must be an array of group member IDs', 400);
    }
    for (const id of participantIds) {
      ensureValidObjectId(id, 'participant user ID');
    }
    const uniqueParticipants = Array.from(new Set(participantIds.map((id) => id.toString())));
    for (const id of uniqueParticipants) {
      if (!groupMemberSet.has(id)) {
        throw new AppError('All participating members must belong to the group', 400);
      }
    }
    if (uniqueParticipants.length < 2) {
      throw new AppError('Select at least 2 participating members to split an expense', 400);
    }
    targetParticipantIds = uniqueParticipants;
  }

  const rawDate = expenseDate !== undefined ? expenseDate : date;
  let resolvedDate = new Date();
  if (rawDate !== undefined && rawDate !== null && rawDate !== '') {
    const parsedDate = new Date(rawDate);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError('Please provide a valid expense date', 400);
    }
    resolvedDate = parsedDate;
  }

  const computed = computeExpenseSplits({
    amountPaise: amount,
    participantIds: targetParticipantIds,
    splitType,
    exactAmounts,
    percentages,
    shares,
  });

  return {
    description: trimmedDescription,
    category: resolvedCategory,
    amount,
    paidByStr,
    expenseDate: resolvedDate,
    targetParticipantIds,
    splitType: computed.splitType,
    splits: computed.splits,
    splitMeta: computed.splitMeta,
  };
}

function formatExpenseDto(populated) {
  return {
    id: populated._id.toString(),
    description: populated.description,
    category: populated.category || 'General',
    amount: populated.amount,
    expenseDate: populated.expenseDate || populated.createdAt,
    splitType: populated.splitType || 'equal',
    splitMeta: populated.splitMeta || null,
    recurringExpenseId: populated.recurringExpense ? populated.recurringExpense.toString() : null,
    paidBy: formatUserSummary(populated.paidBy),
    splits: populated.splits.map((s) => ({
      user: formatUserSummary(s.user),
      amount: s.amount,
    })),
    createdAt: populated.createdAt,
  };
}

async function createPersistedExpenseForGroup({
  group,
  validated,
  recurringExpenseId = null,
  scheduledFor = null,
}) {
  const expense = await Expense.create({
    group: group._id,
    description: validated.description,
    category: validated.category,
    amount: validated.amount,
    paidBy: validated.paidByStr,
    expenseDate: validated.expenseDate,
    splitType: validated.splitType,
    splits: validated.splits,
    splitMeta: validated.splitMeta,
    recurringExpense: recurringExpenseId,
    scheduledFor,
  });

  const paidByUser = await User.findById(validated.paidByStr).select('name email upiDetails');
  const createdRequests = await paymentService.createSharesAndPaymentRequestsForExpense({
    group,
    expense,
    paidByUser,
  });

  const populated = await Expense.findById(expense._id)
    .populate('paidBy', 'name email')
    .populate('splits.user', 'name email');

  const populatedRequests = createdRequests.length
    ? await PaymentRequest.find({ _id: { $in: createdRequests.map((r) => r._id) } })
        .populate('group', 'name')
        .populate('fromUser', 'name email upiDetails')
        .populate('toUser', 'name email upiDetails')
    : [];

  return {
    expense: formatExpenseDto(populated),
    paymentRequests: populatedRequests.map(paymentService.formatPaymentRequest),
  };
}

async function addExpenseToGroup({ groupId, userId, ...payload }) {
  const group = await getAuthorizedGroup(groupId, userId);
  const validated = validateAndComputeExpensePayload(group, payload);
  return createPersistedExpenseForGroup({ group, validated });
}

async function updateExpenseInGroup({ groupId, expenseId, userId, ...payload }) {
  const group = await getAuthorizedGroup(groupId, userId);
  ensureValidObjectId(expenseId, 'expense ID');

  const existingExpense = await Expense.findOne({ _id: expenseId, group: group._id });
  if (!existingExpense) {
    throw new AppError('Expense not found in this group', 404);
  }

  const validated = validateAndComputeExpensePayload(group, {
    ...payload,
    expenseDate:
      payload.expenseDate !== undefined || payload.date !== undefined
        ? payload.expenseDate ?? payload.date
        : existingExpense.expenseDate || existingExpense.createdAt,
  });

  await paymentService.cleanupExpensePaymentRecords(existingExpense._id, 'edit');

  existingExpense.description = validated.description;
  existingExpense.category = validated.category;
  existingExpense.amount = validated.amount;
  existingExpense.paidBy = validated.paidByStr;
  existingExpense.expenseDate = validated.expenseDate;
  existingExpense.splitType = validated.splitType;
  existingExpense.splits = validated.splits;
  existingExpense.splitMeta = validated.splitMeta;
  await existingExpense.save();

  const paidByUser = await User.findById(validated.paidByStr).select('name email upiDetails');
  const createdRequests = await paymentService.createSharesAndPaymentRequestsForExpense({
    group,
    expense: existingExpense,
    paidByUser,
  });

  const populated = await Expense.findById(existingExpense._id)
    .populate('paidBy', 'name email')
    .populate('splits.user', 'name email');

  const populatedRequests = createdRequests.length
    ? await PaymentRequest.find({ _id: { $in: createdRequests.map((r) => r._id) } })
        .populate('group', 'name')
        .populate('fromUser', 'name email upiDetails')
        .populate('toUser', 'name email upiDetails')
    : [];

  return {
    expense: formatExpenseDto(populated),
    paymentRequests: populatedRequests.map(paymentService.formatPaymentRequest),
  };
}

async function deleteExpenseFromGroup({ groupId, expenseId, userId }) {
  const group = await getAuthorizedGroup(groupId, userId);
  ensureValidObjectId(expenseId, 'expense ID');

  const existingExpense = await Expense.findOne({ _id: expenseId, group: group._id });
  if (!existingExpense) {
    throw new AppError('Expense not found in this group', 404);
  }

  await paymentService.cleanupExpensePaymentRecords(existingExpense._id, 'delete');
  await Expense.deleteOne({ _id: existingExpense._id });

  return { deletedExpenseId: existingExpense._id.toString() };
}

async function addMemberToGroup({ groupId, userId, memberId }) {
  const group = await getAuthorizedGroup(groupId, userId);
  ensureValidObjectId(memberId, 'member user ID');

  const memberStr = memberId.toString();
  if (group.members.some((m) => m._id.toString() === memberStr)) {
    throw new AppError('User is already a member of this group', 400);
  }

  const candidateUser = await User.findById(memberStr).select('_id name email');
  if (!candidateUser) {
    throw new AppError('Selected user does not exist', 404);
  }

  const updated = await Group.findByIdAndUpdate(
    group._id,
    { $addToSet: { members: candidateUser._id } },
    { new: true }
  )
    .populate('members', 'name email')
    .populate('createdBy', 'name email');

  return formatGroupSummary(updated, 0, 0, 0);
}

async function removeMemberFromGroup({ groupId, userId, memberId }) {
  const group = await getAuthorizedGroup(groupId, userId);
  ensureValidObjectId(memberId, 'member user ID');

  if (group.createdBy._id.toString() !== userId) {
    throw new AppError('Only the group creator can remove members', 403);
  }

  const memberStr = memberId.toString();
  if (memberStr === group.createdBy._id.toString()) {
    throw new AppError('Group creator cannot be removed from the group', 400);
  }

  if (!group.members.some((m) => m._id.toString() === memberStr)) {
    throw new AppError('User is not a member of this group', 404);
  }

  if (group.members.length <= 2) {
    throw new AppError('A group must keep at least 2 members', 400);
  }

  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }).select('amount paidBy splits'),
    Settlement.find({ group: group._id }).select('fromUser toUser amount'),
  ]);

  const balances = calculateMemberBalances(group.members, expenses, settlements);
  const memberBalance = balances.find((b) => b.user.id === memberStr);
  if (memberBalance && memberBalance.balancePaise !== 0) {
    throw new AppError(
      'Member has an unsettled balance and must settle up before leaving the group',
      400
    );
  }

  const updated = await Group.findByIdAndUpdate(
    group._id,
    { $pull: { members: memberStr } },
    { new: true }
  )
    .populate('members', 'name email')
    .populate('createdBy', 'name email');

  return formatGroupSummary(updated, expenses.length, 0, 0);
}

async function recordSettlement({ groupId, userId, fromUser, toUser, amount, note, paymentRequestId }) {
  const group = await getAuthorizedGroup(groupId, userId);

  if (!fromUser || !mongoose.Types.ObjectId.isValid(fromUser)) {
    throw new AppError('A valid payer (fromUser) is required', 400);
  }
  if (!toUser || !mongoose.Types.ObjectId.isValid(toUser)) {
    throw new AppError('A valid recipient (toUser) is required', 400);
  }

  const fromStr = fromUser.toString();
  const toStr = toUser.toString();

  if (fromStr === toStr) {
    throw new AppError('Payer and recipient cannot be the same member', 400);
  }

  const memberIdSet = new Set(group.members.map((m) => m._id.toString()));
  if (!memberIdSet.has(fromStr) || !memberIdSet.has(toStr)) {
    throw new AppError('Both settlement users must belong to the group', 400);
  }

  if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) {
    throw new AppError('Settlement amount must be an integer in paise', 400);
  }

  if (amount < 1 || amount > MAX_AMOUNT_PAISE) {
    throw new AppError('Settlement amount must be between ₹0.01 and ₹1,00,000', 400);
  }

  let linkedRequest = null;
  if (paymentRequestId) {
    if (!mongoose.Types.ObjectId.isValid(paymentRequestId)) {
      throw new AppError('Invalid paymentRequestId', 400);
    }
    linkedRequest = await PaymentRequest.findById(paymentRequestId);
    if (!linkedRequest || linkedRequest.group.toString() !== group._id.toString()) {
      throw new AppError('Linked payment request not found in this group', 404);
    }
    if (linkedRequest.status === 'PAID') {
      throw new AppError('This payment request has already been settled', 409);
    }
  }

  const settlement = await Settlement.create({
    group: group._id,
    fromUser: fromStr,
    toUser: toStr,
    amount,
    note: typeof note === 'string' && note.trim() ? note.trim() : 'Settlement payment',
    paymentRequest: linkedRequest ? linkedRequest._id : null,
    transactionRef: linkedRequest ? linkedRequest.transactionRef : null,
    verificationMethod: 'MANUAL_RECORD',
  });

  if (linkedRequest) {
    linkedRequest.status = 'PAID';
    linkedRequest.settlement = settlement._id;
    linkedRequest.settledAt = new Date();
    await linkedRequest.save();
    if (linkedRequest.expenseShare) {
      await ExpenseShare.findByIdAndUpdate(linkedRequest.expenseShare, {
        $set: { status: 'SETTLED' },
      });
    }
  }

  const populated = await Settlement.findById(settlement._id)
    .populate('fromUser', 'name email')
    .populate('toUser', 'name email');

  return {
    id: populated._id.toString(),
    fromUser: formatUserSummary(populated.fromUser),
    toUser: formatUserSummary(populated.toUser),
    amount: populated.amount,
    note: populated.note,
    createdAt: populated.createdAt,
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

async function exportGroupExpensesCsv(groupId, userId) {
  const group = await getAuthorizedGroup(groupId, userId);
  const expenses = await Expense.find({ group: group._id })
    .populate('paidBy', 'name email')
    .populate('splits.user', 'name email')
    .sort({ expenseDate: -1, createdAt: -1 });

  const header = ['Date', 'Description', 'Category', 'Paid By', 'Amount (INR)', 'Split Breakdown', 'Split Method']
    .map(escapeCsvCell)
    .join(',');

  const rows = expenses.map((exp) => {
    const dateStr = new Date(exp.expenseDate || exp.createdAt).toISOString().split('T')[0];
    const amountDecimal = `${Math.floor(exp.amount / 100)}.${String(exp.amount % 100).padStart(2, '0')}`;
    const splitSummary = exp.splits
      .map((s) => `${s.user.name}: ${formatPaise(s.amount)}`)
      .join(' | ');

    return [
      dateStr,
      exp.description,
      exp.category || 'General',
      exp.paidBy.name,
      amountDecimal,
      splitSummary,
      exp.splitType || 'equal',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const slug = group.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'group';

  return {
    filename: `splitora-${slug}-expenses.csv`,
    csv: [header, ...rows].join('\r\n'),
  };
}

async function updateGroupDetails({ groupId, userId, name, icon }) {
  const group = await getAuthorizedGroup(groupId, userId);
  if (group.createdBy._id.toString() !== userId) {
    throw new AppError('Only the group creator can edit group settings', 403);
  }

  let updated = false;
  if (name !== undefined) {
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (!trimmedName || trimmedName.length > 80) {
      throw new AppError('Group name must be between 1 and 80 characters', 400);
    }
    group.name = trimmedName;
    updated = true;
  }

  if (icon !== undefined) {
    if (typeof icon !== 'string' || !GROUP_ICONS.includes(icon)) {
      throw new AppError(`Group icon must be one of: ${GROUP_ICONS.join(', ')}`, 400);
    }
    group.icon = icon;
    updated = true;
  }

  if (!updated) {
    throw new AppError('Provide a group name or icon to update', 400);
  }

  await group.save();
  const populated = await Group.findById(group._id)
    .populate('members', 'name email')
    .populate('createdBy', 'name email');

  return formatGroupSummary(populated, 0, 0, 0);
}

module.exports = {
  getAuthorizedGroup,
  validateAndComputeExpensePayload,
  createPersistedExpenseForGroup,
  createGroup,
  updateGroupDetails,
  getGroupsForUser,
  getGroupDetails,
  addExpenseToGroup,
  updateExpenseInGroup,
  deleteExpenseFromGroup,
  addMemberToGroup,
  removeMemberFromGroup,
  recordSettlement,
  exportGroupExpensesCsv,
};

