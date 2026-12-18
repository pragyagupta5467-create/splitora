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
    const { description, category, amount, paidBy, participantIds } = req.body || {};
    const result = await groupService.addExpenseToGroup({
      groupId: req.params.id,
      userId: req.user.id,
      description,
      category,
      amount,
      paidBy,
      participantIds,
    });

    res.status(201).json(result);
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
  getGroups,
  getGroupById,
  addExpense,
  addSettlement,
  exportExpensesCsv,
};

