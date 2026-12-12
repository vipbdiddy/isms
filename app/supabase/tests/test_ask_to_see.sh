#!/usr/bin/env bash
# Asking to see a loved one's page: someone who knew them, but not their family, finds them by name (when
# the family lets people ask), says how they knew them, and the family lets them in or doesn't. Saying no
# is final and never told. Being let in opens that one page, until the family takes it back. Run by run.sh.
cd "$(dirname "$0")" && . ./helpers.sh
A=aaaaaaaa-0000-0000-0000-000000000001   # Ann: Joe's daughter, added him
B=bbbbbbbb-0000-0000-0000-000000000002   # Bob: Ann's friend
N=cccccccc-0000-0000-0000-000000000003   # Ned: worked with Joe, doesn't know Ann
P=dddddddd-0000-0000-0000-000000000004   # Pat: asks unkindly
M=eeeeeeee-0000-0000-0000-000000000005   # Mal: Ann reports what he wrote
R=ffffffff-0000-0000-0000-000000000006   # Rae: a reviewer at Isms
X=99999999-0000-0000-0000-000000000007   # someone who hasn't chosen a name
opens() { as "$1" "select count(*) from storage.objects where bucket_id = 'photos' and name = '$2'"; }
sees() { as "$1" "select count(*) from public.loved_ones where id = '$2'"; }
ask() { as "$1" "select public.ask_to_see('$2', \$\$$3\$\$) ->> 'result'"; }
found() { as "$1" "select string_agg(name || ':' || access, ',' order by name) from public.find_loved_ones('$2')"; }
standing() { as "$1" "select access from public.loved_one_to_ask('$2')"; }
request_of() { $PSQL -c "select id from public.access_requests where loved_one_id = '$1' and requester_id = '$2'"; }
status_of() { $PSQL -c "select status || '/' || review_status from public.access_requests where id = '$1'"; }
answer() { as "$1" "select public.answer_access_request('$2', $3)" > /dev/null; }
quotes_seen() { as "$1" "select coalesce(string_agg(text, ',' order by text), '') from public.isms where loved_one_id = '$2'"; }

$PSQL > /dev/null <<SQL
insert into auth.users (id, email, raw_user_meta_data) values
  ('$A', 'ann@example.com', '{"full_name": "Ann Lee"}'),
  ('$B', 'bob@example.com', '{"full_name": "Bob Stone"}'),
  ('$N', 'ned@example.com', '{"full_name": "Ned Mills"}'),
  ('$P', 'pat@example.com', '{"full_name": "Pat Cole"}'),
  ('$M', 'mal@example.com', '{"full_name": "Mal Lory"}'),
  ('$R', 'rae@example.com', '{"full_name": "Rae Review"}'),
  ('$X', 'x@example.com', '{}');
insert into public.friendships (requester, addressee, status) values ('$A', '$B', 'accepted');
insert into public.admins (user_id) values ('$R');
update public.profiles set discoverable = false where id in ('$A', '$N');
SQL

as $A "insert into storage.objects (bucket_id, name) values ('photos', '$A/joe.jpg'), ('photos', '$A/sue.jpg')" > /dev/null
JOE=$(as $A "insert into public.loved_ones (name, years, about, visibility, photo_path) values ('Joe Lee', '1940 – 2020', 'Ran the mill.', 'friends', '$A/joe.jpg') returning id")
SUE=$(as $A "insert into public.loved_ones (name, visibility, photo_path) values ('Sue Lee', 'friends', '$A/sue.jpg') returning id")
as $A "insert into public.isms (loved_one_id, text) values ('$JOE', 'Measure twice.')" > /dev/null
as $A "insert into public.isms (loved_one_id, text, visibility) values ('$JOE', 'Only for me.', 'private')" > /dev/null
as $A "insert into public.isms (loved_one_id, text, visibility) values ('$JOE', 'For my friends.', 'friends')" > /dev/null
as $B "insert into public.comments (loved_one_id, body) values ('$JOE', 'A good man.')" > /dev/null

