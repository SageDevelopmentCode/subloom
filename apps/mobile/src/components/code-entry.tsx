import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, TextLink } from '@/components/ui/button';
import { CodeInput, CODE_LENGTH, type CodeInputHandle } from '@/components/ui/code-input';
import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { Colors, Fonts } from '@/constants/theme';
import { explain, explainBriefly } from '@/lib/errors';
import { report } from '@/lib/report';
import { useEmailCode, type CodeWay } from '@/lib/use-email-code';

type CodeEntryProps = {
  email: string;
  sentAt: number;
  label: string;
  /** Called once the code was right. With a sign-in code the person is signed in by then. */
  onAccepted: () => Promise<void>;
  onSentAgain?: () => void;
  onChangeEmail?: () => void;
  /** Offers another way in. */
  onCannotOpen?: () => void;
  /** Not a sign-in code. */
  way?: CodeWay;
  title?: string;
  /** Under the rest. */
  children?: ReactNode;
};

/** Six boxes for the code we emailed. Used wherever someone shows that an email is theirs. */
export function CodeEntry({ email, sentAt, label, onAccepted, onSentAgain, onChangeEmail, onCannotOpen, way, title = 'Check your email', children }: CodeEntryProps) {
  const screen = useRef<ScreenHandle>(null);
  const boxes = useRef<CodeInputHandle>(null);
  const code = useEmailCode(boxes, sentAt, way);
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function open() {
    if (opening) return;
    setOpening(true);
    setProblem(null);
    try {
      await onAccepted();
    } catch (error) {
      report(error, 'opening their account after the code');
      setProblem(explain(error));
      setOpening(false);
    }
  }

  async function check(digits: string) {
    // The last digit checks the code by itself, so a quick press on the button would check it twice.
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    const right = await code.verify(email, digits);
    busy.current = false;
    if (right) return open();
    screen.current?.reveal('code');
  }

  async function sendAgain() {
    setProblem(null);
    try {
      await code.send(email, true);
      onSentAgain?.();
      boxes.current?.focus();
    } catch (error) {
      report(error, 'sending a code again', way ? {} : { typedEmail: email });
      setProblem(explainBriefly(error));
    }
  }

  function submit() {
    if (code.status === 'accepted') return open();
    if (code.code.length === CODE_LENGTH) return check(code.code);
    setProblem(`Enter all ${CODE_LENGTH} digits from the email.`);
    boxes.current?.focus();
  }

  return (
    <QuestionScreen
      ref={screen}
      title={title}
      lead={
        <>
          {code.resent ? 'New code sent to ' : 'We sent a code to '}
          <Text style={styles.email}>{email}</Text>
        </>
      }
      problem={problem}
      label={label}
      busy={code.status === 'checking' || opening}
      busyLabel={opening ? 'Opening' : 'Checking'}
      onContinue={submit}>
      <CodeInput
        ref={boxes}
        label="Your code"
        value={code.code}
        onChange={(next) => {
          code.change(next);
          setProblem(null);
        }}
        status={code.status}
        error={code.error}
        onComplete={check}
        autoFocus
      />
      <View style={styles.ways}>
        <Button
          kind="secondary"
          label={code.secondsLeft === 0 ? 'Send it again' : onCannotOpen ? `Again in ${code.secondsLeft}s` : `Send it again in ${code.secondsLeft}s`}
          busyLabel="Sending"
          busy={code.sending}
          disabled={code.secondsLeft > 0 || code.status !== 'idle'}
          onPress={sendAgain}
          style={styles.way}
        />
        {onCannotOpen && <Button kind="secondary" label="Cannot open it" hint="Shows another way in" disabled={code.status !== 'idle'} onPress={onCannotOpen} style={styles.way} />}
      </View>
      <View style={styles.help}>
        <Note icon="search">Not there? Look in your spam folder.</Note>
        {onChangeEmail && <TextLink label="Use another email" disabled={code.status !== 'idle'} onPress={onChangeEmail} />}
      </View>
      {children}
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  email: { fontFamily: Fonts.heavy, fontSize: 16, color: Colors.ink },
  // With large text the second one goes under the first.
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  way: { flexGrow: 1, flexBasis: 150 },
  help: { gap: 6 },
});
