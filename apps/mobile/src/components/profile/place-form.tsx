import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { TextLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { CheckRow } from '@/components/ui/check-row';
import { ChoiceChips, ChoiceTiles } from '@/components/ui/choices';
import { EditScreen } from '@/components/ui/edit-screen';
import { Field } from '@/components/ui/field';
import { Callout, Note } from '@/components/ui/notice';
import type { ScreenHandle } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import type { Place } from '@/lib/account';
import { checkPublicWords } from '@/lib/contact';
import { explain } from '@/lib/errors';
import { useErrors } from '@/lib/form';
import { haptics } from '@/lib/haptics';
import { shortDay } from '@/lib/month';
import { askToVouch, remindToVouch, removePlace, savePlace } from '@/lib/profile-api';
import { isFamilyKind, PLACE_KINDS, YEARS, type PlaceKind, type Years } from '@/lib/profile-options';
import { report } from '@/lib/report';
import { useSession } from '@/lib/session';
import { AGE_GROUPS, firstName, toggle, type AgeGroup } from '@/lib/sub-options';
import { same, useEdit } from '@/lib/use-edit';
import { checkName, checkVouchEmail } from '@/lib/validate';

const WAIT_DAYS = 3;

/** One place they worked with kids, new or being changed, and who can vouch for it. */
export function PlaceForm({ id }: { id: string | null }) {
  const { session, account, refresh } = useSession();
  // After the place is saved but the email is not, the same screen goes on with the saved one.
  const [savedId, setSavedId] = useState(id);
  const found = account?.places.find((one) => one.id === savedId) ?? null;
  // Once it is removed there is nothing to find, and the screen still shows it while it closes.
  const [place, setPlace] = useState(found);
  if (found && found !== place) setPlace(found);
  const screen = useRef<ScreenHandle>(null);
  const where = useRef<TextInputRef>(null);
  const email = useRef<TextInputRef>(null);
  const vouch = place?.vouch ?? null;
  // Asking someone is only settled once the email has gone.
  const asked = !!vouch?.sent_at;

  const { values, change, save, ...edit } = useEdit({
    kind: (place?.kind ?? null) as PlaceKind | null,
    title: place?.title ?? '',
    where: place?.place_name ?? '',
    years: (place?.years ?? null) as Years | null,
    ages: (place?.age_groups ?? []) as AgeGroup[],
    ask: !!vouch && !asked,
    name: asked ? '' : (vouch?.name ?? ''),
    email: asked ? '' : (vouch?.email ?? ''),
  });

  const errors = useErrors({
    kind: values.kind ? null : 'Pick the kind of place.',
    title: checkPublicWords(values.title, 'Say what you did, like 2nd grade teacher.'),
    where: checkPublicWords(values.where, 'Enter the name of the place.'),
    years: values.years ? null : 'Pick how long you were there.',
    ages: values.ages.length > 0 ? null : 'Pick at least one age.',
    name: values.ask && checkName(values.name) ? 'Enter their name.' : null,
    email: values.ask ? checkVouchEmail(values.email, session?.user.email) : null,
  });

  const answers = {
    kind: values.kind!,
    title: values.title.trim(),
    place_name: values.where.trim(),
    years: values.years!,
    age_groups: values.ages,
  };
  // The same four things the database watches. Someone vouched for those words, not for new ones.
  const losesVouch =
    !!place && asked && !same([place.kind, place.title, place.place_name, place.years], [answers.kind, answers.title, answers.place_name, answers.years]);

  async function done() {
    const wrong = errors.submit();
    if (wrong) {
      haptics.error();
      return screen.current?.reveal(wrong.name, wrong.message);
    }
    await save(['experience'], async (current) => {
      const saved = await savePlace(current, savedId, answers);
      setSavedId(saved);
      if (values.ask) {
        // Seen as saved before the email is tried, so a failed email never looks like a lost place.
        await refresh();
        await askToVouch(saved, values);
      }
      return saved;
    });
  }

  function askToRemove() {
    Alert.alert('Remove this place?', asked ? `${vouch.name} will no longer vouch for it.` : 'You can add it again later.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => save(['experience'], () => removePlace(place!.id), 'Removed') },
    ]);
  }

  return (
    <EditScreen
      ref={screen}
      title={id ? 'Change this place' : 'Add a place'}
      gap={22}
      problem={edit.problem}
      saving={edit.saving}
      done={edit.done}
      busyLabel={values.ask ? 'Saving and sending' : 'Saving'}
      onSave={done}>
      <Field name="kind" label="What kind of place?" error={errors.error('kind')}>
        <ChoiceTiles
          options={PLACE_KINDS}
          selected={values.kind ? [values.kind] : []}
          wrong={!!errors.error('kind')}
          onPress={(kind) => change({ kind })}
        />
      </Field>
      <TextField
        name="title"
        label="What did you do?"
        placeholder="2nd grade teacher"
        value={values.title}
        onChangeText={(title) => change({ title })}
        onBlur={() => errors.leave('title', values.title)}
        error={errors.error('title')}
        maxLength={60}
        autoCapitalize="sentences"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => where.current?.focus()}
      />
      <TextField
        ref={where}
        name="where"
        label="Where?"
        aside={isFamilyKind(values.kind) ? 'Only our team sees this' : 'Schools see this after you say yes'}
        placeholder={isFamilyKind(values.kind) ? 'Name of the family or place' : 'Name of the school or camp'}
        value={values.where}
        onChangeText={(text) => change({ where: text })}
        onBlur={() => errors.leave('where', values.where)}
        error={errors.error('where')}
        maxLength={120}
        autoCapitalize="words"
        returnKeyType="done"
      />
      <Field name="years" label="How many years?" error={errors.error('years')}>
        <ChoiceChips options={YEARS} selected={values.years} wrong={!!errors.error('years')} onPress={(years) => change({ years })} />
      </Field>
      <Field name="ages" label="Ages" aside="Pick all that fit" error={errors.error('ages')}>
        <ChoiceChips
          options={AGE_GROUPS}
          selected={values.ages}
          wrong={!!errors.error('ages')}
          onPress={(value) => change({ ages: toggle(values.ages, value) })}
        />
      </Field>

      {id && place && asked ? (
        <VouchStatus place={place} />
      ) : (
        <View style={styles.vouch}>
          <CheckRow
            label="Ask someone there to vouch for me"
            checked={values.ask}
            onPress={() => {
              change({ ask: !values.ask });
              if (!values.ask) screen.current?.scrollToEnd();
            }}
          />
          {values.ask && (
            <>
              {vouch && <Callout icon="alert">{`The email to ${vouch.name} has not gone out. Save to try again.`}</Callout>}
              <TextField
                name="name"
                label="Their name"
                placeholder="Dana Cole"
                value={values.name}
                onChangeText={(name) => change({ name })}
                onBlur={() => errors.leave('name', values.name)}
                error={errors.error('name')}
                maxLength={80}
                autoCapitalize="words"
                textContentType="none"
                autoComplete="off"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => email.current?.focus()}
              />
              <TextField
                ref={email}
                name="email"
                label="Their email"
                placeholder="dana@example.com"
                value={values.email}
                onChangeText={(text) => change({ email: text })}
                onBlur={() => errors.leave('email', values.email)}
                error={errors.error('email')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="none"
                autoComplete="off"
                returnKeyType="done"
              />
              <Note icon="thumb">We email them five quick questions. It takes 1 minute. You see that they vouched, not what they said.</Note>
            </>
          )}
        </View>
      )}

      {losesVouch && (
        <Callout icon="alert">
          {vouch.vouched_at
            ? `${vouch.name} vouched for this place as it was. Saving this change removes that.`
            : `You asked ${vouch.name} about this place as it was. Saving this change cancels that.`}
        </Callout>
      )}
      {id && <TextLink label="Remove this place" icon="bin" disabled={edit.saving || !!edit.done} onPress={askToRemove} />}
    </EditScreen>
  );
}