echo "-- only loved ones whose family lets people ask"
check "Ned can't find Joe yet" "" "$(found $N jo)"
check "nor ask about him from a link" "|not_found" "$(standing $N $JOE)|$(ask $N $JOE 'We worked at the mill.')"
check "nor see his photo" "0" "$(opens $N $A/joe.jpg)"
check "only Ann can let people ask" "f" "$(as $B "update public.loved_ones set allow_requests = true where id = '$JOE'" > /dev/null; $PSQL -c "select allow_requests from public.loved_ones where id = '$JOE'")"
as $A "update public.loved_ones set allow_requests = true where id = '$JOE'" > /dev/null
check "once she does, Ned finds Joe by name" "Joe Lee:none" "$(found $N jo)"
check "with his name, years and photo, and nothing else" "Joe Lee|1940 – 2020|$A/joe.jpg" "$(as $N "select name || '|' || years || '|' || photo_path from public.find_loved_ones('joe')")"
check "and can see the photo" "1" "$(opens $N $A/joe.jpg)"
check "not signed out" "0|ERROR" "$(opens anon $A/joe.jpg)|$(as anon "select * from public.find_loved_ones('joe')" | has ERROR)"
check "one letter isn't enough to search" "" "$(found $N j)"
check "Sue's family doesn't let people ask, so she isn't found" "" "$(found $N sue)"
check "Bob sees Joe already" "Joe Lee:shared" "$(found $B joe)"
check "Ann doesn't find her own" "" "$(found $A joe)"
check "Ned still can't see Joe's page" "0|" "$(sees $N $JOE)|$(quotes_seen $N $JOE)"
# A quote shared with everyone, which anyone can see anyway (and so whose it is).
as $A "insert into public.isms (loved_one_id, text, visibility) values ('$JOE', 'For everyone.', 'public')" > /dev/null

echo "-- asking"
check "it needs a few words about how you knew them" "need_note|need_note" "$(ask $N $JOE '')|$(ask $N $JOE '   ')"
check "and a name, so the family knows who's asking" "need_name" "$(ask $X $JOE 'We met once.')"
check "Ned asks" "asked" "$(ask $N $JOE 'We worked at the mill together for 20 years.')"
check "asking again changes nothing" "asked|1" "$(ask $N $JOE 'Me again.')|$($PSQL -c "select count(*) from public.access_requests where requester_id = '$N'")"
check "it keeps what he first wrote" "We worked at the mill together for 20 years." "$($PSQL -c "select note from public.access_requests where requester_id = '$N'")"
REQ=$(request_of $JOE $N)
check "it waits for Ann" "pending/ok" "$(status_of $REQ)"
check "Ned is told he asked" "asked|Joe Lee:asked" "$(standing $N $JOE)|$(found $N joe)"
check "Ned can't read requests, nor write them himself" "0|ERROR|ERROR" "$(as $N "select count(*) from public.access_requests")|$(as $N "update public.access_requests set status = 'allowed'" | has ERROR)|$(as $N "insert into public.access_requests (loved_one_id, requester_id, note) values ('$SUE', '$N', 'hi')" | has ERROR)"
check "Bob can't ask, as he sees Joe already" "shared" "$(ask $B $JOE 'I know him.')"

echo "-- the family decides"
check "Ann sees the request, and who's asking" "We worked at the mill together for 20 years.|Ned Mills" "$(as $A "select note from public.access_requests")|$(as $A "select display_name from public.profiles where id = '$N'")"
check "and his photo" "1" "$(as $N "insert into storage.objects (bucket_id, name) values ('photos', '$N/me.jpg')" > /dev/null; as $N "update public.profiles set photo_path = '$N/me.jpg' where id = '$N'" > /dev/null; opens $A $N/me.jpg)"
check "Bob doesn't, nor Ned's name" "0|0" "$(as $B "select count(*) from public.access_requests")|$(as $B "select count(*) from public.profiles where id = '$N'")"
check "only Ann can let him in" "pending/ok" "$(answer $B $REQ true; answer $N $REQ true; status_of $REQ)"
answer $A $REQ true
check "Ann lets him in" "allowed/ok" "$(status_of $REQ)"

