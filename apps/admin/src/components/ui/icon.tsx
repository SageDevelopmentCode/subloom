import { ICON_PATHS, type IconName } from '@mobile/components/ui/icon-paths';

type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number };

/** Always decorative. Put the meaning in the text or label next to it. */
export function Icon({ name, size = 22, color = 'currentColor', strokeWidth = 2.2 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
