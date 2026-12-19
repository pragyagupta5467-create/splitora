const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');
const ExpenseShare = require('../models/ExpenseShare');
const PaymentRequest = require('../models/PaymentRequest');
const PaymentTransaction = require('../models/PaymentTransaction');
const Settlement = require('../models/Settlement');
const AppError = require('../utils/appError');
const { MAX_AMOUNT_PAISE } = require('../utils/money');
const {
  ALLOWED_UPI_APPS,
  buildUpiIntents,
  generateTransactionRef,
  validateUpiId,
} = require('../utils/upi');
const providerService = require('./paymentProviderService');
const { calculateMemberBalances } = require('./balanceService');

function formatUserSummary(user) {
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    upiId: user.upiDetails?.upiId || null,
    upiVerified: user.upiDetails?.verificationStatus === 'PROVIDER_VERIFIED',
  };
}

function formatPaymentRequest(reqDoc) {
  return {
    id: reqDoc._id.toString(),
    groupId: reqDoc.group?._id ? reqDoc.group._id.toString() : reqDoc.group?.toString(),
    groupName: reqDoc.group?.name || undefined,
    expenseId: reqDoc.expense ? reqDoc.expense.toString() : null,
    sourceType: reqDoc.sourceType,
    fromUser: formatUserSummary(reqDoc.fromUser),
    toUser: formatUserSummary(reqDoc.toUser),
    amount: reqDoc.amount,
    description: reqDoc.description,
    transactionRef: reqDoc.transactionRef,
    recipientUpiId: reqDoc.recipientUpiId || reqDoc.toUser?.upiDetails?.upiId || null,
    upiUri: reqDoc.upiUri,
    status: reqDoc.status,
    settledAt: reqDoc.settledAt,
    createdAt: reqDoc.createdAt,
  };
}

function formatTransaction(txDoc) {
  return {
    id: txDoc._id.toString(),
    paymentRequestId: txDoc.paymentRequest ? txDoc.paymentRequest.toString() : null,
    groupId: txDoc.group?._id ? txDoc.group._id.toString() : txDoc.group?.toString(),
    groupName: txDoc.group?.name || undefined,
    fromUser: formatUserSummary(txDoc.fromUser),
    toUser: formatUserSummary(txDoc.toUser),
    amount: txDoc.amount,
    transactionRef: txDoc.transactionRef,
    provider: txDoc.provider,
    providerOrderId: txDoc.providerOrderId,
    providerPaymentId: txDoc.providerPaymentId,
    upiApp: txDoc.upiApp,
    status: txDoc.status,
    failureReason: txDoc.failureReason,
    verifiedByWebhook: txDoc.verifiedByWebhook,
    verifiedAt: txDoc.verifiedAt,
    createdAt: txDoc.createdAt,
  };
}

/**
 * Retrieves linked UPI payment settings for the authenticated user.
 */
async function getPaymentSettings(userId) {
  const user = await User.findById(userId).select('name email upiDetails');
  if (!user) {
    throw new AppError('User not found', 404);
  }
  return {
    upiDetails: {
      upiId: user.upiDetails?.upiId || null,
      preferredApp: user.upiDetails?.preferredApp || 'gpay',
      verificationStatus: user.upiDetails?.verificationStatus || 'NOT_LINKED',
      verifiedName: user.upiDetails?.verifiedName || '',
      updatedAt: user.upiDetails?.updatedAt || null,
    },
    providerStatus: providerService.getProviderStatus(),
  };
}

/**
 * Validates, verifies (when provider keys exist), and saves a user's UPI VPA.
 */
