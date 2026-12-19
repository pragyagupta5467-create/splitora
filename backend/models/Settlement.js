const mongoose = require('mongoose');
const { MAX_AMOUNT_PAISE } = require('../utils/money');

const settlementSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Payer (fromUser) is required'],
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient (toUser) is required'],
    },
    amount: {
      type: Number,
      required: [true, 'Settlement amount in paise is required'],
      min: [1, 'Settlement amount must be at least 1 paise'],
      max: [MAX_AMOUNT_PAISE, 'Settlement amount must be at most ₹1,00,000 (10000000 paise)'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Settlement amount must be integer paise',
      },
    },
    note: {
      type: String,
      trim: true,
      maxlength: [120, 'Note must be at most 120 characters'],
      default: 'Settlement payment',
    },
    paymentRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentRequest',
      default: null,
    },
    transactionRef: {
      type: String,
      trim: true,
      default: null,
    },
    verificationMethod: {
      type: String,
      enum: ['MANUAL_RECORD', 'PROVIDER_SIGNATURE', 'PROVIDER_WEBHOOK'],
      default: 'MANUAL_RECORD',
    },
  },
  {
    timestamps: true,
  }
);

settlementSchema.index({ group: 1, createdAt: -1 });

module.exports = mongoose.model('Settlement', settlementSchema);
