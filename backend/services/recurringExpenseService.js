const mongoose = require('mongoose');
const Group = require('../models/Group');
const RecurringExpense = require('../models/RecurringExpense');
const { RECURRING_FREQUENCIES, RECURRING_STATUSES } = require('../models/RecurringExpense');
const AppError = require('../utils/appError');
const groupService = require('./groupService');

const MAX_CATCHUP_OCCURRENCES = 12;

function computeNextRunDate(currentDate, frequency) {
  const next = new Date(currentDate.getTime());
  if (frequency === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  if (frequency === 'monthly') {
    const targetDay = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const daysInNextMonth = new Date(
      Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)
    ).getUTCDate();
    next.setUTCDate(Math.min(targetDay, daysInNextMonth));
    return next;
  }
  throw new AppError(`Unsupported recurrence frequency: ${frequency}`, 400);
}

function formatRecurringExpense(doc) {
  return {
    id: doc._id.toString(),
    group: doc.group?._id
      ? { id: doc.group._id.toString(), name: doc.group.name, icon: doc.group.icon || 'wallet' }
      : { id: doc.group?.toString(), name: 'Group' },
    description: doc.description,
    category: doc.category || 'Utilities & Bills',
    amount: doc.amount,
    paidBy: doc.paidBy?._id
      ? { id: doc.paidBy._id.toString(), name: doc.paidBy.name, email: doc.paidBy.email }
      : { id: doc.paidBy?.toString(), name: 'Member' },
    splitType: doc.splitType || 'equal',
    participantIds: (doc.participantIds || []).map((p) =>
      p?._id ? p._id.toString() : p.toString()
    ),
    splitInputs: doc.splitInputs || null,
    frequency: doc.frequency,
    startDate: doc.startDate,
    nextRunAt: doc.nextRunAt,
    lastRunAt: doc.lastRunAt || null,
    status: doc.status,
    generatedCount: doc.generatedCount || 0,
    lastGeneratedExpenseId: doc.lastGeneratedExpense ? doc.lastGeneratedExpense.toString() : null,
    createdAt: doc.createdAt,
  };
}

function parseStartDate(rawDate) {
  if (!rawDate) return new Date();
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Please provide a valid start date for recurring expense', 400);
  }
  return parsed;
}

async function processSingleRecurringRule(ruleDoc, now = new Date()) {
  let activeRule = ruleDoc;
  let generatedHere = 0;

  while (
    activeRule &&
    activeRule.status === 'ACTIVE' &&
    new Date(activeRule.nextRunAt).getTime() <= now.getTime() &&
    generatedHere < MAX_CATCHUP_OCCURRENCES
  ) {
    const scheduledSlot = new Date(activeRule.nextRunAt);
    const followingSlot = computeNextRunDate(scheduledSlot, activeRule.frequency);

    // Atomic compare-and-set prevents duplicate generation if ticks overlap
    const claimed = await RecurringExpense.findOneAndUpdate(
      {
        _id: activeRule._id,
        status: 'ACTIVE',
        nextRunAt: scheduledSlot,
      },
      {
        $set: {
          nextRunAt: followingSlot,
          lastRunAt: now,
        },
        $inc: { generatedCount: 1 },
      },
      { new: true }
    );

    if (!claimed) {
      break;
    }

    const group = await Group.findById(claimed.group).populate('members', 'name email');
    if (!group || group.members.length < 2) {
      await RecurringExpense.findByIdAndUpdate(claimed._id, { $set: { status: 'PAUSED' } });
      break;
    }

    const memberSet = new Set(group.members.map((m) => m._id.toString()));
    const validParticipants = claimed.participantIds
      .map((id) => id.toString())
      .filter((id) => memberSet.has(id));
    const effectiveParticipants =
      validParticipants.length >= 2 ? validParticipants : group.members.map((m) => m._id.toString());

    const paidById = memberSet.has(claimed.paidBy.toString())
      ? claimed.paidBy.toString()
      : group.members[0]._id.toString();

    const splitInputs = claimed.splitInputs || {};
    let validated;
    try {
      validated = groupService.validateAndComputeExpensePayload(group, {
        description: claimed.description,
        category: claimed.category,
        amount: claimed.amount,
        paidBy: paidById,
        participantIds: effectiveParticipants,
        splitType: claimed.splitType || 'equal',
        exactAmounts: splitInputs.exactAmounts,
        percentages: splitInputs.percentages,
        shares: splitInputs.shares,
        expenseDate: scheduledSlot,
      });
    } catch {
      // Fallback to equal split if member changes invalidated exact/percentage map
      validated = groupService.validateAndComputeExpensePayload(group, {
        description: claimed.description,
        category: claimed.category,
        amount: claimed.amount,
        paidBy: paidById,
        participantIds: effectiveParticipants,
        splitType: 'equal',
        expenseDate: scheduledSlot,
      });
    }

    try {
      const created = await groupService.createPersistedExpenseForGroup({
        group,
        validated,
        recurringExpenseId: claimed._id,
        scheduledFor: scheduledSlot,
      });

      await RecurringExpense.findByIdAndUpdate(claimed._id, {
        $set: { lastGeneratedExpense: created.expense.id },
      });
    } catch (err) {
      if (err?.code === 11000) {
        // Unique (recurringExpense, scheduledFor) index safely blocked duplicate generation
      } else {
        throw err;
      }
    }

    generatedHere += 1;
    activeRule = claimed;
  }

  return generatedHere;
}