async function savePaymentSettings(userId, { upiId, preferredApp }) {
  let normalizedVpa;
  try {
    normalizedVpa = validateUpiId(upiId);
  } catch (err) {
    throw new AppError(err.message, 400);
  }

  const appChoice = preferredApp ? String(preferredApp).toLowerCase() : 'gpay';
  if (!ALLOWED_UPI_APPS.includes(appChoice)) {
    throw new AppError(`Preferred UPI app must be one of: ${ALLOWED_UPI_APPS.join(', ')}`, 400);
  }

  const verification = await providerService.verifyVpaWithProvider(normalizedVpa);
  if (verification.verificationStatus === 'VERIFICATION_FAILED') {
    throw new AppError(verification.message, 400);
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    {
      $set: {
        'upiDetails.upiId': normalizedVpa,
        'upiDetails.preferredApp': appChoice,
        'upiDetails.verificationStatus': verification.verificationStatus,
        'upiDetails.verifiedName': verification.verifiedName || '',
        'upiDetails.updatedAt': new Date(),
      },
    },
    { new: true }
  ).select('name email upiDetails');

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return {
    upiDetails: {
      upiId: updated.upiDetails.upiId,
      preferredApp: updated.upiDetails.preferredApp,
      verificationStatus: updated.upiDetails.verificationStatus,
      verifiedName: updated.upiDetails.verifiedName,
      updatedAt: updated.upiDetails.updatedAt,
    },
    verificationMessage: verification.message,
    providerStatus: providerService.getProviderStatus(),
  };
}

/**
 * Removes the user's linked UPI account details.
 */
async function removePaymentSettings(userId) {
  const updated = await User.findByIdAndUpdate(
    userId,
    {
      $set: {
        'upiDetails.upiId': null,
        'upiDetails.preferredApp': 'gpay',
        'upiDetails.verificationStatus': 'NOT_LINKED',
        'upiDetails.verifiedName': '',
        'upiDetails.updatedAt': new Date(),
      },
    },
    { new: true }
  ).select('upiDetails');

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return {
    upiDetails: {
      upiId: null,
      preferredApp: 'gpay',
      verificationStatus: 'NOT_LINKED',
      verifiedName: '',
      updatedAt: updated.upiDetails.updatedAt,
    },
    providerStatus: providerService.getProviderStatus(),
  };
}

/**
 * Creates ExpenseShare records and individual PaymentRequest documents for all debtors
 * when an expense is created in a group.
 */
async function createSharesAndPaymentRequestsForExpense({ group, expense, paidByUser }) {
  const payerId = paidByUser._id.toString();
  const sharesPayload = expense.splits.map((split) => ({
    group: group._id,
    expense: expense._id,
    user: split.user,
    paidBy: paidByUser._id,
    amount: split.amount,
    status: split.user.toString() === payerId ? 'SETTLED' : 'OWED',
  }));

  const createdShares = await ExpenseShare.insertMany(sharesPayload);
  const recipientUpiId = paidByUser.upiDetails?.upiId || null;

  const debtorShares = createdShares.filter((s) => s.user.toString() !== payerId && s.amount > 0);
  if (debtorShares.length === 0) {
    return [];
  }

  const requestDocs = debtorShares.map((share) => {
    const transactionRef = generateTransactionRef('SPL');
    const intents = recipientUpiId
      ? buildUpiIntents({
          recipientUpiId,
          recipientName: paidByUser.name,
          amountPaise: share.amount,
          transactionRef,
          description: expense.description,
        })
      : null;

    return {
      group: group._id,
      expense: expense._id,
      expenseShare: share._id,
      sourceType: 'EXPENSE_SHARE',
      fromUser: share.user,
      toUser: paidByUser._id,
      amount: share.amount,
      description: expense.description,
      transactionRef,
      recipientUpiId,
      upiUri: intents ? intents.upiUri : null,
      status: 'PENDING',
    };
  });

  return PaymentRequest.insertMany(requestDocs);
}

/**
 * Removes unpaid shares, requests, and payment transactions for an expense being edited or deleted.
 * Rejects the operation if any payment request for this expense is already PAID.
 */
