const User = require('../models/User');
const AppError = require('../utils/appError');

async function listUsers(req, res, next) {
  try {
    const users = await User.find().select('_id name email').sort({ name: 1 });
    res.json({
      users: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function updatePreferences(req, res, next) {
  try {
    const { theme, compactMode, showPaisePreview } = req.body || {};
    const updates = {};

    if (theme !== undefined) {
      if (!['light', 'dark'].includes(theme)) {
        return next(new AppError('Theme must be either "light" or "dark"', 400));
      }
      updates['preferences.theme'] = theme;
    }

    if (compactMode !== undefined) {
      if (typeof compactMode !== 'boolean') {
        return next(new AppError('compactMode must be a boolean', 400));
      }
      updates['preferences.compactMode'] = compactMode;
    }

    if (showPaisePreview !== undefined) {
      if (typeof showPaisePreview !== 'boolean') {
        return next(new AppError('showPaisePreview must be a boolean', 400));
      }
      updates['preferences.showPaisePreview'] = showPaisePreview;
    }

    if (Object.keys(updates).length === 0) {
      return next(new AppError('No valid preferences provided to update', 400));
    }

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('_id name email preferences');

    if (!updated) {
      return next(new AppError('User not found', 404));
    }

    return res.json({
      user: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        preferences: {
          theme: updated.preferences?.theme || 'light',
          compactMode: Boolean(updated.preferences?.compactMode),
          showPaisePreview: updated.preferences?.showPaisePreview !== false,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name } = req.body || {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return next(new AppError('Full name must be between 2 and 80 characters', 400));
    }

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { name: trimmedName } },
      { new: true, runValidators: true }
    ).select('_id name email preferences upiDetails');

    if (!updated) {
      return next(new AppError('User not found', 404));
    }

    return res.json({
      user: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        preferences: {
          theme: updated.preferences?.theme || 'light',
          compactMode: Boolean(updated.preferences?.compactMode),
          showPaisePreview: updated.preferences?.showPaisePreview !== false,
        },
        upiDetails: {
          upiId: updated.upiDetails?.upiId || null,
          preferredApp: updated.upiDetails?.preferredApp || 'gpay',
          verificationStatus: updated.upiDetails?.verificationStatus || 'NOT_LINKED',
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUsers,
  updatePreferences,
  updateProfile,
};
