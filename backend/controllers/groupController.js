const groupService = require('../services/groupService');

async function createGroup(req, res, next) {
  try {
    const { name, icon, memberIds, members } = req.body || {};
    const group = await groupService.createGroup({
      name,
      icon,
      memberIds: memberIds || members,
      creatorId: req.user.id,
    });

    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
}

async function getGroups(req, res, next) {
  try {
    const groups = await groupService.getGroupsForUser(req.user.id);
    res.json({ groups });
  } catch (err) {
    next(err);
  }
}

async function getGroupById(req, res, next) {
  try {
    const details = await groupService.getGroupDetails(req.params.id, req.user.id);
    res.json(details);
  } catch (err) {
    next(err);
  }
}

async function addExpense(req, res, next) {
  try {
    const {
      description,
      category,
      amount,
      paidBy,
      participantIds,
      splitType,
      exactAmounts,
      percentages,
      shares,
      expenseDate,
      date,
    } = req.body || {};
    const result = await groupService.addExpenseToGroup({
      groupId: req.params.id,
      userId: req.user.id,
      description,
      category,
      amount,
      paidBy,
      participantIds,
      splitType,
      exactAmounts,
      percentages,
      shares,
      expenseDate,
      date,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function updateExpense(req, res, next) {
  try {
    const {
      description,
      category,
      amount,
      paidBy,
      participantIds,
      splitType,
      exactAmounts,
      percentages,
      shares,
      expenseDate,
      date,
    } = req.body || {};
    const result = await groupService.updateExpenseInGroup({
      groupId: req.params.id,
      expenseId: req.params.expenseId,
      userId: req.user.id,
      description,
      category,
      amount,
      paidBy,
      participantIds,
      splitType,
      exactAmounts,
      percentages,
      shares,
      expenseDate,
      date,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function deleteExpense(req, res, next) {
  try {
    const result = await groupService.deleteExpenseFromGroup({
      groupId: req.params.id,
      expenseId: req.params.expenseId,
      userId: req.user.id,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function addMember(req, res, next) {
  try {
    const { userId: memberId } = req.body || {};
    const group = await groupService.addMemberToGroup({
      groupId: req.params.id,
      userId: req.user.id,
      memberId,
    });
    res.json({ group });
  } catch (err) {
    next(err);
  }
}

async function removeMember(req, res, next) {
  try {
    const group = await groupService.removeMemberFromGroup({
      groupId: req.params.id,
      userId: req.user.id,
      memberId: req.params.memberId,
    });
    res.json({ group });
  } catch (err) {
    next(err);
  }
}

async function updateGroup(req, res, next) {
  try {
    const { name, icon } = req.body || {};
    const group = await groupService.updateGroupDetails({
      groupId: req.params.id,
      userId: req.user.id,
      name,
      icon,
    });
    res.json({ group });
  } catch (err) {
    next(err);
  }
}

async function addSettlement(req, res, next) {
  try {
    const { fromUser, toUser, amount, note, paymentRequestId } = req.body || {};
    const settlement = await groupService.recordSettlement({
      groupId: req.params.id,
      userId: req.user.id,
      fromUser,
      toUser,
      amount,
      note,
      paymentRequestId,
    });

    res.status(201).json({ settlement });
  } catch (err) {
    next(err);
  }
}

async function exportExpensesCsv(req, res, next) {
  try {
    const { filename, csv } = await groupService.exportGroupExpensesCsv(
      req.params.id,
      req.user.id
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createGroup,
  updateGroup,
  getGroups,
  getGroupById,
  addExpense,
  updateExpense,
  deleteExpense,
  addMember,
  removeMember,
  addSettlement,
  exportExpensesCsv,
};