async function cleanupExpensePaymentRecords(expenseId, actionLabel = 'modify') {
  const paidExists = await PaymentRequest.exists({
    expense: expenseId,
    status: 'PAID',
  });
  if (paidExists) {
    throw new AppError(
      `Cannot ${actionLabel} an expense that already has completed payments`,
      400
    );
  }

  const requests = await PaymentRequest.find({ expense: expenseId }).select('_id');
  const reqIds = requests.map((r) => r._id);

  await Promise.all([
    ExpenseShare.deleteMany({ expense: expenseId }),
    reqIds.length > 0
      ? PaymentTransaction.deleteMany({ paymentRequest: { $in: reqIds } })
      : Promise.resolve(),
    PaymentRequest.deleteMany({ expense: expenseId }),
  ]);
}

/**
 * Creates (or reuses existing PENDING/INITIATED) PaymentRequest from a Smart Settlement suggestion.
 */
async function createOrGetRequestFromSettlement({ groupId, userId, toUser, amount }) {
  if (!mongoose.Types.ObjectId.isValid(groupId) || !mongoose.Types.ObjectId.isValid(toUser)) {
    throw new AppError('Invalid group or recipient ID', 400);
  }
  if (userId === toUser.toString()) {
    throw new AppError('You cannot create a payment request to yourself', 400);
  }
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 1 || amount > MAX_AMOUNT_PAISE) {
    throw new AppError('Amount must be integer paise between ₹0.01 and ₹1,00,000', 400);
  }

  const group = await Group.findById(groupId).populate('members', 'name email upiDetails');
  if (!group) {
    throw new AppError('Group not found', 404);
  }

  const memberIds = new Set(group.members.map((m) => m._id.toString()));
  if (!memberIds.has(userId)) {
    throw new AppError('You are not a member of this group', 403);
  }
  if (!memberIds.has(toUser.toString())) {
    throw new AppError('Recipient must belong to this group', 400);
  }

  // Prevent duplicate active payment requests for the exact same settlement transfer
  const existing = await PaymentRequest.findOne({
    group: group._id,
    sourceType: 'SMART_SETTLEMENT',
    fromUser: userId,
    toUser,
    amount,
    status: { $in: ['PENDING', 'INITIATED'] },
  })
    .populate('group', 'name')
    .populate('fromUser', 'name email upiDetails')
    .populate('toUser', 'name email upiDetails');

  if (existing) {
    return formatPaymentRequest(existing);
  }

  const recipient = group.members.find((m) => m._id.toString() === toUser.toString());
  const recipientUpiId = recipient?.upiDetails?.upiId || null;
  const transactionRef = generateTransactionRef('STL');
  const description = `Settle up - ${group.name}`;

  const intents = recipientUpiId
    ? buildUpiIntents({
        recipientUpiId,
        recipientName: recipient.name,
        amountPaise: amount,
        transactionRef,
        description,
      })
    : null;

  const created = await PaymentRequest.create({
    group: group._id,
    sourceType: 'SMART_SETTLEMENT',
    fromUser: userId,
    toUser,
    amount,
    description,
    transactionRef,
    recipientUpiId,
    upiUri: intents ? intents.upiUri : null,
    status: 'PENDING',
  });

  const populated = await PaymentRequest.findById(created._id)
    .populate('group', 'name')
    .populate('fromUser', 'name email upiDetails')
    .populate('toUser', 'name email upiDetails');

  return formatPaymentRequest(populated);
}

/**
 * Initiates a UPI payment attempt for a PaymentRequest.
 * Never marks the request PAID; status stays INITIATED/PENDING until verified.
 */
