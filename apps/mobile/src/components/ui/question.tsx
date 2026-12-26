import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Screen, type ScreenProps } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

type QuestionScreenProps = Omit<ScreenProps, 'header' | 'hero' | 'topInset' | 'footer'> & {
  title: string;
  /** One line under the title. */
  lead?: ReactNode;
  /** What went wrong when they pressed the button. */
  problem?: string | null;
  /** Other ways forward, above the button. */
  extra?: ReactNode;
  label?: string;
  busy?: boolean;
  busyLabel?: string;
  onContinue: () => void;
};

/** One question of the sign-up. The flowers and the back button above it belong to the layout. */
export function QuestionScreen({
  title,
  lead,
  problem,
  extra,
  label = 'Continue',
  busy,
  busyLabel = 'Saving',
  onContinue,
  gap = 20,
  children,
  ...rest
}: QuestionScreenProps) {
  return (
    <Screen
      {...rest}
      gap={gap}
      topInset={false}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {extra}
          <Button label={label} busyLabel={busyLabel} busy={busy} onPress={onContinue} />
        </>
      }>
      <View style={styles.heading}>
        <Text type="title">{title}</Text>
        {lead && (
          <Text type="lead" color="muted">
            {lead}
          </Text>
        )}
      </View>
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({ heading: { gap: 4, paddingTop: 6 } });
