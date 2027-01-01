import type { OffReason, ShortPay } from '@/lib/gone-wrong';
import type { MarkAnswer, OnWay, Reason, SchoolAnswer, SchoolQuestion, SubTag, Tap } from '@/lib/on-shift';
import type { WrongFact } from '@/lib/reviews';
import type { DayPlan, Part, Plan, PlanB, SchoolDays, SubDays, Teacher, WhoCan } from '@/lib/shifts';
import { supabase } from '@/lib/supabase';

/** A school gets the days its teachers are out. A sub gets who is asking, and the days it said yes to. */
export async function fetchDays(): Promise<SchoolDays | SubDays> {
  const { data, error } = await supabase.rpc('my_days');
  if (error) throw error;
  return data as unknown as SchoolDays | SubDays;
}

// For a school ---------------------------------------------------------------------------------------

export async function fetchTeachers(): Promise<Teacher[]> {
  const { data, error } = await supabase.rpc('my_teachers');
  if (error) throw error;
  return data as unknown as Teacher[];
}

/** The id of a new one is made on this phone, so trying again never adds them twice. */
export async function saveTeacher({ id, name, room, starts, ends }: Pick<Teacher, 'id' | 'name' | 'room' | 'starts' | 'ends'>) {
  const { error } = await supabase.rpc('save_teacher', { id, name, room: room ?? '', starts, ends });
  if (error) throw error;
}

export async function removeTeacher(teacher: string) {
  const { error } = await supabase.rpc('remove_teacher', { teacher });
  if (error) throw error;
}

export async function savePlan(teacher: string, { steps, arrive, places, emergency }: Plan, kids: { allergies: string; pickup: string }) {
  const { error } = await supabase.rpc('save_plan', { teacher, steps, arrive: arrive ?? '', places: places ?? '', emergency: emergency ?? '', ...kids });
  if (error) throw error;
}

export async function whoCan(teacher: string, days: readonly string[], part: Part): Promise<WhoCan> {
  const { data, error } = await supabase.rpc('who_can', { teacher, days: [...days], part });
  if (error) throw error;
  return data as unknown as WhoCan;
}

/** `request` is made on this phone. Asking twice with the same one changes nothing. */
export async function askBench(request: string, teachers: readonly string[], days: readonly string[], part: Part) {
  const { error } = await supabase.rpc('ask_bench', { request, teachers: [...teachers], days: [...days], part });
  if (error) throw error;
}

/** A booked day needs a reason, and within 24 hours of the start what it pays. */
export async function cancelDay(shift: string, reason?: OffReason, pay?: ShortPay) {
  const { error } = await supabase.rpc('cancel_day', { shift, reason, pay });
  if (error) throw error;
}

/** More than the school said before. It never goes down. */
export async function addShortPay(shift: string, pay: ShortPay) {
  const { error } = await supabase.rpc('add_short_pay', { shift, pay });
  if (error) throw error;
}

/** Calls off everything on these days. `stayed` are the subs who are with the kids now. */
export async function closeDays(days: readonly string[], pay?: ShortPay): Promise<{ told: number; stayed: number }> {
  const { data, error } = await supabase.rpc('close_days', { days: [...days], pay });
  if (error) throw error;
  return data as { told: number; stayed: number };
}

export async function openDaysAgain(days: readonly string[]) {
  const { error } = await supabase.rpc('open_days', { days: [...days] });
  if (error) throw error;
}

/** Someone is with the kids, so the sub can go. */
export async function takeOver(shift: string) {
  const { error } = await supabase.rpc('take_over', { shift });
  if (error) throw error;
}

/** Asks the bench for what is left of the day, and says which day that is now. */
export async function askRest(shift: string): Promise<string> {
  const { data, error } = await supabase.rpc('ask_rest', { shift });
  if (error) throw error;
  return data;
}

export async function takePlanB(shift: string, plan: PlanB) {
  const { error } = await supabase.rpc('use_plan_b', { shift, plan });
  if (error) throw error;
}

export async function askAgain(shift: string, offer?: number) {
  const { error } = await supabase.rpc('ask_again', { shift, offer });
  if (error) throw error;
}

/** They know that nobody can come, so the second alert stays away. */
export async function seeDay(shift: string) {
  const { error } = await supabase.rpc('see_day', { shift });
  if (error) throw error;
}

/** The school sees them, and their phone does not work. */
export async function subIsHere(shift: string) {
  const { error } = await supabase.rpc('sub_is_here', { shift });
  if (error) throw error;
}

/** They did not come, so the next one is asked. */
export async function subNotHere(shift: string) {
  const { error } = await supabase.rpc('sub_not_here', { shift });
  if (error) throw error;
}

