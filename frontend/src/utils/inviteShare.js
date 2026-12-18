/**
 * Copies an invitation link to the system clipboard and handles permission errors gracefully.
 * @param {string} url
 * @returns {Promise<{ ok: boolean, message?: string }>}
 */
export async function copyInviteUrl(url) {
  if (!url) {
    return { ok: false, message: 'No invitation link available to copy.' };
  }

  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return {
      ok: false,
      message: 'Clipboard access is unavailable in this browser context. Please copy manually.',
    };
  }

  try {
    await navigator.clipboard.writeText(url);
    return { ok: true };
  } catch (err) {
    if (err?.name === 'NotAllowedError') {
      return {
        ok: false,
        message: 'Clipboard permission denied. Please allow clipboard access or copy manually.',
      };
    }
    return {
      ok: false,
      message: 'Unable to copy to clipboard. Please copy the invitation link manually.',
    };
  }
}

/**
 * Builds an official WhatsApp click-to-chat URL with prefilled group invitation message.
 * @param {{ groupName?: string, inviteUrl: string }} params
 * @returns {string}
 */
export function buildWhatsAppInviteUrl({ groupName, inviteUrl }) {
  const safeGroupName = (groupName || '').trim() || 'Splitora Group';
  const message = [
    "Hey! I've invited you to join my group on Splitora.",
    '',
    `Group: ${safeGroupName}`,
    '',
    'Join our group and start splitting expenses easily.',
    '',
    'Accept your invitation here:',
    inviteUrl,
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

