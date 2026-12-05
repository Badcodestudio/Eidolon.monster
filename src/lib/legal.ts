// Edit these in one place. Bump TERMS_VERSION whenever the Terms, Rules or Privacy text changes in a way users must accept again.
export const TERMS_VERSION = '2026-10-26';
export const TERMS_DATE = 'October 26, 2026';
export const OPERATOR = 'Badcode.Studio (BADCODE.STUDIO), Ontario, Canada';
export const CONTACT_EMAIL = 'support@eidolon.monster'; // change to an inbox you actually read

// Where subscribers manage or cancel their plan: the Stripe customer portal "login link"
// (Stripe dashboard -> Settings -> Billing -> Customer portal -> Login link). While it is
// empty, the Manage subscription button opens an email to CONTACT_EMAIL instead.
export const BILLING_PORTAL_URL = '';

// Designated agent for copyright (DMCA) notices. Register the same details with the US
// Copyright Office (dmca.copyright.gov) so the safe-harbour protection applies.
export const COPYRIGHT_AGENT =
  'Copyright Agent, Badcode.Studio, PO Box 51081, RPO Milton Central, Milton, Ontario L9T 2P2, Canada';

export const MANAGE_SUBSCRIPTION_HREF =
  BILLING_PORTAL_URL || `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Cancel or change my Eidolon subscription')}`;