echo "-- let in"
check "Ned sees Joe's page" "1|Joe Lee:allowed|allowed" "$(sees $N $JOE)|$(found $N joe)|$(standing $N $JOE)"
check "the quotes shared like Joe, and with everyone; not Ann's private or friends-only ones" "For everyone.,Measure twice." "$(quotes_seen $N $JOE)"
check "Bob's comment, and Bob's name with it" "A good man.|Bob Stone" "$(as $N "select body from public.comments")|$(as $N "select display_name from public.profiles where id = '$B'")"
check "Joe's photo" "1" "$(opens $N $A/joe.jpg)"
check "not Ann's other loved ones" "0|0" "$(sees $N $SUE)|$(opens $N $A/sue.jpg)"
check "he sees he was let in" "1" "$(as $N "select count(*) from public.access_requests where status = 'allowed'")"
check "Joe isn't one he sees only through a quote any more" "0" "$(as $N "select count(*) from public.loved_ones_seen_through_memories()")"
check "he can add a quote, comment and like" "" "$(as $N "insert into public.isms (loved_one_id, text) values ('$JOE', 'Lunch is at noon, sharp.')" | has ERROR)$(as $N "insert into public.comments (loved_one_id, body) values ('$JOE', 'Miss him.')" | has ERROR)$(as $N "insert into public.likes (loved_one_id) values ('$JOE')" | has ERROR)"
check "and Ann and Bob see his quote" "For everyone.,For my friends.,Lunch is at noon, sharp.,Measure twice.,Only for me.|For everyone.,For my friends.,Lunch is at noon, sharp.,Measure twice." "$(quotes_seen $A $JOE)|$(quotes_seen $B $JOE)"
check "but he can't share it wider than Joe" "ERROR" "$(as $N "update public.isms set visibility = 'public' where owner_id = '$N'" | has ERROR)"

echo "-- taking it back"
answer $A $REQ false
check "Ann takes it back" "declined/ok" "$(status_of $REQ)"
check "Ned can't see Joe's page any more: only his own quote, and the one shared with everyone" "0|For everyone.,Lunch is at noon, sharp." "$(sees $N $JOE)|$(quotes_seen $N $JOE)"
check "it reads as asked, and he can't ask again" "asked|asked|1" "$(standing $N $JOE)|$(ask $N $JOE 'Please?')|$($PSQL -c "select count(*) from public.access_requests where requester_id = '$N'")"
check "Ann doesn't see the request any more" "0" "$(as $A "select count(*) from public.access_requests")"
check "letting him in again isn't possible" "declined/ok" "$(answer $A $REQ true; status_of $REQ)"

echo "-- saying no"
SAM=$(as $A "insert into public.loved_ones (name, visibility, allow_requests) values ('Sam Lee', 'private', true) returning id")
check "Ned asks about Sam" "asked" "$(ask $N $SAM 'Sam coached my son.')"
REQ2=$(request_of $SAM $N)
answer $A $REQ2 false
check "Ann says no" "declined/ok" "$(status_of $REQ2)"
check "Ned is never told" "asked|Sam Lee:asked" "$(standing $N $SAM)|$(found $N sam)"
check "and sees nothing more" "0" "$(sees $N $SAM)"

