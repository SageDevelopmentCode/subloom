import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useSignOut } from '@/lib/use-sign-out';

type AccountSheetProps = { open: boolean; title: string; children: ReactNode; onClose: () => void };

/** Who is signed in, and the way out. */
export function AccountSheet({ open, title, children, onClose }: AccountSheetProps) {
  const { leaving, leave } = useSignOut();
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <Text type="lead">{children}</Text>
      <Text type="lead" color="muted">
        You need a code from your email to sign in again.
      </Text>
      <Button kind="secondary" label="Sign out" busyLabel="Signing out" busy={leaving} onPress={leave} />
    </Sheet>
  );
}
