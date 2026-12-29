import { Alert } from 'react-native';

import { forgetThisPhone } from '@/lib/alerts';
import { explain } from '@/lib/errors';
import { land } from '@/lib/land';
import { report } from '@/lib/report';
import { supabase } from '@/lib/supabase';

export async function signOut() {
  await forgetThisPhone();
  // "local" leaves the person's other devices signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) {
    report(error, 'signing out');
    Alert.alert('Could not sign out', explain(error));
  } else land(['/start']);
}
