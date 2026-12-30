import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { SubAsks, SubWaits } from '@/components/pay/sub-problem';
import { SchoolAnswers } from '@/components/pay/school-problem';
import { PayGate } from '@/components/pay/pay-gate';
import { openProblem } from '@/lib/pay';
import { usePays } from '@/lib/pays';

/** A question about the pay for one day. The sub asks, the school answers, and our team can help. `id` is the pay of that day. */
export default function PayProblemPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { school } = usePays();
  const [again, setAgain] = useState(false);
  return (
    <PayGate key={id} find={(pay) => pay.days.find((day) => day.id === id && (!school || day.problem))}>
      {(day, pay) =>
        school ? (
          <SchoolAnswers day={day} />
        ) : openProblem(day) || (day.problem && !again) ? (
          <SubWaits day={day} onAgain={() => setAgain(true)} />
        ) : (
          <SubAsks day={day} now={Date.parse(pay.now)} onSent={() => setAgain(false)} />
        )
      }
    </PayGate>
  );
}
