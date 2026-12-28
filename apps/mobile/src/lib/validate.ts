// Each check returns what to fix in plain words, or null when the value is fine.

export type Check = string | null;

export function checkName(value: string): Check {
  return value.trim().length >= 2 ? null : 'Enter your name.';
}

export function checkEmail(value: string): Check {
  const email = value.trim();
  if (!email) return 'Enter your email.';
  if (!email.includes('@')) return 'An email needs an @, like kim@example.com.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? null : 'Check the part after the @, like example.com.';
}

/** For a reference. It has to be someone else, and not the same person twice. */
export function checkReferenceEmail(value: string, own: string | null | undefined, other: string | null | undefined): Check {
  const email = value.trim().toLowerCase();
  if (!email) return 'Enter their email.';
  const wrong = checkEmail(email);
  if (wrong) return wrong;
  if (email === own?.toLowerCase()) return 'That is your own email. Enter theirs.';
  return email === other?.toLowerCase() ? 'You already added them. Pick someone else.' : null;
}

/** For someone a school knows. `asked` are the emails it already has an open invite for. */
export function checkKnownEmail(value: string, own: string | null | undefined, asked: readonly string[]): Check {
  const wrong = checkReferenceEmail(value, own, null);
  if (wrong) return wrong;
  const email = value.trim().toLowerCase();
  return asked.some((other) => other.toLowerCase() === email) ? 'You already invited this email. See In progress.' : null;
}

/** For someone who can vouch. Nobody can vouch for themselves. */
export function checkVouchEmail(value: string, own: string | null | undefined): Check {
  return checkReferenceEmail(value, own, null);
}

/** The ten digits of a US number, without a leading 1. */
export function phoneDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  return (digits.startsWith('1') ? digits.slice(1) : digits).slice(0, 10);
}

/** Formats as you type: (555) 010-0142. */
export function formatPhone(value: string): string {
  const d = phoneDigits(value);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function checkPhone(value: string): Check {
  const count = phoneDigits(value).length;
  if (count === 0) return 'Enter your mobile number.';
  return count === 10 ? null : 'A mobile number has 10 digits.';
}

export function checkSchoolName(value: string): Check {
  return value.trim().length >= 2 ? null : 'Enter the name of your school.';
}

export function checkStreet(value: string): Check {
  const street = value.trim();
  if (!street) return 'Enter the street address.';
  // It gets matched to the papers, so a street name on its own isn't enough.
  return /\d/.test(street) && /[a-z]/i.test(street) ? null : 'Add the number and the street, like 12 Oak St.';
}

export function checkCity(value: string): Check {
  return value.trim().length >= 2 ? null : 'Enter the city.';
}

/** Digits, with a dash before the last four when there are more than five. */
export function formatZip(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 9);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function checkZip(value: string): Check {
  if (!value.trim()) return 'Enter the ZIP code.';
  return /^\d{5}(-\d{4})?$/.test(value.trim()) ? null : 'A ZIP code has 5 digits.';
}