/** The hours of a day that is over, or null when nobody came. */
export async function setHours(shift: string, hours: { from: string; to: string } | null, words = '') {
  const { error } = await supabase.rpc('set_hours', hours ? { shift, came: true, came_in: hours.from, went_out: hours.to, words } : { shift, came: false });
  if (error) throw error;
}

/** The sub's hours are fine after all, or our team has to look. */
export async function settleHours(shift: string, agree: boolean) {
  const { error } = await supabase.rpc('settle_hours', { shift, agree });
  if (error) throw error;
}

/** Whether a late cancel counts. */
export async function countMark(mark: string, counts: boolean) {
  const { error } = await supabase.rpc('count_mark', { mark, counts });
  if (error) throw error;
}

export async function rateSub(shift: string, stars: number, again: boolean, tags: readonly SubTag[]) {
  const { error } = await supabase.rpc('rate_sub', { shift, stars, again, tags: [...tags] });
  if (error) throw error;
}

// For a sub ------------------------------------------------------------------------------------------

/** `closed` when someone else was first. */
export async function answerAsk(ask: string, yes: boolean): Promise<'yes' | 'passed' | 'closed'> {
  const { data, error } = await supabase.rpc('answer_ask', { ask, yes });
  if (error) throw error;
  return data as 'yes' | 'passed' | 'closed';
}

/** The school hears that they can't come, never the reason. */
export async function backOut(shift: string, reason: Reason) {
  const { error } = await supabase.rpc('back_out', { shift, reason });
  if (error) throw error;
}

/** The evening before: they will be there. */
export async function saySure(shift: string) {
  const { error } = await supabase.rpc('say_sure', { shift });
  if (error) throw error;
}

export async function sayOnWay(shift: string, how: OnWay) {
  const { error } = await supabase.rpc('say_on_way', { shift, how });
  if (error) throw error;
}

/** `at` is when they tapped. Sending it twice changes nothing. */
export async function clockIn(shift: string, at: string) {
  const { error } = await supabase.rpc('clock_in', { shift, at });
  if (error) throw error;
}

export async function clockOut(shift: string, { at, came_in, went, note }: NonNullable<Tap['out']>) {
  const { error } = await supabase.rpc('clock_out', { shift, went_out: at, came_in: came_in ?? undefined, went: went ?? undefined, note });
  if (error) throw error;
}

/** Whether the hours the school gave are right. A no needs words. */
export async function answerHours(shift: string, agree: boolean, words?: string) {
  const { error } = await supabase.rpc('answer_hours', { shift, agree, words });
  if (error) throw error;
}

export async function answerMark(mark: string, answer: MarkAnswer, words: string) {
  const { error } = await supabase.rpc('answer_mark', { mark, answer, words });
  if (error) throw error;
}

export async function rateSchool(shift: string, answers: Record<SchoolQuestion, SchoolAnswer>, again: boolean) {
  const { error } = await supabase.rpc('rate_school', { shift, answers, again });
  if (error) throw error;
}

/** They opened it, so their two weeks to ask start. */
export async function seeReview(shift: string) {
  const { error } = await supabase.rpc('see_review', { shift });
  if (error) throw error;
}

/** Once for each review. Sending it twice changes nothing. */
export async function askAboutReview(shift: string, wrong: readonly WrongFact[], words: string) {
  const { error } = await supabase.rpc('ask_about_review', { shift, wrong: [...wrong], words });
  if (error) throw error;
}

/** Everything a sub needs to teach that day. Null until they said yes, and once they clocked out. */
export async function fetchDayPlan(shift: string): Promise<DayPlan | null> {
  const { data, error } = await supabase.rpc('day_plan', { shift });
  if (error) throw error;
  return data as unknown as DayPlan | null;
}

// For both -------------------------------------------------------------------------------------------

export async function saveDevice(token: string, platform: 'ios' | 'android') {
  const { error } = await supabase.rpc('save_device', { token, platform });
  if (error) throw error;
}

export async function forgetDevice(token: string) {
  const { error } = await supabase.rpc('forget_device', { token });
  if (error) throw error;
}

/** The school hears that they have to leave, and how long they can stay. `at` is when they tapped. */
export async function leaveEarly(shift: string, { how, at }: NonNullable<Tap['leave']>) {
  const { error } = await supabase.rpc('leave_early', { shift, how, at });
  if (error) throw error;
}

export async function stayAfterAll(shift: string) {
  const { error } = await supabase.rpc('stay_after_all', { shift });
  if (error) throw error;
}
