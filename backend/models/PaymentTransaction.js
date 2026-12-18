const mongoose = require('mongoose');

const paymentTransactionSchema = new mongoose.Schema(
  {
    paymentRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentRequest',
      required: true,
      index: true,
    },
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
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
      min: [1, 'Transaction amount must be at least 1 paise'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Transaction amount must be integer paise',
      },
    },
    transactionRef: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['UPI_INTENT', 'RAZORPAY'],
      default: 'UPI_INTENT',
    },
    providerOrderId: {
      type: String,
      default: null,
      index: true,
    },
    providerPaymentId: {
      type: String,
      default: null,
      sparse: true,
      index: true,
    },
    upiApp: {
      type: String,
      enum: ['gpay', 'phonepe', 'paytm', 'bhim', 'other'],
      default: 'other',
    },
    upiUri: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['PENDING', 'INITIATED', 'PAID', 'FAILED', 'CANCELLED'],
      default: 'INITIATED',
      index: true,
    },
    failureReason: {
      type: String,
      default: '',
    },
    verifiedByWebhook: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('PaymentTransaction', paymentTransactionSchema);

