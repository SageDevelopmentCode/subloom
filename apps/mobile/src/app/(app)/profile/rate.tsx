import { EditScreen } from '@/components/ui/edit-screen';
import { Note } from '@/components/ui/notice';
import { RateStepper } from '@/components/ui/rate-stepper';
import { RATE_START } from '@/lib/rate';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { useEdit } from '@/lib/use-edit';

export default function EditRate() {
  const { sub } = useSession().account ?? {};
  const { values, change, save, ...edit } = useEdit({ rate: sub?.hourly_rate ?? RATE_START });

  return (
    <EditScreen
      title="What do you charge?"
      lead="Schools see this before they ask you."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={() => save(['rate'], (current) => saveSub(current, { hourly_rate: values.rate }))}>
      <RateStepper rate={values.rate} onChange={(rate) => change({ rate })} />
      <Note icon="plus">Hold a button to go faster</Note>
    </EditScreen>
  );
}
