import { Platform, Share } from 'react-native';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/**
 * Shares text with the phone's share sheet or the browser's (Web Share API). Browsers
 * without one (desktop Firefox, some in-app browsers) copy it instead, so the button
 * always does something. Returns what happened, for a short confirmation on screen.
 */
export async function shareText(text: string, title?: string): Promise<ShareResult> {
  try {
    if (Platform.OS !== 'web') {
      const r = await Share.share({ message: text, title });
      return r.action === Share.dismissedAction ? 'cancelled' : 'shared';
    }
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: { title?: string; text: string }) => Promise<void> }) : null;
    if (nav?.share) {
      try {
        await nav.share({ title, text });
        return 'shared';
      } catch (e) {
        // The listener closed the share sheet; anything else falls through to copying.
        if ((e as Error)?.name === 'AbortError') return 'cancelled';
      }
    }
    if (nav?.clipboard) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
    return 'failed';
  } catch {
    return 'failed';
  }
}

/** Copies text (web only); false when the browser doesn't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** What to tell the listener after shareText(); nothing when the share sheet handled it. */
export const SHARE_NOTE: Record<ShareResult, string | null> = {
  shared: null,
  cancelled: null,
  copied: 'Copied. Paste it into WhatsApp or any app.',
  failed: 'This browser couldn’t share or copy. Select the text and copy it.',
};
