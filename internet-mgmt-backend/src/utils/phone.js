// Normalise Kenyan numbers to the 2547XXXXXXXX / 2541XXXXXXXX format Daraja expects.
export function normalizePhone(input) {
  const digits = String(input ?? '').replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(digits)) return null;

  let n = digits;
  if (n.startsWith('254')) n = n.slice(3);
  else if (n.startsWith('0')) n = n.slice(1);

  return /^[17]\d{8}$/.test(n) ? `254${n}` : null;
}
