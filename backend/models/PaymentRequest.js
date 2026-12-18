const mongoose = require('mongoose');
const { MAX_AMOUNT_PAISE } = require('../utils/money');

const paymentRequestSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    expense: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Expense',
      default: null,
      index: true,
    },
    expenseShare: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExpenseShare',
      default: null,
    },
    sourceType: {
      type: String,
      enum: ['EXPENSE_SHARE', 'SMART_SETTLEMENT'],
      default: 'EXPENSE_SHARE',
    },
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [1, 'Payment request amount must be at least 1 paise'],
      max: [MAX_AMOUNT_PAISE, 'Payment request amount cannot exceed ₹1,00,000'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Payment request amount must be integer paise',
      },
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: [160, 'Description must be at most 160 characters'],
    },
    transactionRef: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    recipientUpiId: {
      type: String,
      trim: true,
      default: null,
    },
    upiUri: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['PENDING', 'INITIATED', 'PAID', 'FAILED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    settlement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Settlement',
      default: null,
    },
    settledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('PaymentRequest', paymentRequestSchema);