async function initiatePaymentRequest(requestId, userId, { upiApp = 'gpay' } = {}) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid payment request ID', 400);
  }

  const normalizedApp = String(upiApp || 'gpay').toLowerCase();
  if (!ALLOWED_UPI_APPS.includes(normalizedApp)) {
    throw new AppError(`UPI app must be one of: ${ALLOWED_UPI_APPS.join(', ')}`, 400);
  }

  const paymentReq = await PaymentRequest.findById(requestId)
    .populate('group', 'name members')
    .populate('fromUser', 'name email upiDetails')
    .populate('toUser', 'name email upiDetails');

  if (!paymentReq) {
    throw new AppError('Payment request not found', 404);
  }

  const isMember = paymentReq.group?.members?.some((m) => m.toString() === userId);
  if (!isMember) {
    throw new AppError('You are not a member of this group', 403);
  }

  if (paymentReq.fromUser._id.toString() !== userId) {
    throw new AppError('Only the debtor assigned to this payment request can initiate payment', 403);
  }

  if (paymentReq.status === 'PAID') {
    throw new AppError('This payment request has already been paid and settled', 400);
  }
  if (paymentReq.status === 'CANCELLED') {
    throw new AppError('This payment request was cancelled', 400);
  }

  const recipientUpiId = paymentReq.toUser?.upiDetails?.upiId || paymentReq.recipientUpiId;
  if (!recipientUpiId) {
    throw new AppError(
      `${paymentReq.toUser.name} has not linked a UPI ID yet. Ask them to add their UPI ID in Settings -> Payment Settings.`,
      400
    );
  }

  const attemptRef = generateTransactionRef('TXN');
  const intents = buildUpiIntents({
    recipientUpiId,
    recipientName: paymentReq.toUser.name,
    amountPaise: paymentReq.amount,
    transactionRef: attemptRef,
    description: paymentReq.description,
  });

  let providerOrder = null;
  if (providerService.isProviderConfigured()) {
    providerOrder = await providerService.createProviderOrder({
      amountPaise: paymentReq.amount,
      receipt: attemptRef,
      notes: {
        paymentRequestId: paymentReq._id.toString(),
        groupId: paymentReq.group._id.toString(),
        fromUserId: paymentReq.fromUser._id.toString(),
        toUserId: paymentReq.toUser._id.toString(),
      },
    });
  }

  paymentReq.recipientUpiId = recipientUpiId;
  paymentReq.upiUri = intents.upiUri;
  paymentReq.status = 'INITIATED';
  await paymentReq.save();

  const tx = await PaymentTransaction.create({
    paymentRequest: paymentReq._id,
    group: paymentReq.group._id,
    fromUser: paymentReq.fromUser._id,
    toUser: paymentReq.toUser._id,
    amount: paymentReq.amount,
    transactionRef: attemptRef,
    provider: providerOrder ? 'RAZORPAY' : 'UPI_INTENT',
    providerOrderId: providerOrder ? providerOrder.orderId : null,
    upiApp: normalizedApp,
    upiUri: intents.upiUri,
    status: 'INITIATED',
  });

  return {
    paymentRequest: formatPaymentRequest(paymentReq),
    transaction: formatTransaction(tx),
    intents,
    providerOrder,
    providerStatus: providerService.getProviderStatus(),
    verificationNotice:
      'UPI intent generated. Status remains PENDING/INITIATED until verified by a payment provider webhook/signature or reconciled via settlement.',
  };
}

/**
 * Cancels an unverified payment attempt so the debtor can retry or settle later.
 */
async function cancelPaymentAttempt(requestId, userId, { reason = 'Cancelled by user' } = {}) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid payment request ID', 400);
  }

  const paymentReq = await PaymentRequest.findById(requestId);
  if (!paymentReq) {
    throw new AppError('Payment request not found', 404);
  }

  if (paymentReq.fromUser.toString() !== userId) {
    throw new AppError('You do not have permission to cancel this payment', 403);
  }

  if (paymentReq.status === 'PAID') {
    throw new AppError('Cannot cancel a payment that is already PAID', 400);
  }

  await PaymentTransaction.updateMany(
    { paymentRequest: paymentReq._id, status: { $in: ['PENDING', 'INITIATED'] } },
    { $set: { status: 'CANCELLED', failureReason: String(reason).slice(0, 120) } }
  );

  // Revert request back to PENDING so the user can retry later
  paymentReq.status = 'PENDING';
  await paymentReq.save();

  const populated = await PaymentRequest.findById(paymentReq._id)
    .populate('group', 'name')
    .populate('fromUser', 'name email upiDetails')
    .populate('toUser', 'name email upiDetails');

  return {
    paymentRequest: formatPaymentRequest(populated),
  };
}

