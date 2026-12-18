const express = require('express');
const {
  createGroup,
  getGroups,
  getGroupById,
  addExpense,
  addSettlement,
  exportExpensesCsv,
} = require('../controllers/groupController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.post('/', createGroup);
router.get('/', getGroups);
router.get('/:id', getGroupById);
router.post('/:id/expenses', addExpense);
router.get('/:id/expenses/export', exportExpensesCsv);
router.post('/:id/settlements', addSettlement);

module.exports = router;
