export function formatInrPrice(val) {
  const num = Number(val) || 0;
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(0)} Lakh`;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function getInitials(name, fallback = 'U') {
  return (name || fallback)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export const STAGE_LABELS = {
  new_lead: { label: 'New Lead', cls: 'bg-blue-100 text-blue-800' },
  site_visit_scheduled: { label: 'Site Visit', cls: 'bg-amber-100 text-amber-800' },
  token_biana_pending: { label: 'Token / Biana', cls: 'bg-purple-100 text-purple-800' },
  deal_closed: { label: 'Deal Closed', cls: 'bg-emerald-100 text-emerald-800' },
};