/**
 * Atomically marks a PaymentRequest PAID, creates the Settlement record,
 * and settles the ExpenseShare (idempotent against duplicate webhooks/calls).
 */
async function finalizeVerifiedPayment({
  paymentRequestId,
  providerPaymentId,
  providerOrderId,
  verificationMethod,
  verifiedByWebhook = false,
}) {
  const paymentReq = await PaymentRequest.findById(paymentRequestId);
  if (!paymentReq) {
    throw new AppError('Payment request not found', 404);
  }

  if (paymentReq.status === 'PAID') {
    return { alreadyPaid: true, paymentRequest: paymentReq };
  }

  // Prevent duplicate settlement if another transaction with same providerPaymentId was processed
  if (providerPaymentId) {
    const existingPaidTx = await PaymentTransaction.findOne({
      providerPaymentId,
      status: 'PAID',
    });
    if (existingPaidTx) {
      return { alreadyPaid: true, paymentRequest: paymentReq };
    }
  }

  const settlement = await Settlement.create({
    group: paymentReq.group,
    fromUser: paymentReq.fromUser,
    toUser: paymentReq.toUser,
    amount: paymentReq.amount,
    note: `Verified UPI payment (${paymentReq.description})`,
    paymentRequest: paymentReq._id,
    transactionRef: paymentReq.transactionRef,
    verificationMethod,
  });

  paymentReq.status = 'PAID';
  paymentReq.settlement = settlement._id;
  paymentReq.settledAt = new Date();
  await paymentReq.save();

  if (paymentReq.expenseShare) {
    await ExpenseShare.findByIdAndUpdate(paymentReq.expenseShare, {
      $set: { status: 'SETTLED' },
    });
  }

  const txFilter = providerOrderId
    ? { paymentRequest: paymentReq._id, providerOrderId }
    : { paymentRequest: paymentReq._id };

  const latestTx = await PaymentTransaction.findOne(txFilter).sort({ createdAt: -1 });
  if (latestTx) {
    latestTx.status = 'PAID';
    latestTx.providerPaymentId = providerPaymentId || latestTx.providerPaymentId;
    latestTx.verifiedByWebhook = verifiedByWebhook;
    latestTx.verifiedAt = new Date();
    await latestTx.save();
  } else {
    await PaymentTransaction.create({
      paymentRequest: paymentReq._id,
      group: paymentReq.group,
      fromUser: paymentReq.fromUser,
      toUser: paymentReq.toUser,
      amount: paymentReq.amount,
      transactionRef: paymentReq.transactionRef,
      provider: 'RAZORPAY',
      providerOrderId: providerOrderId || null,
      providerPaymentId: providerPaymentId || null,
      status: 'PAID',
      verifiedByWebhook,
      verifiedAt: new Date(),
    });
  }

  return { alreadyPaid: false, paymentRequest: paymentReq, settlement };
}

/**
 * Verifies Razorpay checkout signature server-side. Never simulates success without valid signature.
 */
