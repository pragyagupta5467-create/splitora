import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useToast } from '../context/ToastContext';
import { cancelPaymentAttempt, initiatePaymentRequest } from '../services/paymentService';
import { formatPaise } from '../utils/money';
import AlertBanner from './AlertBanner';
import PaymentStatusBadge from './PaymentStatusBadge';
import Spinner from './Spinner';

const UPI_APPS = [
  { id: 'gpay', label: 'Google Pay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'bhim', label: 'BHIM / Any UPI' },
];

export default function PayNowModal({
  isOpen,
  onClose,
  paymentRequest,
  onPaymentStateChanged,
}) {
  const toast = useToast();

  const [selectedApp, setSelectedApp] = useState('gpay');
  const [initiating, setInitiating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [sessionData, setSessionData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setSessionData(null);
      setQrDataUrl('');
      setError('');
      return;
    }
    setError('');
    setSessionData(null);
    setQrDataUrl('');
  }, [isOpen, paymentRequest?.id]);

  useEffect(() => {
    let active = true;
    async function renderQr() {
      const uri = sessionData?.intents?.upiUri;
      if (!uri) {
        if (active) setQrDataUrl('');
        return;
      }
      try {
        const url = await QRCode.toDataURL(uri, { width: 220, margin: 1 });
        if (active) setQrDataUrl(url);
      } catch {
        if (active) setQrDataUrl('');
      }
    }
    renderQr();
    return () => {
      active = false;
    };
  }, [sessionData]);

  if (!isOpen || !paymentRequest) return null;

  async function handleGenerateIntent() {
    setError('');
    setInitiating(true);
    try {
      const res = await initiatePaymentRequest(paymentRequest.id, { upiApp: selectedApp });
      setSessionData(res);
      toast.info(
        'UPI payment intent generated. Complete payment in your UPI app; status remains awaiting verification until confirmed.',
        'UPI Intent Ready'
      );
      if (onPaymentStateChanged) {
        await onPaymentStateChanged();
      }
    } catch (err) {
      setError(err.message || 'Could not initiate UPI payment.');
    } finally {
      setInitiating(false);
    }
  }

  async function handleCancelAttempt() {
    setError('');
    setCancelling(true);
    try {
      await cancelPaymentAttempt(paymentRequest.id, 'Cancelled by user');
      toast.info('Payment attempt cancelled. Request remains pending.', 'Attempt cancelled');
      setSessionData(null);
      if (onPaymentStateChanged) {
        await onPaymentStateChanged();
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to cancel attempt.');
    } finally {
      setCancelling(false);
    }
  }

  function getSelectedAppUri() {
    if (!sessionData?.intents) return '#';
    if (selectedApp === 'gpay') return sessionData.intents.gpayUri;
    if (selectedApp === 'phonepe') return sessionData.intents.phonepeUri;
    if (selectedApp === 'paytm') return sessionData.intents.paytmUri;
    return sessionData.intents.upiUri;
  }

  async function handleCopyUpiUri() {
    if (!sessionData?.intents?.upiUri) return;
    try {
      await navigator.clipboard.writeText(sessionData.intents.upiUri);
      toast.success('UPI payment link copied to clipboard.');
    } catch {
      toast.error('Clipboard copy failed.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-now-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="pay-now-modal-title"
                className="text-lg font-semibold text-slate-900 dark:text-white"
              >
                Pay via UPI
              </h2>
              <PaymentStatusBadge
                status={sessionData?.paymentRequest?.status || paymentRequest.status}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Authorize payment directly in your UPI app. No PINs or OTPs are collected here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div className="mt-4">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        </div>

        {/* Summary Card */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-navy-950/60">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Amount Owed</span>
            <span className="text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
              {formatPaise(paymentRequest.amount)}
            </span>
          </div>
          <dl className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Pay To</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">
                {paymentRequest.toUser?.name}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Recipient UPI ID</dt>
              <dd className="font-mono font-medium text-lavender-700 dark:text-lavender-300">
                {paymentRequest.recipientUpiId || 'Not linked yet'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">For</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-200">
                {paymentRequest.description}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Reference</dt>
              <dd className="font-mono text-slate-600 dark:text-slate-300">
                {sessionData?.transaction?.transactionRef || paymentRequest.transactionRef}
              </dd>
            </div>
          </dl>
        </div>

        {/* Select App + Generate Intent */}
        {!sessionData ? (
          <div className="mt-5 space-y-4">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Choose UPI Application
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {UPI_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedApp(app.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      selectedApp === app.id
                        ? 'border-lavender-500 bg-lavender-50 text-lavender-800 dark:border-lavender-400 dark:bg-lavender-500/15 dark:text-lavender-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-950 dark:text-slate-200'
                    }`}
                  >
                    {app.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={initiating}
              onClick={handleGenerateIntent}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
            >
              {initiating && <Spinner size="sm" className="border-white/40 border-t-white" />}
              <span>{initiating ? 'Generating UPI Intent...' : 'Generate UPI Payment Link & QR'}</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {qrDataUrl && (
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-navy-950">
                <img
                  src={qrDataUrl}
                  alt="UPI Payment QR Code"
                  className="h-44 w-44 rounded-lg bg-white p-1.5"
                />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Scan with Google Pay, PhonePe, Paytm, or any BHIM UPI app
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href={getSelectedAppUri()}
                className="inline-flex flex-1 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Open UPI App
              </a>
              <button
                type="button"
                onClick={handleCopyUpiUri}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
              >
                Copy UPI URI
              </button>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">Honest Verification Policy</p>
              <p className="mt-1 leading-relaxed">
                {sessionData.verificationNotice}{' '}
                {!sessionData.providerStatus?.configured &&
                  'Razorpay keys are not configured on this server, so direct UPI transfers cannot auto-confirm via webhook.'}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelAttempt}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Attempt'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