async function processDueRecurringExpenses(now = new Date()) {
  const dueRules = await RecurringExpense.find({
    status: 'ACTIVE',
    nextRunAt: { $lte: now },
  }).sort({ nextRunAt: 1 });

  let totalGenerated = 0;
  for (const rule of dueRules) {
    totalGenerated += await processSingleRecurringRule(rule, now);
  }
  return totalGenerated;
}

async function createRecurringExpense({
  userId,
  groupId,
  description,
  category,
  amount,
  paidBy,
  participantIds,
  splitType = 'equal',
  exactAmounts,
  percentages,
  shares,
  frequency,
  startDate,
}) {
  if (!RECURRING_FREQUENCIES.includes(frequency)) {
    throw new AppError(`Frequency must be one of: ${RECURRING_FREQUENCIES.join(', ')}`, 400);
  }

  const group = await groupService.getAuthorizedGroup(groupId, userId);
  const parsedStart = parseStartDate(startDate);

  const validated = groupService.validateAndComputeExpensePayload(group, {
    description,
    category: category || 'Utilities & Bills',
    amount,
    paidBy,
    participantIds,
    splitType,
    exactAmounts,
    percentages,
    shares,
    expenseDate: parsedStart,
  });

  const created = await RecurringExpense.create({
    group: group._id,
    createdBy: userId,
    description: validated.description,
    category: validated.category,
    amount: validated.amount,
    paidBy: validated.paidByStr,
    splitType: validated.splitType,
    participantIds: validated.targetParticipantIds,
    splitInputs:
      validated.splitType === 'equal'
        ? null
        : {
            exactAmounts: exactAmounts || null,
            percentages: percentages || null,
            shares: shares || null,
          },
    frequency,
    startDate: parsedStart,
    nextRunAt: parsedStart,
    status: 'ACTIVE',
  });

  const now = new Date();
  if (parsedStart.getTime() <= now.getTime()) {
    await processSingleRecurringRule(created, now);
  }

  const populated = await RecurringExpense.findById(created._id)
    .populate('group', 'name icon')
    .populate('paidBy', 'name email');

  return formatRecurringExpense(populated);
}

async function listRecurringExpenses(userId, { groupId } = {}) {
  const groups = await Group.find({ members: userId }).select('_id');
  const groupIds = groups.map((g) => g._id);

  if (groupId) {
    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      throw new AppError('Invalid group ID', 400);
    }
    if (!groupIds.some((id) => id.toString() === groupId)) {
      throw new AppError('You are not a member of this group', 403);
    }
  }

  const query = groupId ? { group: groupId } : { group: { $in: groupIds } };
  const rules = await RecurringExpense.find(query)
    .populate('group', 'name icon')
    .populate('paidBy', 'name email')
    .sort({ status: 1, nextRunAt: 1 });

  return rules.map(formatRecurringExpense);
}

