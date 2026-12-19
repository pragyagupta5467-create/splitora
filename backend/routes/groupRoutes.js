const express = require('express');
const {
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
} = require('../controllers/groupController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.post('/', createGroup);
router.get('/', getGroups);
router.get('/:id', getGroupById);
router.patch('/:id', updateGroup);
router.post('/:id/members', addMember);
router.delete('/:id/members/:memberId', removeMember);
router.post('/:id/expenses', addExpense);
router.put('/:id/expenses/:expenseId', updateExpense);
router.delete('/:id/expenses/:expenseId', deleteExpense);
router.get('/:id/expenses/export', exportExpensesCsv);
router.post('/:id/settlements', addSettlement);

module.exports = router;
