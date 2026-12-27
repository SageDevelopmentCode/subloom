import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { PlainHeader, Screen, type ScreenProps } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

type EditScreenProps = Omit<ScreenProps, 'header' | 'hero' | 'topInset' | 'footer'> & {
  title: string;
  lead?: ReactNode;
  /** What went wrong when they pressed Save. Their answers stay on the screen. */
  problem?: string | null;
  saving: boolean;
  /** What it did, once it worked. */
  done: string | null;
  busyLabel?: string;
  onSave: () => void;
};

/** One part of the profile, opened to change it. */
export function EditScreen({ title, lead, problem, saving, done, busyLabel = 'Saving', onSave, gap = 20, children, ...rest }: EditScreenProps) {
  return (
    <Screen
      {...rest}
      gap={gap}
      header={<PlainHeader title={title} back="/home" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Save" busyLabel={busyLabel} busy={saving} done={done} onPress={onSave} />
        </>
      }>
      {lead && (
        <Text type="lead" color="muted" style={styles.lead}>
          {lead}
        </Text>
      )}
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({ lead: { marginTop: -4 } });