async function updateRecurringExpense(recurringId, userId, payload) {
  if (!mongoose.Types.ObjectId.isValid(recurringId)) {
    throw new AppError('Invalid recurring expense ID', 400);
  }

  const existing = await RecurringExpense.findById(recurringId);
  if (!existing) {
    throw new AppError('Recurring expense not found', 404);
  }

  const group = await groupService.getAuthorizedGroup(existing.group.toString(), userId);

  const nextFrequency = payload.frequency ?? existing.frequency;
  if (!RECURRING_FREQUENCIES.includes(nextFrequency)) {
    throw new AppError(`Frequency must be one of: ${RECURRING_FREQUENCIES.join(', ')}`, 400);
  }

  let nextStatus = existing.status;
  if (payload.status !== undefined) {
    if (!RECURRING_STATUSES.includes(payload.status)) {
      throw new AppError(`Status must be one of: ${RECURRING_STATUSES.join(', ')}`, 400);
    }
    nextStatus = payload.status;
  }

  const mergedSplitInputs = existing.splitInputs || {};
  const validated = groupService.validateAndComputeExpensePayload(group, {
    description: payload.description ?? existing.description,
    category: payload.category ?? existing.category,
    amount: payload.amount ?? existing.amount,
    paidBy: payload.paidBy ?? existing.paidBy.toString(),
    participantIds:
      payload.participantIds ?? existing.participantIds.map((p) => p.toString()),
    splitType: payload.splitType ?? existing.splitType,
    exactAmounts: payload.exactAmounts ?? mergedSplitInputs.exactAmounts,
    percentages: payload.percentages ?? mergedSplitInputs.percentages,
    shares: payload.shares ?? mergedSplitInputs.shares,
  });

  if (payload.nextRunAt) {
    const parsedNext = new Date(payload.nextRunAt);
    if (Number.isNaN(parsedNext.getTime())) {
      throw new AppError('Invalid next run date', 400);
    }
    existing.nextRunAt = parsedNext;
  }

  existing.description = validated.description;
  existing.category = validated.category;
  existing.amount = validated.amount;
  existing.paidBy = validated.paidByStr;
  existing.splitType = validated.splitType;
  existing.participantIds = validated.targetParticipantIds;
  existing.splitInputs =
    validated.splitType === 'equal'
      ? null
      : {
          exactAmounts: payload.exactAmounts ?? mergedSplitInputs.exactAmounts ?? null,
          percentages: payload.percentages ?? mergedSplitInputs.percentages ?? null,
          shares: payload.shares ?? mergedSplitInputs.shares ?? null,
        };
  existing.frequency = nextFrequency;
  existing.status = nextStatus;

  await existing.save();

  const populated = await RecurringExpense.findById(existing._id)
    .populate('group', 'name icon')
    .populate('paidBy', 'name email');

  return formatRecurringExpense(populated);
}

async function stopRecurringExpense(recurringId, userId) {
  return updateRecurringExpense(recurringId, userId, { status: 'STOPPED' });
}

async function deleteRecurringExpense(recurringId, userId) {
  if (!mongoose.Types.ObjectId.isValid(recurringId)) {
    throw new AppError('Invalid recurring expense ID', 400);
  }
  const existing = await RecurringExpense.findById(recurringId);
  if (!existing) {
    throw new AppError('Recurring expense not found', 404);
  }
  await groupService.getAuthorizedGroup(existing.group.toString(), userId);
  await RecurringExpense.deleteOne({ _id: existing._id });
  return { deletedId: existing._id.toString() };
}

let schedulerHandle = null;
let schedulerRunning = false;

function startRecurringScheduler(intervalMs = 60000) {
  if (schedulerHandle) return schedulerHandle;

  async function tick() {
    if (schedulerRunning) return;
    schedulerRunning = true;
    try {
      await processDueRecurringExpenses(new Date());
    } catch (err) {
      console.error('[RecurringScheduler] Failed tick:', err.message);
    } finally {
      schedulerRunning = false;
    }
  }

  tick();
  schedulerHandle = setInterval(tick, intervalMs);
  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }
  return schedulerHandle;
}

function stopRecurringScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}

module.exports = {
  computeNextRunDate,
  createRecurringExpense,
  listRecurringExpenses,
  updateRecurringExpense,
  stopRecurringExpense,
  deleteRecurringExpense,
  processDueRecurringExpenses,
  startRecurringScheduler,
  stopRecurringScheduler,
};

