import { ChoiceRows } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Note } from '@/components/ui/notice';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { EARLY_ALERTS } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

export default function EditAlerts() {
  const { sub } = useSession().account ?? {};
  const { values, change, save, ...edit } = useEdit({ early: sub?.early_alerts ? 'yes' : 'no' } as {
    early: (typeof EARLY_ALERTS)[number]['value'];
  });

  return (
    <EditScreen
      title="Want early alerts?"
      lead="Same-day jobs come up early and go fast."
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={() => save(['alerts'], (current) => saveSub(current, { early_alerts: values.early === 'yes' }))}>
      <ChoiceRows options={EARLY_ALERTS} selected={values.early} onPress={(early) => change({ early })} />
      <Note icon="bell">Alerts are not running yet. We save your choice for when they start.</Note>
    </EditScreen>
  );
}
