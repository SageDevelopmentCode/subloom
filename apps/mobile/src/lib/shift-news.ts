import type { News } from '@/lib/moments';
import { canAnswerMark, schoolPhase, subPhase, toCount, type Mark } from '@/lib/on-shift';
import { byPerson, openProblem, owing, owedLine, problemLine, schoolMustAnswer, toConfirm, whichDays, type Pay } from '@/lib/pay';
import { moneyWords } from '@/lib/rate';
import { askTitle, coveredIsNew, coveredKey, dateWords, dayInside, dayLine, inGroups, needsAnswer, needsSub, openDays, payWords, subLine, todayAt, type Ask, type SchoolDay, type SubDay } from '@/lib/shifts';
import { firstName } from '@/lib/sub-options';

type Days = { schoolDays: readonly SchoolDay[] | null; asks: readonly Ask[] | null; subDays: readonly SubDay[] | null; marks: readonly Mark[] };

/** What a day needs from whoever is looking, for the top of the first tab: no one is free, a yes they have not seen, or a school that asks. */
export function dayNews({ schoolDays, asks, subDays, marks }: Days, seen: readonly string[], now: number): News[] {
  const news: News[] = [];
  const { yours, ready } = inGroups(schoolDays ?? [], now);
  for (const day of yours) {
    if (day.status === 'booked' || toCount(day.marks)) {
      const mark = toCount(day.marks);
      const to = mark || schoolPhase(day, now) === 'missing' ? '' : '/hours';
      // Each step of a day is news of its own.
      const what = mark ? `cancel:${mark.id}` : `${schoolPhase(day, now)}:${day.id}`;
      news.push({ key: what, kind: 'nobody', title: dayLine(day, now), line: `${day.teacher.room ?? day.teacher.name}, ${dayInside(day.day, todayAt(now, day.offset))}`, href: `/day/${day.id}${to}` });
      continue;
    }
    news.push({
      key: `nobody:${day.id}:${day.nobody_at}`,
      kind: 'nobody',
      title: `No one can cover ${dayInside(day.day, todayAt(now, day.offset))}`,
      line: `${day.teacher.room ?? day.teacher.name}. Pick a backup`,
      href: `/day/${day.id}`,
    });
  }
  // A pause by our team took their sub. Asking goes on by itself, so this is only to know.
  for (const day of (schoolDays ?? []).filter(({ status, lost }) => status === 'asking' && !!lost && lost.how === 'off' && !lost.back)) {
    news.push({ key: `lost:${day.id}:${day.lost!.at}`, kind: 'nobody', title: `${day.lost!.name} cannot come ${dayInside(day.day, todayAt(now, day.offset))}`, line: 'We are asking your bench', href: `/day/${day.id}` });
  }
  // One yes can cover more than one day.
  const said = new Set<string>();
  for (const day of ready) {
    if (!coveredIsNew(day, seen, now) || said.has(coveredKey(day))) continue;
    said.add(coveredKey(day));
    news.push({
      // A name of its own. The bee landing must not count as having seen the big moment.
      key: `news:${coveredKey(day)}`,
      kind: 'yes',
      title: `${firstName(day.name ?? 'A sub')} said yes!`,
      line: `${day.teacher.room ?? day.teacher.name} is covered${day.again ? ' again' : ''}`,
      href: `/day/${day.id}/covered`,
    });
  }
  for (const day of (subDays ?? []).filter((one) => needsSub(one, now))) {
    const changed = day.times?.state === 'changed';
    news.push({
      key: `${changed ? 'changed' : subPhase(day, now)}:${day.id}`,
      kind: changed || subPhase(day, now) === 'forgot' ? 'nobody' : 'invite',
      title: subLine(day, now),
      line: `${day.school}, ${dayInside(day.day, todayAt(now, day.offset))}`,
      href: `/day/${day.id}${changed ? '/hours' : ''}`,
    });
  }
  for (const day of (subDays ?? []).filter((one) => one.school_paused && Date.parse(one.ends_at) > now)) {
    news.push({ key: `off:${day.id}`, kind: 'nobody', title: `Your shift ${dayInside(day.day, todayAt(now, day.offset))} is off`, line: `${day.school}. It never counts against you`, href: `/day/${day.id}` });
  }
  for (const mark of marks.filter((one) => canAnswerMark(one, now))) {
    news.push({
      key: `mark:${mark.id}`,
      kind: 'nobody',
      title: mark.kind === 'no_show' ? 'Were you there?' : 'Did you cancel late?',
      line: `${mark.school}, ${dayInside(mark.day, todayAt(now, mark.offset))}`,
      href: `/day/mark/${mark.id}`,
    });
  }
  for (const ask of (asks ?? []).filter(needsAnswer)) {
    const days = openDays(ask);
    news.push({
      key: `ask:${ask.id}`,
      kind: 'invite',
      title: askTitle(ask, now),
      line: `${ask.school} · ${payWords(ask.rate, days)}`,
      href: `/day/ask/${ask.id}`,
    });
  }
  return news;
}

/** What pay needs from whoever is looking. What a school owes is one line, however many it is. */
export function payNews(pay: Pay | null, school: boolean, now: number): News[] {
  if (!pay) return [];
  const news: News[] = [];
  const asked = pay.days.filter((day) => openProblem(day));
  if (!school) {
    for (const day of asked.filter(({ problem }) => problem!.school_answer === 'reply')) {
      news.push({ key: `payanswer:${day.problem!.id}:${day.problem!.school_at}`, kind: 'nobody', title: `${day.name} answered`, line: `About your pay for ${dateWords(day.day)}`, href: `/pay/problem/${day.id}` });
    }
    for (const one of toConfirm(pay.days, now)) {
      news.push({ key: `paid:${one.key}`, kind: 'request', title: 'Did you get paid?', line: `${one.name} · ${moneyWords(one.cents)}`, href: `/pay/got/${one.batch}` });
    }
    return news;
  }
  for (const day of asked.filter(schoolMustAnswer)) {
    news.push({ key: `payproblem:${day.problem!.id}`, kind: 'nobody', title: problemLine(day.problem!, day.name), line: `Pay for ${dateWords(day.day)}`, href: `/pay/problem/${day.id}` });
  }
  const people = byPerson(owing(pay.days).filter((day) => !openProblem(day)));
  if (people.length > 0) {
    const [first] = people;
    const days = people.flatMap((one) => one.days);
    const total = moneyWords(people.reduce((sum, { cents }) => sum + cents, 0));
    news.push({
      key: `owed:${days.map(({ id }) => id).sort().join()}`,
      kind: 'nobody',
      title: people.length === 1 ? `Pay ${firstName(first.name)} ${total}` : `Pay ${people.length} subs ${total}`,
      line: people.length === 1 ? owedLine(first.days) : whichDays(days),
      href: people.length === 1 ? `/pay/mark?who=${first.who}` : '/pay/mark',
    });
  }
  return news;
}
