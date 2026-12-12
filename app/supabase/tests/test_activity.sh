#!/usr/bin/env bash
# When each person last looked at their activity: only they can see it, and it's set by the database's
# clock, never written directly. Run by run.sh.
cd "$(dirname "$0")" && . ./helpers.sh
A=aaaaaaaa-0000-0000-0000-000000000001   # Ann
B=bbbbbbbb-0000-0000-0000-000000000002   # Bob: Ann's friend

$PSQL > /dev/null <<SQL
insert into auth.users (id, email, raw_user_meta_data) values
  ('$A', 'ann@example.com', '{"full_name": "Ann Lee"}'),
  ('$B', 'bob@example.com', '{"full_name": "Bob Stone"}');
insert into public.friendships (requester, addressee, status) values ('$A', '$B', 'accepted');
SQL

check "nothing yet" "0" "$(as $A "select count(*) from public.activity_seen")"
check "Ann looks at her activity" "t" "$(as $A "select public.mark_activity_seen() > now() - interval '1 minute'")"
check "she sees when" "1" "$(as $A "select count(*) from public.activity_seen where seen_at > now() - interval '1 minute'")"
check "looking again moves it on" "t" "$(sleep 1; as $A "select public.mark_activity_seen() > (select seen_at from public.activity_seen) - interval '0 seconds'")"
check "her friend can't see it" "0" "$(as $B "select count(*) from public.activity_seen")"
check "nobody writes it directly" "ERROR|ERROR|ERROR" "$(as $A "update public.activity_seen set seen_at = now() + interval '1 year'" | has ERROR)|$(as $B "insert into public.activity_seen (user_id) values ('$B')" | has ERROR)|$(as $A "delete from public.activity_seen" | has ERROR)"
check "not signed out" "ERROR" "$(as anon "select public.mark_activity_seen()" | has ERROR)"

finish
