import { Note } from '@/components/ui/notice';
import { QuestionScreen } from '@/components/ui/question';
import { RateStepper } from '@/components/ui/rate-stepper';
import { RATE_START } from '@/lib/rate';
import { useDraft } from '@/lib/school-draft';
import { saveSub } from '@/lib/sub-api';
import { useQuestion } from '@/lib/use-question';

export default function RateQuestion() {
  const { account, saving, problem, answer } = useQuestion('rate', 'sub');
  const [draft, change] = useDraft('rate', { rate: account?.sub?.hourly_rate ?? RATE_START });

  return (
    <QuestionScreen
      title="What do you charge?"
      lead="Schools see this before they ask you."
      problem={problem}
      busy={saving}
      onContinue={() => answer((current) => saveSub(current, { hourly_rate: draft.rate }))}>
      <RateStepper rate={draft.rate} onChange={(rate) => change({ rate })} />
      <Note icon="plus">Hold a button to go faster</Note>
    </QuestionScreen>
  );
}