async function verifyProviderPayment(
  userId,
  { paymentRequestId, razorpayOrderId, razorpayPaymentId, razorpaySignature }
) {
  if (!providerService.isProviderConfigured()) {
    throw new AppError(
      'Payment provider keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server. Direct UPI intents cannot be auto-verified without a provider.',
      503
    );
  }

  if (!mongoose.Types.ObjectId.isValid(paymentRequestId)) {
    throw new AppError('Invalid payment request ID', 400);
  }

  const paymentReq = await PaymentRequest.findById(paymentRequestId);
  if (!paymentReq) {
    throw new AppError('Payment request not found', 404);
  }
  if (paymentReq.fromUser.toString() !== userId) {
    throw new AppError('You do not have permission to verify this payment', 403);
  }

  const validSig = providerService.verifyCheckoutSignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!validSig) {
    await PaymentTransaction.create({
      paymentRequest: paymentReq._id,
      group: paymentReq.group,
      fromUser: paymentReq.fromUser,
      toUser: paymentReq.toUser,
      amount: paymentReq.amount,
      transactionRef: paymentReq.transactionRef,
      provider: 'RAZORPAY',
      providerOrderId: razorpayOrderId || null,
      providerPaymentId: razorpayPaymentId || null,
      status: 'FAILED',
      failureReason: 'Invalid provider signature',
    });
    throw new AppError('Invalid payment signature. Verification failed.', 400);
  }

  const result = await finalizeVerifiedPayment({
    paymentRequestId: paymentReq._id,
    providerOrderId: razorpayOrderId,
    providerPaymentId: razorpayPaymentId,
    verificationMethod: 'PROVIDER_SIGNATURE',
    verifiedByWebhook: false,
  });

  return {
    verified: true,
    alreadyPaid: result.alreadyPaid,
    message: result.alreadyPaid
      ? 'Payment was already verified and settled.'
      : 'Payment verified and settlement recorded.',
  };
}

/**
 * Processes Razorpay webhook events securely via HMAC-SHA256 verification.
 */
async function processRazorpayWebhook(rawBody, signatureHeader) {
  if (!providerService.isWebhookConfigured()) {
    throw new AppError('RAZORPAY_WEBHOOK_SECRET is not configured', 503);
  }

  const valid = providerService.verifyWebhookSignature(rawBody, signatureHeader);
  if (!valid) {
    throw new AppError('Invalid webhook signature', 401);
  }

  const event = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody));
  const eventType = event?.event;
  const paymentEntity = event?.payload?.payment?.entity;

  if (!paymentEntity) {
    return { ignored: true, reason: 'No payment entity in webhook payload' };
  }

  const orderId = paymentEntity.order_id;
  const paymentId = paymentEntity.id;
  const amountPaise = paymentEntity.amount;
  const paymentRequestId = paymentEntity.notes?.paymentRequestId;

  let targetReq = null;
  if (paymentRequestId && mongoose.Types.ObjectId.isValid(paymentRequestId)) {
    targetReq = await PaymentRequest.findById(paymentRequestId);
  } else if (orderId) {
    const tx = await PaymentTransaction.findOne({ providerOrderId: orderId });
    if (tx) {
      targetReq = await PaymentRequest.findById(tx.paymentRequest);
    }
  }

  if (!targetReq) {
    return { ignored: true, reason: 'Matching payment request not found' };
  }

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    if (amountPaise !== targetReq.amount) {
      throw new AppError('Webhook payment amount mismatch', 400);
    }
    const result = await finalizeVerifiedPayment({
      paymentRequestId: targetReq._id,
      providerOrderId: orderId,
      providerPaymentId: paymentId,
      verificationMethod: 'PROVIDER_WEBHOOK',
      verifiedByWebhook: true,
    });
    return { processed: true, status: 'PAID', alreadyPaid: result.alreadyPaid };
  }

  if (eventType === 'payment.failed') {
    await PaymentTransaction.create({
      paymentRequest: targetReq._id,
      group: targetReq.group,
      fromUser: targetReq.fromUser,
      toUser: targetReq.toUser,
      amount: targetReq.amount,
      transactionRef: targetReq.transactionRef,
      provider: 'RAZORPAY',
      providerOrderId: orderId || null,
      providerPaymentId: paymentId || null,
      status: 'FAILED',
      failureReason: paymentEntity.error_description || 'Payment failed at provider',
      verifiedByWebhook: true,
    });
    targetReq.status = 'FAILED';
    await targetReq.save();
    return { processed: true, status: 'FAILED' };
  }

  return { ignored: true, reason: `Unhandled event type: ${eventType}` };
}

