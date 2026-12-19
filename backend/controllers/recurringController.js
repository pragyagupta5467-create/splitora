const recurringService = require('../services/recurringExpenseService');

async function listRecurring(req, res, next) {
  try {
    const recurringExpenses = await recurringService.listRecurringExpenses(req.user.id, {
      groupId: req.query.groupId,
    });
    res.json({ recurringExpenses });
  } catch (err) {
    next(err);
  }
}

async function createRecurring(req, res, next) {
  try {
    const recurringExpense = await recurringService.createRecurringExpense({
      userId: req.user.id,
      ...(req.body || {}),
    });
    res.status(201).json({ recurringExpense });
  } catch (err) {
    next(err);
  }
}

async function updateRecurring(req, res, next) {
  try {
    const recurringExpense = await recurringService.updateRecurringExpense(
      req.params.id,
      req.user.id,
      req.body || {}
    );
    res.json({ recurringExpense });
  } catch (err) {
    next(err);
  }
}

async function stopRecurring(req, res, next) {
  try {
    const recurringExpense = await recurringService.stopRecurringExpense(req.params.id, req.user.id);
    res.json({ recurringExpense });
  } catch (err) {
    next(err);
  }
}

async function deleteRecurring(req, res, next) {
  try {
    const result = await recurringService.deleteRecurringExpense(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listRecurring,
  createRecurring,
  updateRecurring,
  stopRecurring,
  deleteRecurring,
};

