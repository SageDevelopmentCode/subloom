/** The papers that can show a school is real, and what to call each one. */
export const PROOFS = [
  { value: 'registration', label: 'State registration', icon: 'paper' },
  { value: 'listing', label: 'School-choice listing', icon: 'listing' },
  { value: 'lease', label: 'Lease or insurance', icon: 'key' },
] as const;

export type Proof = (typeof PROOFS)[number]['value'];

export function proofName(type: string | null | undefined): string | undefined {
  return PROOFS.find((proof) => proof.value === type)?.label;
}
