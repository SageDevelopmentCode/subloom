import { Button } from '@/components/ui/button';
import { Problem } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';

type ConfirmSheetProps = {
  open: boolean;
  title: string;
  /** What happens then. */
  line: string;
  yes: string;
  no: string;
  busy: boolean;
  problem: string | null;
  onYes: () => void;
  onClose: () => void;
};

/** Before something the other side hears about. It says what that does. */
export function ConfirmSheet({ open, title, line, yes, no, busy, problem, onYes, onClose }: ConfirmSheetProps) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <Text type="lead">{line}</Text>
      {problem && <Problem>{problem}</Problem>}
      <Button kind="secondary" danger label={yes} busyLabel="One moment" busy={busy} onPress={onYes} />
      <Button label={no} disabled={busy} onPress={onClose} />
    </Sheet>
  );
}
