const mongoose = require('mongoose');

const GROUP_ICONS = ['wallet', 'plane', 'home', 'utensils', 'car', 'shopping', 'sparkles'];

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Group name is required'],
      trim: true,
      maxlength: [80, 'Group name must be at most 80 characters'],
    },
    icon: {
      type: String,
      enum: {
        values: GROUP_ICONS,
        message: 'Invalid group icon selection',
      },
      default: 'wallet',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      ],
      validate: {
        validator(members) {
          if (!Array.isArray(members) || members.length < 2) {
            return false;
          }
          const uniqueIds = new Set(members.map((id) => id.toString()));
          return uniqueIds.size >= 2 && uniqueIds.size === members.length;
        },
        message: 'A group must have at least 2 unique members',
      },
    },
  },
  {
    timestamps: true,
  }
);

groupSchema.index({ members: 1 });

module.exports = mongoose.model('Group', groupSchema);
module.exports.GROUP_ICONS = GROUP_ICONS;
