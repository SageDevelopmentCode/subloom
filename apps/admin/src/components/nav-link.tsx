'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { PropsWithChildren } from 'react';

import type { IconName } from '@mobile/components/ui/icon-paths';

import styles from './nav-link.module.css';
import { Icon } from './ui/icon';
import { LinkSpinner } from './ui/spinner';

type NavLinkProps = PropsWithChildren<{ href: string; icon: IconName; count?: number }>;

export function NavLink({ href, icon, count, children }: NavLinkProps) {
  const path = usePathname();
  const here = href === '/' ? path === '/' : path.startsWith(href);
  return (
    <Link href={href} className={styles.link} aria-current={here ? 'page' : undefined}>
      <LinkSpinner size={22}>
        <Icon name={icon} />
      </LinkSpinner>
      {children}
      {!!count && (
        <span className={styles.count}>
          {count}
          <span className="sr-only"> waiting</span>
        </span>
      )}
    </Link>
  );
}
