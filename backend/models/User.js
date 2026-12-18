const mongoose = require('mongoose');

const preferencesSchema = new mongoose.Schema(
  {
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light',
    },
    compactMode: {
      type: Boolean,
      default: false,
    },
    showPaisePreview: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const upiDetailsSchema = new mongoose.Schema(
  {
    upiId: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    preferredApp: {
      type: String,
      enum: ['gpay', 'phonepe', 'paytm', 'bhim', 'other'],
      default: 'gpay',
    },
    verificationStatus: {
      type: String,
      enum: ['NOT_LINKED', 'FORMAT_VALIDATED', 'PROVIDER_VERIFIED', 'VERIFICATION_FAILED'],
      default: 'NOT_LINKED',
    },
    verifiedName: {
      type: String,
      trim: true,
      default: '',
    },
    updatedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    upiDetails: {
      type: upiDetailsSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('User', userSchema);
