import { AgeRange } from '@/components/ui/age-range';
import { QuestionScreen } from '@/components/ui/question';
import { saveSchool } from '@/lib/school-api';
import { useDraft } from '@/lib/school-draft';
import { useQuestion } from '@/lib/use-question';

export default function AgesQuestion() {
  const { account, saving, problem, answer } = useQuestion('ages');
  const school = account?.school;
  const [ages, change] = useDraft('ages', { min: school?.age_min ?? 4, max: school?.age_max ?? 11 });

  return (
    <QuestionScreen
      title="How old are they?"
      lead="Slide to the youngest and oldest, or tap plus and minus."
      problem={problem}
      busy={saving}
      onContinue={() => answer((current) => saveSchool(current, { age_min: ages.min, age_max: ages.max }))}>
      <AgeRange value={ages} onChange={change} />
    </QuestionScreen>
  );
}
