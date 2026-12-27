import { router } from 'expo-router';

import { EmptyPart } from '@/components/profile/empty';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Callout } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import type { Place } from '@/lib/account';
import { optionOf, PLACE_KINDS, PLACES_MAX, yearsWords } from '@/lib/profile-options';
import { useSession } from '@/lib/session';

export default function ExperienceList() {
  const places = useSession().account?.places ?? [];
  const full = places.length >= PLACES_MAX;
  const canAsk = places.some((place) => !place.vouch);

  return (
    <Screen
      header={<PlainHeader title="Experience" back="/home" />}
      footer={!full && <Button label="Add a place" onPress={() => router.push('/profile/experience/add')} />}>
      {places.length === 0 ? (
        <EmptyPart title="Where have you worked with kids?">
          A classroom, a camp, a family you sat for. Schools look at this first, and one place is enough to start.
        </EmptyPart>
      ) : (
        <>
          <RowGroup>
            {places.map((place, i) => {
              const kind = optionOf(PLACE_KINDS, place.kind);
              return (
                <ProfileRow
                  key={place.id}
                  first={i === 0}
                  name={place.id}
                  icon={kind?.icon ?? 'book'}
                  tint={kind ? PLACE_KINDS.indexOf(kind) : 0}
                  label={place.title}
                  note={`${place.place_name} · ${yearsWords(place.years)}`}
                  below={<VouchBadge place={place} />}
                  hint="Opens it to change it"
                  onPress={() => router.push({ pathname: '/profile/experience/[id]', params: { id: place.id } })}
                />
              );
            })}
          </RowGroup>
          {canAsk && <Callout icon="thumb">Ask someone from each place to vouch. It takes them 1 minute.</Callout>}
          {full && <Callout icon="check">That is all ten places. Remove one to add another.</Callout>}
        </>
      )}
    </Screen>
  );
}

function VouchBadge({ place: { vouch } }: { place: Place }) {
  if (!vouch) return null;
  if (vouch.vouched_at) return <Badge label={`${vouch.name} vouched`} tone="done" />;
  return vouch.sent_at ? <Badge label={`Asked ${vouch.name}`} tone="wait" /> : <Badge label="Email not sent" tone="fix" />;
}
