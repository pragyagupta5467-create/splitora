const express = require('express');
const {
  listRecurring,
  createRecurring,
  updateRecurring,
  stopRecurring,
  deleteRecurring,
} = require('../controllers/recurringController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', listRecurring);
router.post('/', createRecurring);
router.put('/:id', updateRecurring);
router.post('/:id/stop', stopRecurring);
router.delete('/:id', deleteRecurring);

module.exports = router;