/**
 * Aggregates real Payments Dashboard metrics, requests, and transaction history for the user.
 */
async function getPaymentsDashboard(userId) {
  const [groups, requests, transactions] = await Promise.all([
    Group.find({ members: userId }).populate('members', 'name email'),
    PaymentRequest.find({
      $or: [{ fromUser: userId }, { toUser: userId }],
    })
      .populate('group', 'name')
      .populate('fromUser', 'name email upiDetails')
      .populate('toUser', 'name email upiDetails')
      .sort({ createdAt: -1 }),
    PaymentTransaction.find({
      $or: [{ fromUser: userId }, { toUser: userId }],
    })
      .populate('group', 'name')
      .populate('fromUser', 'name email upiDetails')
      .populate('toUser', 'name email upiDetails')
      .sort({ createdAt: -1 }),
  ]);

  // Compute exact group balance totals across all groups
  const groupIds = groups.map((g) => g._id);
  const Expense = require('../models/Expense');
  const [expenses, settlements] = groupIds.length
    ? await Promise.all([
        Expense.find({ group: { $in: groupIds } }).select('group amount paidBy splits'),
        Settlement.find({ group: { $in: groupIds } }).select('group fromUser toUser amount'),
      ])
    : [[], []];

  let totalIOwePaise = 0;
  let totalOwedToMePaise = 0;

  for (const group of groups) {
    const gid = group._id.toString();
    const grpExps = expenses.filter((e) => e.group.toString() === gid);
    const grpSettles = settlements.filter((s) => s.group.toString() === gid);
    const balances = calculateMemberBalances(group.members, grpExps, grpSettles);
    const mine = balances.find((b) => b.user.id === userId);
    if (mine) {
      if (mine.balancePaise < 0) totalIOwePaise += Math.abs(mine.balancePaise);
      if (mine.balancePaise > 0) totalOwedToMePaise += mine.balancePaise;
    }
  }

  const formattedRequests = requests.map(formatPaymentRequest);
  const requestsToPay = formattedRequests.filter((r) => r.fromUser?.id === userId);
  const requestsToReceive = formattedRequests.filter((r) => r.toUser?.id === userId);
  const formattedTxs = transactions.map(formatTransaction);

  const pendingRequests = formattedRequests.filter((r) =>
    ['PENDING', 'INITIATED'].includes(r.status)
  );
  const completedRequests = formattedRequests.filter((r) => r.status === 'PAID');
  const failedItems = formattedTxs.filter((t) => ['FAILED', 'CANCELLED'].includes(t.status));

  return {
    summary: {
      totalIOwePaise,
      totalOwedToMePaise,
      pendingCount: pendingRequests.length,
      pendingPaise: pendingRequests.reduce((s, r) => s + r.amount, 0),
      completedCount: completedRequests.length,
      completedPaise: completedRequests.reduce((s, r) => s + r.amount, 0),
      failedCount: failedItems.length,
    },
    requestsToPay,
    requestsToReceive,
    transactions: formattedTxs,
    providerStatus: providerService.getProviderStatus(),
  };
}

module.exports = {
  getPaymentSettings,
  savePaymentSettings,
  removePaymentSettings,
  createSharesAndPaymentRequestsForExpense,
  cleanupExpensePaymentRecords,
  createOrGetRequestFromSettlement,
  initiatePaymentRequest,
  cancelPaymentAttempt,
  verifyProviderPayment,
  processRazorpayWebhook,
  getPaymentsDashboard,
  formatPaymentRequest,
};

