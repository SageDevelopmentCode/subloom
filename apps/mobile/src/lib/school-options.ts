// How a school can describe itself. The sign-up asks, and an invite tells the sub.

export const KID_COUNTS = [
  { value: '1-10', label: '1 to 10' },
  { value: '11-20', label: '11 to 20' },
  { value: '21-40', label: '21 to 40' },
  { value: '41+', label: '41 or more' },
] as const;
export type KidCount = (typeof KID_COUNTS)[number]['value'];

export const TEACHING_STYLES = [
  { value: 'projects', label: 'Projects', icon: 'pencil' },
  { value: 'montessori', label: 'Montessori', icon: 'blocks' },
  { value: 'classical', label: 'Classical', icon: 'columns' },
  { value: 'faith', label: 'Faith', icon: 'heart' },
  { value: 'nature', label: 'Nature', icon: 'leaf' },
  { value: 'other', label: 'Other', icon: 'dots' },
] as const;
export type TeachingStyle = (typeof TEACHING_STYLES)[number]['value'];
