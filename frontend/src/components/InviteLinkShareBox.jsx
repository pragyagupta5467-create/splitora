import { useRef, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { buildWhatsAppInviteUrl, copyInviteUrl } from '../utils/inviteShare';
import WhatsAppIcon from './WhatsAppIcon';

export default function InviteLinkShareBox({ inviteLink, groupName }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [copied, setCopied] = useState(false);

  if (!inviteLink) return null;

  async function handleCopy() {
    const result = await copyInviteUrl(inviteLink);
    if (result.ok) {
      setCopied(true);
      toast.success('Link copied successfully');
      window.setTimeout(() => setCopied(false), 2500);
      return;
    }

    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
    toast.error(result.message);
  }

  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-lavender-200 bg-white/80 p-3 dark:border-lavender-500/30 dark:bg-navy-900/80">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-lavender-950 dark:text-lavender-200">
          Shareable Invitation Link (expires in 72 hours)
        </span>
      </div>

      <input
        ref={inputRef}
        type="text"
        readOnly
        onClick={(e) => e.target.select()}
        value={inviteLink}
        aria-label="Generated invitation link"
        className="w-full rounded-lg border border-lavender-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 focus:border-lavender-500 focus:outline-none dark:border-lavender-500/30 dark:bg-navy-950 dark:text-slate-200"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
        >
          <span>{copied ? 'Copied! Copy Again' : 'Copy Link'}</span>
        </button>

        <a
          href={buildWhatsAppInviteUrl({ groupName, inviteUrl: inviteLink })}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1EBE5B]"
        >
          <WhatsAppIcon className="h-3.5 w-3.5" />
          <span>Share on WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

