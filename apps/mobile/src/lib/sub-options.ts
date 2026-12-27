// What a sub can answer, and what to call each answer. Shared with apps/admin, so nothing here can
// depend on React Native.

export const EXPERIENCE = [
  { value: 'teacher', label: 'Teacher', icon: 'book' },
  { value: 'tutor', label: 'Tutor or coach', icon: 'pencil' },
  { value: 'homeschool', label: 'Homeschool parent', icon: 'home' },
  { value: 'student_teacher', label: 'Student teacher', icon: 'cap' },
  { value: 'other', label: 'Other', icon: 'dots' },
] as const;

export const AGE_GROUPS = [
  { value: '3-5', label: '3 to 5' },
  { value: '6-7', label: '6 to 7' },
  { value: '8-10', label: '8 to 10' },
  { value: '11-14', label: '11 to 14' },
  { value: '15+', label: '15 and up' },
] as const;

export const TRAINING = [
  { value: 'cpr', label: 'CPR', icon: 'heart' },
  { value: 'first_aid', label: 'First aid', icon: 'cross' },
  { value: 'none', label: 'None yet', icon: 'dots' },
] as const;

export const MILES = [
  { value: '5', label: '5 miles', icon: 'near' },
  { value: '10', label: '10 miles', icon: 'far' },
  { value: '20', label: '20 miles', icon: 'farther' },
] as const;

export const EARLY_ALERTS = [
  { value: 'yes', label: 'Yes, from 5:30 a.m.', icon: 'bell' },
  { value: 'no', label: 'No, let me sleep', icon: 'moon' },
] as const;

export const RELATIONSHIPS = [
  { value: 'boss', label: 'Boss' },
  { value: 'coworker', label: 'Coworker' },
  { value: 'parent', label: "Kid's parent" },
] as const;

export type Experience = (typeof EXPERIENCE)[number]['value'];
export type AgeGroup = (typeof AGE_GROUPS)[number]['value'];
export type Training = (typeof TRAINING)[number]['value'];
export type Relationship = (typeof RELATIONSHIPS)[number]['value'];

/** The labels for saved values, in the order they were offered. */
export function labelsOf(options: readonly { value: string; label: string }[], values: readonly string[]): string[] {
  return options.filter(({ value }) => values.includes(value)).map(({ label }) => label);
}

/** Labels as one line: "Teacher, tutor or coach". Short forms such as CPR keep their capitals. */
export function inLine(labels: readonly string[]): string {
  return labels.map((label, i) => (i === 0 || label === label.toUpperCase() ? label : label[0].toLowerCase() + label.slice(1))).join(', ');
}

/** "Ages 3 to 10, 15 and up". Groups next to each other read as one. Null when nothing is picked. */
export function agesWords(values: readonly string[]): string | null {
  const runs: { from: string; to: string }[] = [];
  let previous = false;
  for (const { value } of AGE_GROUPS) {
    const picked = values.includes(value);
    if (picked) {
      // The oldest group has no end: "15+".
      const [from, to = ''] = value.replace('+', '').split('-');
      if (previous) runs[runs.length - 1].to = to;
      else runs.push({ from, to });
    }
    previous = picked;
  }
  if (runs.length === 0) return null;
  return `Ages ${runs.map(({ from, to }) => (to ? `${from} to ${to}` : `${from} and up`)).join(', ')}`;
}

/** Turns one answer on or off. */
export function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((other) => other !== value) : [...list, value];
}

/** "None yet" can't be true together with anything else, so each side clears the other. */
export function toggleTraining(list: readonly Training[], value: Training): Training[] {
  if (value === 'none') return list.includes('none') ? [] : ['none'];
  return toggle(list.filter((other) => other !== 'none'), value);
}

/** What to call someone when we talk to them: "Sam". */
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0];
}

/** How a school sees someone before they are hired: "Sam L." */
export function publicName(fullName: string | null | undefined): string {
  const names = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (names.length < 2) return names[0] ?? '';
  return `${names[0]} ${names[names.length - 1][0].toUpperCase()}.`;
}
