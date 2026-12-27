import type { CommunicationResponse } from '@/types/api';

export async function executeHandoff(response: CommunicationResponse): Promise<void> {
  const { handoff, log } = response;
  if (handoff.mode === 'deeplink' && handoff.url) {
    window.open(handoff.url, '_blank', 'noopener,noreferrer');
    return;
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(log.message);
  }
}
