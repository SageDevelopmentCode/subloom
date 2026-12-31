import { formatPhone } from '@mobile/lib/validate';

/** A number to press, and how it reads. */
export const phoneOf = (phone: string | null | undefined) => (phone ? { href: `tel:${phone}`, text: formatPhone(phone) } : null);
