import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { EmptyPart } from '@/components/profile/empty';
import { ProfileRow, RowGroup } from '@/components/profile/row';
import { Button, TextLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Note, Problem } from '@/components/ui/notice';
import { PlainHeader, Screen } from '@/components/ui/screen';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import type { Account, Credential } from '@/lib/account';
import { dayOf, monthWords } from '@/lib/month';
import { removeCredential, removeTraining } from '@/lib/profile-api';
import { CREDENTIAL_KINDS, credentialName, credentialState, optionOf, type CredentialState } from '@/lib/profile-options';
import { useStep } from '@/lib/use-step';

const STATES: Record<CredentialState, { label: string; tone: 'done' | 'wait' | 'idle' | 'fix' }> = {
  checked: { label: 'Checked', tone: 'done' },
  waiting: { label: 'We are checking it', tone: 'wait' },
  added: { label: 'Added by you', tone: 'idle' },
  not_confirmed: { label: 'Could not confirm', tone: 'fix' },
  expired: { label: 'Out of date', tone: 'fix' },
};

/** A credential, or training they named when they signed up and have not shown a card for. */
type Item = { key: string; kind: string; name: string; state: CredentialState; credential: Credential | null };

export default function CredentialList() {
  const { account, saving, problem, setProblem, save } = useStep();
  const [today] = useState(() => dayOf(new Date()));
  const [opened, setOpened] = useState<string | null>(null);
  // Runs once the sheet has slid away. iOS can't open anything over it.
  const [after, setAfter] = useState<(() => void) | null>(null);
  if (!account) return null;

  const items = itemsOf(account, today);
  const item = items.find((one) => one.key === opened) ?? null;

  function remove({ name, kind, credential }: Item) {
    Alert.alert(`Remove ${name}?`, 'Schools will no longer see it.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => save((current) => (credential ? removeCredential(current, credential) : removeTraining(current, kind))),
      },
    ]);
  }

  function closeThen(next: () => void) {
    setAfter(() => next);
    setOpened(null);
  }

  return (
    <Screen
      header={<PlainHeader title="Credentials" back="/home" />}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button label="Add a credential" busy={saving} busyLabel="Removing" onPress={() => router.push('/profile/credentials/add')} />
        </>
      }>
      {items.length === 0 ? (
        <EmptyPart title="Show what you are trained in">
          A certificate, a degree or a CPR card. Add a photo or the number and we check it, so schools can trust it.
        </EmptyPart>
      ) : (
        <>
          <RowGroup>
            {items.map((one, i) => {
              const kind = optionOf(CREDENTIAL_KINDS, one.kind);
              const state = STATES[one.state];
              return (
                <ProfileRow
                  key={one.key}
                  first={i === 0}
                  name={one.key}
                  icon={kind?.icon ?? 'award'}
                  tint={kind ? CREDENTIAL_KINDS.indexOf(kind) : 0}
                  label={one.name}
                  note={noteFor(one)}
                  below={<Badge {...state} />}
                  hint="Opens the details"
                  onPress={() => {
                    setProblem(null);
                    setOpened(one.key);
                  }}
                />
              );
            })}
          </RowGroup>
          <Note icon="eye">Schools see the type and date, not your photo or number.</Note>
        </>
      )}
      <Details
        item={item}
        onClose={() => setOpened(null)}
        onClosed={() => {
          after?.();
          setAfter(null);
        }}
        onAdd={({ kind, credential }) =>
          closeThen(() => router.push({ pathname: '/profile/credentials/add', params: { kind, replaces: credential?.id } }))
        }
        onRemove={(one) => closeThen(() => remove(one))}
      />
    </Screen>
  );
}

type DetailsProps = {
  item: Item | null;
  onClose: () => void;
  onClosed: () => void;
  onAdd: (item: Item) => void;
  onRemove: (item: Item) => void;
};

/** What a status means, and what they can do about it. */
function Details({ item, onClose, onClosed, onAdd, onRemove }: DetailsProps) {
  // Keeps its words while it slides away.
  const [shown, setShown] = useState(item);
  if (item && item !== shown && item.key !== shown?.key) setShown(item);
  const { state, credential } = shown ?? {};
  const add = state === 'expired' ? 'Add the new one' : state === 'not_confirmed' ? 'Add it again' : state === 'added' ? 'Add a photo or number' : null;

  return (
    <Sheet open={!!item} title={shown?.name ?? ''} onClose={onClose} onClosed={onClosed}>
      {state && <Badge {...STATES[state]} />}
      <Text type="lead">{state && meaning(state, credential?.status_note)}</Text>
      {credential?.number && <Text type="body">Number: {credential.number}</Text>}
      {add && <Button label={add} onPress={() => shown && onAdd(shown)} />}
      <TextLink label="Remove it" icon="bin" onPress={() => shown && onRemove(shown)} />
    </Sheet>
  );
}

function meaning(state: CredentialState, note: string | null | undefined): string {
  if (state === 'checked') return 'We looked it up and it matches. Schools see it with a green check.';
  if (state === 'waiting') return 'Our team is looking it up. You get a green check here if it matches.';
  if (state === 'not_confirmed') return note ?? 'We could not match this one. Add it again with a clear photo.';
  if (state === 'expired') return 'The date on it has passed, so schools no longer see it.';
  return 'Schools see that you added this yourself. With a photo or a number, we can check it.';
}

function itemsOf({ sub, credentials }: Account, today: string): Item[] {
  const added = credentials.map((credential) => ({
    key: credential.id,
    kind: credential.kind,
    name: credentialName(credential),
    state: credentialState(credential, today),
    credential,
  }));
  const named = (sub?.training ?? [])
    .filter((kind) => kind !== 'none' && !credentials.some((one) => one.kind === kind))
    .map((kind) => ({ key: `training:${kind}`, kind, name: credentialName({ kind, title: null }), state: 'added' as const, credential: null }));
  return [...added, ...named];
}

function noteFor({ kind, credential, state }: Item): string {
  if (!credential) return 'From your sign-up';
  const date = credential.good_until && `${state === 'expired' ? 'Ended' : 'Good to'} ${monthWords(credential.good_until)}`;
  return [kind !== 'other' && credential.title, date].filter(Boolean).join(' · ') || 'No date on it';
}
