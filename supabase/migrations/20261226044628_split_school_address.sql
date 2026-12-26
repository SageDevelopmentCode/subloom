-- The address was one line of text. Now it is asked for in parts, so a school can be found by city or
-- ZIP, and so its state is asked for once instead of again in step 5.
--
-- Addresses typed before this stay in street. Their owners are asked for the rest.

alter table public.schools rename column address to street;
alter table public.schools rename constraint schools_address_check to schools_street_check;
alter table public.schools
  add column street2 text check (char_length(street2) between 1 and 120),
  add column city text check (char_length(city) between 1 and 120),
  add column zip text check (zip ~ '^[0-9]{5}(-[0-9]{4})?$');

-- street keeps the permissions address had.
grant insert (street2, city, zip), update (street2, city, zip) on public.schools to authenticated;

-- Same as before, except that step 2 needs the whole address and step 5 no longer asks for a state.
create or replace function private.first_missing_step(s public.schools) returns integer
language plpgsql stable set search_path = '' as $$
declare
  p public.profiles;
  sent text[];
begin
  select * into p from public.profiles where id = s.owner_id;
  -- Count a paper only if its file really arrived.
  select coalesce(array_agg(d.kind), '{}') into sent
  from public.school_documents d
  join storage.objects o on o.bucket_id = 'school-documents' and o.name = d.path
  where d.school_id = s.id;

  if p.full_name is null or p.phone is null or p.terms_accepted_at is null then return 1; end if;
  if s.name is null or s.street is null or s.city is null or s.state is null or s.zip is null
    or s.kid_count is null or s.age_min is null or s.age_max is null
    or cardinality(s.teaching_styles) = 0 then return 2; end if;
  if not s.proof_by_video and (s.proof_type is null or not 'proof' = any (sent)) then return 3; end if;
  if s.owner_role is null then return 4; end if;
  if not s.id_by_video and (
    s.id_photo_consent_at is null
    or not sent @> array['id_front', 'selfie']
    or (s.id_has_back and not 'id_back' = any (sent))
  ) then return 4; end if;
  if s.state = 'TX' and (s.accreditation is null or s.hiring_terms_accepted_at is null) then return 5; end if;
  return null;
end;
$$;