echo "-- the kindness review"
check "Pat asks unkindly" "asked" "$(ask $P $JOE 'He was a liar and a cheat.')"
REQ3=$(request_of $JOE $P)
check "it's held for a reviewer" "pending/pending" "$(status_of $REQ3)"
check "Ann doesn't see it, nor can answer it" "0|pending/pending" "$(as $A "select count(*) from public.access_requests")|$(answer $A $REQ3 true; status_of $REQ3)"
check "Ann can't see Pat's name through it" "0" "$(as $A "select count(*) from public.profiles where id = '$P'")"
check "the reviewer sees it, and who asked" "request|Pat Cole|He was a liar and a cheat.|Joe Lee" "$(as $R "select item_kind || '|' || owner_name || '|' || body || '|' || loved_one_name from public.content_to_review()")"
as $R "select public.review_content('request', '$REQ3', false)" > /dev/null
check "removing it ends the request; Pat is never told" "declined/removed|asked" "$(status_of $REQ3)|$(standing $P $JOE)"
check "Ann still doesn't see it" "0" "$(as $A "select count(*) from public.access_requests")"
check "a kind one the reviewer allows goes to Ann" "pending/approved|1" "$(ask $P $SAM 'He hated waste, and taught me to fix things.' > /dev/null; R4=$(request_of $SAM $P); as $R "select public.review_content('request', '$R4', true)" > /dev/null; status_of $R4)|$(as $A "select count(*) from public.access_requests")"

echo "-- reporting what someone wrote"
check "Mal asks" "asked" "$(ask $M $SAM 'Sam owes me money.')"
REQ5=$(request_of $SAM $M)
check "only Ann can report it" "ERROR|pending/ok" "$(as $B "select public.report_request('$REQ5', 'rude')" | has ERROR)|$(status_of $REQ5)"
as $A "select public.report_request('$REQ5', 'Not true, and unkind')" > /dev/null
check "Ann reports it: it ends, as saying no does" "declined/ok|asked" "$(status_of $REQ5)|$(standing $M $SAM)"
check "a reviewer sees the report" "request|1|Not true, and unkind" "$(as $R "select item_kind || '|' || report_count || '|' || array_to_string(reasons, ',') from public.content_to_review()")"
as $R "select public.review_content('request', '$REQ5', true)" > /dev/null
check "allowing it after all doesn't undo Ann's no" "declined/approved|0" "$(status_of $REQ5)|$(as $R "select count(*) from public.content_to_review()")"
check "nothing left to report" "ERROR" "$(as $A "select public.report_request('$REQ5', 'again')" | has ERROR)"

echo "-- what's shared with people let in gets the kindness review"
REQ6=$(ask $N $(as $A "insert into public.loved_ones (name, visibility, allow_requests) values ('Tom Lee', 'private', true) returning id") 'Tom was my neighbour.' > /dev/null; $PSQL -c "select id from public.access_requests where note = 'Tom was my neighbour.'")
TOM=$($PSQL -c "select loved_one_id from public.access_requests where id = '$REQ6'")
as $A "insert into public.isms (loved_one_id, text) values ('$TOM', 'Tom hated mornings.')" > /dev/null
check "before anyone is let in, a held quote on a private loved one isn't looked at" "0" "$(as $R "select count(*) from public.content_to_review()")"
answer $A $REQ6 true
check "once someone is, it is" "ism|Tom hated mornings." "$(as $R "select item_kind || '|' || body from public.content_to_review()")"
check "and until a reviewer allows it, Ned doesn't see it" "1|" "$(sees $N $TOM)|$(quotes_seen $N $TOM)"

echo "-- reports and limits"
check "someone let in can report the loved one" "" "$(as $N "select public.report_content(null, '$TOM', 'test')" | has ERROR)"
check "after which Tom is hidden from him" "0" "$(sees $N $TOM)"
$PSQL > /dev/null <<SQL
insert into public.loved_ones (owner_id, name, allow_requests)
select '$A', 'Many ' || n, true from generate_series(1, 11) n;
SQL
for id in $($PSQL -c "select id from public.loved_ones where name like 'Many %' order by name limit 9"); do ask $P $id 'I knew them.' > /dev/null; done
check "at most 10 requests a day" "too_many" "$(ask $P $($PSQL -c "select id from public.loved_ones where name = 'Many 9'") 'I knew them.')"
check "deleting a loved one deletes the requests to see them" "0" "$(as $A "delete from public.loved_ones where id = '$SAM'" > /dev/null; $PSQL -c "select count(*) from public.access_requests where loved_one_id = '$SAM'")"

finish
