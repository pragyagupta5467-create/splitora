const mongoose = require('mongoose');

const expenseShareSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Share amount cannot be negative'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Share amount must be stored as integer paise',
      },
    },
    status: {
      type: String,
      enum: ['OWED', 'SETTLED'],
      default: 'OWED',
    },
  },
  {
    timestamps: true,
  }
);

expenseShareSchema.index({ expense: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('ExpenseShare', expenseShareSchema);

