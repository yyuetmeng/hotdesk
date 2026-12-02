// Fixed, app-written text for a failed load (security review 2026-11-23, Fortify "System Information Leak: External").
// Only the HTTP status picks the wording; nothing from the server's error body or the exception is ever shown, so no
// server or system detail can reach the page. Actions that must show the server's reason (booking, check-in) do not
// use this.

/** The message for a failed load of `what` (e.g. 'the audit log'). `invalid` overrides the text for a 400. */
export function loadErrorText(err, what, { invalid } = {}) {
  const status = Number(err?.status) || 0;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return `You do not have access to ${what}.`;
  if (status === 404) return `${what.charAt(0).toUpperCase()}${what.slice(1)} could not be found.`;
  if (status === 400) return invalid ?? `The request for ${what} was not valid. Check the options and try again.`;
  return `Unable to load ${what}. Please try again.`;
}
