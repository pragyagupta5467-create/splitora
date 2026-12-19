const mongoose = require('mongoose');
const { EXPENSE_CATEGORIES } = require('./Expense');
const { MIN_AMOUNT_PAISE, MAX_AMOUNT_PAISE } = require('../utils/money');

const RECURRING_FREQUENCIES = ['daily', 'weekly', 'monthly'];
const RECURRING_STATUSES = ['ACTIVE', 'PAUSED', 'STOPPED'];

const recurringExpenseSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [160, 'Description must be at most 160 characters'],
    },
    category: {
      type: String,
      enum: {
        values: EXPENSE_CATEGORIES,
        message: 'Invalid expense category',
      },
      default: 'Utilities & Bills',
    },
    amount: {
      type: Number,
      required: [true, 'Amount in paise is required'],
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
      required: true,
    },
    splitType: {
      type: String,
      enum: ['equal', 'exact', 'percentage', 'shares'],
      default: 'equal',
    },
    participantIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    splitInputs: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    frequency: {
      type: String,
      enum: {
        values: RECURRING_FREQUENCIES,
        message: 'Frequency must be daily, weekly, or monthly',
      },
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    nextRunAt: {
      type: Date,
      required: true,
      index: true,
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: RECURRING_STATUSES,
      default: 'ACTIVE',
      index: true,
    },
    generatedCount: {
      type: Number,
      default: 0,
    },
    lastGeneratedExpense: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Expense',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

recurringExpenseSchema.index({ status: 1, nextRunAt: 1 });

module.exports = mongoose.model('RecurringExpense', recurringExpenseSchema);
module.exports.RECURRING_FREQUENCIES = RECURRING_FREQUENCIES;
module.exports.RECURRING_STATUSES = RECURRING_STATUSES;

