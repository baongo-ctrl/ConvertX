/**
 * Lead tracking for the SPA. Pushes a GA4 recommended event to the GTM dataLayer
 * after a real, successful form submission. Same payload shape as
 * CXHubSpot.trackLead in public/js/cx-hubspot.js:
 *   { event: 'generate_lead', form_name, page_path, language }
 * Call it only on the success path (not for honeypot, validation errors or throttled attempts).
 */

export type LeadFormName = 'home_contact' | 'resource_download' | 'webinar' | 'chat';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

export function trackLead(
  formName: LeadFormName | string,
  language: 'vi' | 'en',
  extra?: Record<string, unknown>,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      ...(extra ?? {}),
      event: 'generate_lead',
      form_name: formName,
      page_path: window.location.pathname,
      language,
    });
  } catch (err) {
    console.warn('[trackLead] failed:', err);
  }
}
