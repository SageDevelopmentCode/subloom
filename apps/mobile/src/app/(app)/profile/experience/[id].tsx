import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PlaceForm } from '@/components/profile/place-form';
import { useSession } from '@/lib/session';

export default function EditPlace() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { account } = useSession();
  // Asked once: it is also gone for a moment after they remove it here.
  const [exists] = useState(() => account?.places.some((place) => place.id === id));
  return exists ? <PlaceForm id={id} /> : <Redirect href="/profile/experience" />;
}
