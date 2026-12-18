const analyticsService = require('../services/analyticsService');

async function getDashboard(req, res, next) {
  try {
    const data = await analyticsService.getDashboardOverview(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getAnalytics(req, res, next) {
  try {
    const data = await analyticsService.getAnalyticsOverview(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getSettlements(req, res, next) {
  try {
    const data = await analyticsService.getSettlementsOverview(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getActivity(req, res, next) {
  try {
    const { groupId, type } = req.query || {};
    const data = await analyticsService.getActivityTimeline(req.user.id, { groupId, type });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboard,
  getAnalytics,
  getSettlements,
  getActivity,
};

