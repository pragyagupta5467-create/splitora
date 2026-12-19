const mongoose = require('mongoose');
const { MIN_AMOUNT_PAISE, MAX_AMOUNT_PAISE } = require('../utils/money');

const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Travel & Transport',
  'Accommodation',
  'Utilities & Bills',
  'Entertainment',
  'Shopping',
  'General',
];

const splitEntrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isSafeInteger,
        message: 'Split amount must be an integer in paise',
      },
    },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Expense description is required'],
      trim: true,
      maxlength: [160, 'Description must be at most 160 characters'],
    },
    category: {
      type: String,
      enum: {
        values: EXPENSE_CATEGORIES,
        message: 'Invalid expense category',
      },
      default: 'General',
    },
    amount: {
      type: Number,
      required: [true, 'Expense amount in paise is required'],
      min: [MIN_AMOUNT_PAISE, 'Amount must be at least ₹1 (100 paise)'],
      max: [MAX_AMOUNT_PAISE, 'Amount must be at most ₹1,00,000 (10000000 paise)'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Amount must be stored as integer paise',
      },
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'paidBy user ID is required'],
    },
    expenseDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    splitType: {
      type: String,
      enum: ['equal', 'exact', 'percentage', 'shares'],
      default: 'equal',
    },
    splitMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    recurringExpense: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecurringExpense',
      default: null,
      index: true,
    },
    scheduledFor: {
      type: Date,
      default: null,
    },
    splits: {
      type: [splitEntrySchema],
      required: true,
      validate: {
        validator(splits) {
          return Array.isArray(splits) && splits.length >= 2;
        },
        message: 'Splits must cover at least 2 members',
      },
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.index({ group: 1, expenseDate: -1, createdAt: -1 });
expenseSchema.index(
  { recurringExpense: 1, scheduledFor: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringExpense: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('Expense', expenseSchema);
module.exports.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
