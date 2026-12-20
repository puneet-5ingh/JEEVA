// Cookie and analytics consent. Visit tracking runs only after the visitor clicks Accept.
export const CONSENT_KEY = "jeeva-cookie-consent-v1";
export const CONSENT_CHANGED_EVENT = "jeeva-consent-changed";
export const CONSENT_OPEN_EVENT = "jeeva-cookie-settings-open";

export type ConsentChoice = "accepted" | "declined";

export function readConsent(): ConsentChoice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "accepted" || value === "declined" ? value : null;
  } catch {
    return null;
  }
}

export function writeConsent(choice: ConsentChoice) {
  try {
    window.localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  if (choice === "declined") {
    // Remove the visitor cookie so nothing is linked to this browser any more.
    document.cookie = "jeeva_visitor=; path=/; max-age=0; samesite=lax";
  }
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}
