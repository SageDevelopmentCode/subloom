import { callFunction } from '@/lib/functions';
import type { BenchRequest, Opening, SchoolCard } from '@/lib/schools';
import { supabase } from '@/lib/supabase';

// For a sub ------------------------------------------------------------------------------------

/** Schools near this sub that want to be found, the best fit first. */
export async function findSchools(): Promise<SchoolCard[]> {
  const { data, error } = await supabase.rpc('find_schools');
  if (error) throw error;
  return data as unknown as SchoolCard[];
}

/** Returns the id of the request. The rate goes along, so nobody asks for less than they see. */
export async function askSchool(school: string, seenRate: number): Promise<string> {
  const { data, error } = await supabase.rpc('ask_school', { school, seen_rate: seenRate });
  if (error) throw error;
  return data;
}

export async function takeBackRequest(request: string) {
  const { error } = await supabase.rpc('take_back_request', { request });
  if (error) throw error;
}

export async function confirmWeek() {
  const { error } = await supabase.rpc('confirm_week');
  if (error) throw error;
}

/** Hides them from every school, or shows them again. */
export async function pauseMe(paused: boolean) {
  const { error } = await supabase.rpc('pause_me', { paused });
  if (error) throw error;
}

/** `day` is written as "2027-01-04". */
export async function setDay(day: string, free: boolean) {
  const { error } = await supabase.rpc('set_day', { day, free });
  if (error) throw error;
}

/** A school that asked this person by email, before they signed up. */
export type Inviter = { id: string; /** Their own first name, as the school wrote it. */ name: string; school: string; city: string | null; /** Who asked. A first name. */ person: string };

export async function fetchInviters(): Promise<Inviter[]> {
  const { data, error } = await supabase.rpc('my_inviters');
  if (error) throw error;
  return data as unknown as Inviter[];
}

/** They don't know this school. Its invite goes away, and the team hears about it. */
export async function refuseInviter(invite: string) {
  const { error } = await supabase.rpc('refuse_inviter', { invite });
  if (error) throw error;
}

// For a school ---------------------------------------------------------------------------------

export async function fetchOpening(): Promise<Opening | null> {
  const { data, error } = await supabase.rpc('my_opening');
  if (error) throw error;
  return data as unknown as Opening | null;
}

export async function saveOpening({ days, is_on }: Opening) {
  const { error } = await supabase.rpc('set_opening', { days, is_on });
  if (error) throw error;
}

/** Returns the id of the match a yes makes. */
export async function answerRequest(request: string, yes: boolean): Promise<string | null> {
  const { data, error } = await supabase.rpc('answer_request', { request, yes });
  if (error) throw error;
  return data;
}

// For both -------------------------------------------------------------------------------------

/** A school gets who is waiting. A sub gets every school it asked in the last 30 days. The newest first. */
export async function fetchRequests(): Promise<BenchRequest[]> {
  const { data, error } = await supabase.rpc('my_requests');
  if (error) throw error;
  return data as unknown as BenchRequest[];
}

/** Tells the other side by email. The server sends each one once. A yes goes out as news about the match. */
export async function emailRequest(request: string, kind: 'request' | 'request_no') {
  await callFunction('match-email', { request_id: request, kind });
}
