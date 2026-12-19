const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { calculateMemberBalances, calculateWhoPaysWhom } = require('./balanceService');

function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

function getMonthKey(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getMonthLabel(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

function buildRecentMonthKeys(count = 6) {
  const keys = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(getMonthKey(d));
  }
  return keys;
}

/**
 * Loads all groups the user belongs to along with their expenses and settlements.
 */
async function loadUserWorkspaceData(userId) {
  const groups = await Group.find({ members: userId })
    .populate('members', 'name email')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 });

  if (groups.length === 0) {
    return { groups: [], expenses: [], settlements: [], groupMap: new Map() };
  }

  const groupIds = groups.map((g) => g._id);
  const groupMap = new Map(groups.map((g) => [g._id.toString(), g]));

  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: { $in: groupIds } })
      .populate('paidBy', 'name email')
      .populate('splits.user', 'name email')
      .sort({ expenseDate: -1, createdAt: -1 }),
    Settlement.find({ group: { $in: groupIds } })
      .populate('fromUser', 'name email')
      .populate('toUser', 'name email')
      .sort({ createdAt: -1 }),
  ]);

  return { groups, expenses, settlements, groupMap };
}

function buildMonthlySeries(expenses, userId) {
  const monthMap = new Map();
  for (const key of buildRecentMonthKeys(6)) {
    monthMap.set(key, {
      monthKey: key,
      label: getMonthLabel(key),
      totalGroupSpendPaise: 0,
      myPaidPaise: 0,
      mySharePaise: 0,
      expenseCount: 0,
    });
  }

  for (const exp of expenses) {
    const effectiveDate = exp.expenseDate || exp.createdAt;
    const key = getMonthKey(effectiveDate);
    if (!monthMap.has(key)) {
      monthMap.set(key, {
        monthKey: key,
        label: getMonthLabel(key),
        totalGroupSpendPaise: 0,
        myPaidPaise: 0,
        mySharePaise: 0,
        expenseCount: 0,
      });
    }
    const bucket = monthMap.get(key);
    bucket.totalGroupSpendPaise += exp.amount;
    bucket.expenseCount += 1;

    if (exp.paidBy._id.toString() === userId) {
      bucket.myPaidPaise += exp.amount;
    }
    const mySplit = exp.splits.find((s) => s.user._id.toString() === userId);
    if (mySplit) {
      bucket.mySharePaise += mySplit.amount;
    }
  }

  return Array.from(monthMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

function buildCategoryBreakdown(expenses) {
  const totalPaise = expenses.reduce((sum, e) => sum + e.amount, 0);
  const byCategory = new Map();

  for (const exp of expenses) {
    const cat = exp.category || 'General';
    if (!byCategory.has(cat)) {
      byCategory.set(cat, { category: cat, totalPaise: 0, count: 0 });
    }
    const entry = byCategory.get(cat);
    entry.totalPaise += exp.amount;
    entry.count += 1;
  }

  return Array.from(byCategory.values())
    .map((item) => ({
      ...item,
      sharePercent: totalPaise > 0 ? Math.round((item.totalPaise * 100) / totalPaise) : 0,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);
}

function computeGroupSummariesAndBalances(groups, expenses, settlements, userId) {
  const expByGroup = new Map();
  for (const exp of expenses) {
    const gid = exp.group.toString();
    if (!expByGroup.has(gid)) expByGroup.set(gid, []);
    expByGroup.get(gid).push(exp);
  }

  const settleByGroup = new Map();
  for (const s of settlements) {
    const gid = s.group.toString();
    if (!settleByGroup.has(gid)) settleByGroup.set(gid, []);
    settleByGroup.get(gid).push(s);
  }

  return groups.map((group) => {
    const gid = group._id.toString();
    const grpExpenses = expByGroup.get(gid) || [];
    const grpSettlements = settleByGroup.get(gid) || [];
    const balances = calculateMemberBalances(group.members, grpExpenses, grpSettlements);
    const whoPaysWhom = calculateWhoPaysWhom(balances);
    const totalSpentPaise = grpExpenses.reduce((sum, e) => sum + e.amount, 0);
    const myEntry = balances.find((b) => b.user.id === userId) || {
      totalPaidPaise: 0,
      totalSharePaise: 0,
      balancePaise: 0,
    };

    return {
      groupSummary: {
        id: gid,
        name: group.name,
        icon: group.icon || 'wallet',
        createdBy: formatUser(group.createdBy),
        members: group.members.map(formatUser),
        expenseCount: grpExpenses.length,
        totalSpentPaise,
        myBalancePaise: myEntry.balancePaise,
        myPaidPaise: myEntry.totalPaidPaise,
        mySharePaise: myEntry.totalSharePaise,
        createdAt: group.createdAt,
      },
      balances,
      whoPaysWhom,
    };
  });
}

function buildUnifiedTransactions(groups, expenses, settlements, groupMap, userId) {
  const items = [];

  for (const grp of groups) {
    items.push({
      id: grp._id.toString(),
      type: 'group_created',
      groupId: grp._id.toString(),
      groupName: grp.name,
      title: `Created group "${grp.name}"`,
      category: 'Group',
      amountPaise: 0,
      memberCount: grp.members.length,
      actor: formatUser(grp.createdBy),
      createdAt: grp.createdAt,
    });
  }

  for (const exp of expenses) {
    const gid = exp.group.toString();
    const group = groupMap.get(gid);
    const mySplit = exp.splits.find((s) => s.user._id.toString() === userId);
    const effectiveDate = exp.expenseDate || exp.createdAt;
    items.push({
      id: exp._id.toString(),
      type: 'expense',
      groupId: gid,
      groupName: group ? group.name : 'Group',
      title: exp.description,
      category: exp.category || 'General',
      amountPaise: exp.amount,
      mySharePaise: mySplit ? mySplit.amount : 0,
      actor: formatUser(exp.paidBy),
      isPaidByMe: exp.paidBy._id.toString() === userId,
      createdAt: effectiveDate,
    });
  }

  for (const s of settlements) {
    const gid = s.group.toString();
    const group = groupMap.get(gid);
    items.push({
      id: s._id.toString(),
      type: 'settlement',
      groupId: gid,
      groupName: group ? group.name : 'Group',
      title: s.note || 'Settlement payment',
      category: 'Settlement',
      amountPaise: s.amount,
      fromUser: formatUser(s.fromUser),
      toUser: formatUser(s.toUser),
      involvesMe:
        s.fromUser._id.toString() === userId || s.toUser._id.toString() === userId,
      createdAt: s.createdAt,
    });
  }

  return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function getDashboardOverview(userId) {
  const { groups, expenses, settlements, groupMap } = await loadUserWorkspaceData(userId);
  const groupRecords = computeGroupSummariesAndBalances(groups, expenses, settlements, userId);

  let totalGroupExpensesPaise = 0;
  let totalPaidByMePaise = 0;
  let amountIOwePaise = 0;
  let amountOwedToMePaise = 0;

  for (const rec of groupRecords) {
    totalGroupExpensesPaise += rec.groupSummary.totalSpentPaise;
    totalPaidByMePaise += rec.groupSummary.myPaidPaise;
    const bal = rec.groupSummary.myBalancePaise;
    if (bal < 0) {
      amountIOwePaise += Math.abs(bal);
    } else if (bal > 0) {
      amountOwedToMePaise += bal;
    }
  }

  const allTransactions = buildUnifiedTransactions(groups, expenses, settlements, groupMap, userId);

  return {
    summary: {
      totalGroupExpensesPaise,
      totalPaidByMePaise,
      amountIOwePaise,
      amountOwedToMePaise,
      netBalancePaise: amountOwedToMePaise - amountIOwePaise,
      groupCount: groups.length,
      expenseCount: expenses.length,
      settlementCount: settlements.length,
    },
    recentTransactions: allTransactions
      .filter((tx) => tx.type !== 'group_created')
      .slice(0, 8),
    myGroups: groupRecords.map((r) => r.groupSummary),
    monthlySpending: buildMonthlySeries(expenses, userId),
    categoryBreakdown: buildCategoryBreakdown(expenses),
  };
}

async function getAnalyticsOverview(userId) {
  const { groups, expenses, settlements } = await loadUserWorkspaceData(userId);
  const groupRecords = computeGroupSummariesAndBalances(groups, expenses, settlements, userId);

  const monthlySpending = buildMonthlySeries(expenses, userId);
  const categoryBreakdown = buildCategoryBreakdown(expenses);

  let runningTotal = 0;
  const spendingTrends = monthlySpending.map((m) => {
    runningTotal += m.totalGroupSpendPaise;
    return {
      monthKey: m.monthKey,
      label: m.label,
      monthlySpendPaise: m.totalGroupSpendPaise,
      cumulativeSpendPaise: runningTotal,
      expenseCount: m.expenseCount,
    };
  });

  const groupComparison = groupRecords
    .map((r) => ({
      groupId: r.groupSummary.id,
      name: r.groupSummary.name,
      totalSpentPaise: r.groupSummary.totalSpentPaise,
      myPaidPaise: r.groupSummary.myPaidPaise,
      mySharePaise: r.groupSummary.mySharePaise,
      myBalancePaise: r.groupSummary.myBalancePaise,
      expenseCount: r.groupSummary.expenseCount,
      memberCount: r.groupSummary.members.length,
    }))
    .sort((a, b) => b.totalSpentPaise - a.totalSpentPaise);

  const totalSpendPaise = expenses.reduce((sum, e) => sum + e.amount, 0);
  const averageExpensePaise =
    expenses.length > 0 ? Math.floor(totalSpendPaise / expenses.length) : 0;

  const now = new Date();
  const currentMonthKey = getMonthKey(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonthKey = getMonthKey(prevMonthDate);

  const currentMonthEntry = monthlySpending.find((m) => m.monthKey === currentMonthKey) || {
    monthKey: currentMonthKey,
    label: getMonthLabel(currentMonthKey),
    totalGroupSpendPaise: 0,
    myPaidPaise: 0,
    mySharePaise: 0,
  };
  const previousMonthEntry = monthlySpending.find((m) => m.monthKey === previousMonthKey) || {
    monthKey: previousMonthKey,
    label: getMonthLabel(previousMonthKey),
    totalGroupSpendPaise: 0,
    myPaidPaise: 0,
    mySharePaise: 0,
  };

  const monthDeltaPaise =
    currentMonthEntry.totalGroupSpendPaise - previousMonthEntry.totalGroupSpendPaise;
  const monthChangePercent =
    previousMonthEntry.totalGroupSpendPaise > 0
      ? Math.round((monthDeltaPaise * 100) / previousMonthEntry.totalGroupSpendPaise)
      : null;

  const monthComparison = {
    currentMonthLabel: currentMonthEntry.label,
    previousMonthLabel: previousMonthEntry.label,
    currentMonthSpendPaise: currentMonthEntry.totalGroupSpendPaise,
    previousMonthSpendPaise: previousMonthEntry.totalGroupSpendPaise,
    currentMonthMySharePaise: currentMonthEntry.mySharePaise,
    previousMonthMySharePaise: previousMonthEntry.mySharePaise,
    deltaPaise: monthDeltaPaise,
    changePercent: monthChangePercent,
  };

  // Per-category comparison between current and previous month
  const catCurrentMonth = new Map();
  const catPreviousMonth = new Map();
  const contributorMap = new Map();

  for (const grp of groups) {
    for (const member of grp.members) {
      const mid = member._id.toString();
      if (!contributorMap.has(mid)) {
        contributorMap.set(mid, {
          user: formatUser(member),
          totalPaidPaise: 0,
          totalSharePaise: 0,
          expenseCountPaid: 0,
        });
      }
    }
  }

  for (const exp of expenses) {
    const key = getMonthKey(exp.expenseDate || exp.createdAt);
    const cat = exp.category || 'General';
    if (key === currentMonthKey) {
      catCurrentMonth.set(cat, (catCurrentMonth.get(cat) || 0) + exp.amount);
    } else if (key === previousMonthKey) {
      catPreviousMonth.set(cat, (catPreviousMonth.get(cat) || 0) + exp.amount);
    }

    const payerId = exp.paidBy._id.toString();
    if (!contributorMap.has(payerId)) {
      contributorMap.set(payerId, {
        user: formatUser(exp.paidBy),
        totalPaidPaise: 0,
        totalSharePaise: 0,
        expenseCountPaid: 0,
      });
    }
    const payerRec = contributorMap.get(payerId);
    payerRec.totalPaidPaise += exp.amount;
    payerRec.expenseCountPaid += 1;

    for (const split of exp.splits) {
      const sid = split.user._id.toString();
      if (!contributorMap.has(sid)) {
        contributorMap.set(sid, {
          user: formatUser(split.user),
          totalPaidPaise: 0,
          totalSharePaise: 0,
          expenseCountPaid: 0,
        });
      }
      contributorMap.get(sid).totalSharePaise += split.amount;
    }
  }

  const contributionBreakdown = Array.from(contributorMap.values())
    .map((entry) => ({
      ...entry,
      netPaise: entry.totalPaidPaise - entry.totalSharePaise,
      paidPercent: totalSpendPaise > 0 ? Math.round((entry.totalPaidPaise * 100) / totalSpendPaise) : 0,
    }))
    .sort((a, b) => b.totalPaidPaise - a.totalPaidPaise || b.totalSharePaise - a.totalSharePaise);

  let topCategoryDelta = null;
  for (const [cat, currPaise] of catCurrentMonth.entries()) {
    const prevPaise = catPreviousMonth.get(cat) || 0;
    if (prevPaise > 0) {
      const pct = Math.round(((currPaise - prevPaise) * 100) / prevPaise);
      if (
        !topCategoryDelta ||
        Math.abs(currPaise - prevPaise) > Math.abs(topCategoryDelta.deltaPaise)
      ) {
        topCategoryDelta = {
          category: cat,
          currentPaise: currPaise,
          previousPaise: prevPaise,
          deltaPaise: currPaise - prevPaise,
          changePercent: pct,
        };
      }
    }
  }

  const insights = [];
  if (topCategoryDelta && topCategoryDelta.changePercent !== 0) {
    const dir = topCategoryDelta.changePercent > 0 ? 'more' : 'less';
    insights.push({
      id: 'category-mom-delta',
      title: `You spent ${Math.abs(topCategoryDelta.changePercent)}% ${dir} on ${topCategoryDelta.category} this month compared to last month.`,
      detail: `${currentMonthEntry.label} vs ${previousMonthEntry.label} across shared groups.`,
      amountPaise: topCategoryDelta.currentPaise,
    });
  } else if (monthComparison.changePercent !== null && monthComparison.changePercent !== 0) {
    const dir = monthComparison.changePercent > 0 ? 'higher' : 'lower';
    insights.push({
      id: 'overall-mom-delta',
      title: `Monthly spending is ${Math.abs(monthComparison.changePercent)}% ${dir} than ${previousMonthEntry.label}.`,
      detail: `Compared across all recorded group expenses.`,
      amountPaise: monthComparison.currentMonthSpendPaise,
    });
  }

  if (categoryBreakdown.length > 0) {
    const topCat = categoryBreakdown[0];
    insights.push({
      id: 'top-category',
      title: `${topCat.category} is your highest spending category.`,
      detail: `${topCat.sharePercent}% of total group expenses across ${topCat.count} ${
        topCat.count === 1 ? 'expense' : 'expenses'
      }.`,
      amountPaise: topCat.totalPaise,
    });
  }
  if (groupComparison.length > 0 && groupComparison[0].totalSpentPaise > 0) {
    const topGrp = groupComparison[0];
    insights.push({
      id: 'top-group',
      title: `Your ${topGrp.name} group has the highest shared expenses.`,
      detail: `${topGrp.expenseCount} ${
        topGrp.expenseCount === 1 ? 'expense' : 'expenses'
      } shared among ${topGrp.memberCount} members.`,
      amountPaise: topGrp.totalSpentPaise,
    });
  }
  if (expenses.length > 0 && insights.length < 3) {
    insights.push({
      id: 'avg-expense',
      title: 'Average expense ticket size',
      detail: `Calculated across ${expenses.length} recorded group expenses.`,
      amountPaise: averageExpensePaise,
    });
  }

  return {
    totals: {
      totalSpendPaise,
      averageExpensePaise,
      expenseCount: expenses.length,
      groupCount: groups.length,
      currentMonthSpendPaise: monthComparison.currentMonthSpendPaise,
      previousMonthSpendPaise: monthComparison.previousMonthSpendPaise,
    },
    monthComparison,
    monthlySpending,
    categoryBreakdown,
    groupComparison,
    contributionBreakdown,
    spendingTrends,
    insights,
  };
}

async function getSettlementsOverview(userId) {
  const { groups, expenses, settlements, groupMap } = await loadUserWorkspaceData(userId);
  const groupRecords = computeGroupSummariesAndBalances(groups, expenses, settlements, userId);

  const pendingTransfers = [];
  let totalPendingToPayPaise = 0;
  let totalPendingToReceivePaise = 0;

  for (const rec of groupRecords) {
    for (const transfer of rec.whoPaysWhom) {
      const fromMe = transfer.from.id === userId;
      const toMe = transfer.to.id === userId;

      if (fromMe) totalPendingToPayPaise += transfer.amountPaise;
      if (toMe) totalPendingToReceivePaise += transfer.amountPaise;

      pendingTransfers.push({
        groupId: rec.groupSummary.id,
        groupName: rec.groupSummary.name,
        from: transfer.from,
        to: transfer.to,
        amountPaise: transfer.amountPaise,
        involvesMe: fromMe || toMe,
        direction: fromMe ? 'outgoing' : toMe ? 'incoming' : 'peer',
      });
    }
  }

  const settlementHistory = settlements.map((s) => {
    const gid = s.group.toString();
    const grp = groupMap.get(gid);
    return {
      id: s._id.toString(),
      groupId: gid,
      groupName: grp ? grp.name : 'Group',
      fromUser: formatUser(s.fromUser),
      toUser: formatUser(s.toUser),
      amount: s.amount,
      note: s.note,
      createdAt: s.createdAt,
    };
  });

  const totalSettledPaise = settlements.reduce((sum, s) => sum + s.amount, 0);

  return {
    totals: {
      totalPendingToPayPaise,
      totalPendingToReceivePaise,
      pendingCount: pendingTransfers.length,
      totalSettledCount: settlementHistory.length,
      totalSettledPaise,
    },
    pendingTransfers,
    settlementHistory,
  };
}

async function getActivityTimeline(userId, { groupId, type } = {}) {
  const { groups, expenses, settlements, groupMap } = await loadUserWorkspaceData(userId);
  let items = buildUnifiedTransactions(groups, expenses, settlements, groupMap, userId);

  if (groupId) {
    items = items.filter((item) => item.groupId === groupId);
  }
  if (type && ['expense', 'settlement', 'group_created'].includes(type)) {
    items = items.filter((item) => item.type === type);
  }

  return {
    activities: items,
  };
}

module.exports = {
  getDashboardOverview,
  getAnalyticsOverview,
  getSettlementsOverview,
  getActivityTimeline,
};