/** Where asking someone stands. It never says that they had doubts, only that they have not vouched. */
function VouchStatus({ place }: { place: Place }) {
  const { refresh } = useSession();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const vouch = place.vouch!;
  const name = firstName(vouch.name);
  const sentAt = new Date(vouch.sent_at!);
  const from = new Date(sentAt.getTime() + WAIT_DAYS * 24 * 60 * 60 * 1000);
  const [now] = useState(() => new Date());

  async function remind() {
    if (sending) return;
    setSending(true);
    setProblem(null);
    try {
      await remindToVouch(place);
      await refresh();
      haptics.success();
    } catch (error) {
      report(error, 'sending a reminder to vouch');
      setProblem(explain(error));
    } finally {
      setSending(false);
    }
  }

  const line = vouch.vouched_at
    ? `${vouch.name} vouched for you here.`
    : vouch.reminded_at
      ? `You asked ${vouch.name} on ${shortDay(sentAt)}. If ${name} hasn't answered yet, they'll get one reminder.`
      : `You asked ${vouch.name} on ${shortDay(sentAt)}.${now < from ? ` You can send a reminder from ${shortDay(from)}.` : ''}`;

  return (
    <Card style={styles.status}>
      <View style={styles.statusTop}>
        <Text type="strong" style={styles.fill}>
          {vouch.vouched_at ? 'Vouched' : 'Asked to vouch'}
        </Text>
        <Badge label={vouch.vouched_at ? 'Vouched' : 'Asked'} tone={vouch.vouched_at ? 'done' : 'wait'} />
      </View>
      <Text type="body">{line}</Text>
      {problem && (
        <Text type="note" color="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      {!vouch.vouched_at && !vouch.reminded_at && now >= from && (
        <TextLink label="Send a reminder" busyLabel="Sending" busy={sending} onPress={remind} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  vouch: { gap: 14 },
  status: { gap: 7 },
  statusTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
