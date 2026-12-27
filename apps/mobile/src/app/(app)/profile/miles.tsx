import { ChoiceRows } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { useSession } from '@/lib/session';
import { saveSub } from '@/lib/sub-api';
import { MILES } from '@/lib/sub-options';
import { useEdit } from '@/lib/use-edit';

export default function EditMiles() {
  const { sub } = useSession().account ?? {};
  const { values, change, save, ...edit } = useEdit({ miles: String(sub?.miles ?? '10') as (typeof MILES)[number]['value'] });

  return (
    <EditScreen
      title="How far will you go?"
      lead={`From ${sub?.zip ?? 'your ZIP code'}, one way.`}
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      onSave={() => save(['miles'], (current) => saveSub(current, { miles: Number(values.miles) }))}>
      <ChoiceRows options={MILES} selected={values.miles} onPress={(miles) => change({ miles })} />
    </EditScreen>
  );
}
