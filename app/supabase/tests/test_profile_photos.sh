#!/usr/bin/env bash
# People's own photos: only one they uploaded themselves, and it shows with their name, to whoever can see
# their name, and to anyone signed in who can find them by name. Run by run.sh.
cd "$(dirname "$0")" && . ./helpers.sh
A=aaaaaaaa-0000-0000-0000-000000000001   # Ann: has a photo
B=bbbbbbbb-0000-0000-0000-000000000002   # Bob: Ann's friend
C=cccccccc-0000-0000-0000-000000000003   # Cat: a stranger
D=dddddddd-0000-0000-0000-000000000004   # Dan: would rather not be found
M=eeeeeeee-0000-0000-0000-000000000005   # Mallory: tries to use other people's photos
opens() { as "$1" "select count(*) from storage.objects where bucket_id = 'photos' and name = '$2'"; }
upload() { as "$1" "insert into storage.objects (bucket_id, name) values ('photos', '$2')" | has 'ERROR'; }
set_photo() { as "$1" "update public.profiles set photo_path = $2 where id = '$1'"; }
photo_of() { $PSQL -c "select coalesce(photo_path, '(none)') from public.profiles where id = '$1'"; }

$PSQL > /dev/null <<SQL
insert into auth.users (id, email, raw_user_meta_data) values
  ('$A', 'ann@example.com', '{"full_name": "Ann Lee"}'),
  ('$B', 'bob@example.com', '{"full_name": "Bob Stone"}'),
  ('$C', 'cat@example.com', '{"full_name": "Cat Moss"}'),
  ('$D', 'dan@example.com', '{"full_name": "Dan Quiet"}'),
  ('$M', 'mal@example.com', '{"full_name": "Mal Lory"}');
insert into public.friendships (requester, addressee, status) values ('$A', '$B', 'accepted');
update public.profiles set discoverable = false where id = '$D';
SQL

echo "-- your own photo, from your own folder"
check "everyone uploads into their own folder" "" "$(upload $A $A/me.jpg)$(upload $A $A/other.jpg)$(upload $D $D/me.jpg)$(upload $M $M/me.jpg)"
check "Ann sets her photo" "" "$(set_photo $A "'$A/me.jpg'" | has ERROR)"
check "it's saved" "$A/me.jpg" "$(photo_of $A)"
check "using someone else's photo is refused" "profiles_photo_is_own" "$(set_photo $M "'$A/other.jpg'" | has profiles_photo_is_own)"
check "a look-alike folder doesn't pass" "profiles_photo_is_own" "$(set_photo $M "'${M}x/me.jpg'" | has profiles_photo_is_own)"
check "nobody can change someone else's photo" "$A/me.jpg" "$(as $M "update public.profiles set photo_path = null where id = '$A'" > /dev/null; photo_of $A)"
check "nor anything else of theirs, besides the name, photo and the two choices" "ERROR" "$(as $A "update public.profiles set friend_code = 'ABC' where id = '$A'" | has ERROR)"

echo "-- it shows with your name"
check "her friend sees it" "1" "$(opens $B $A/me.jpg)"
check "she lets people find her, so anyone signed in sees it (it shows when they search for her)" "1" "$(opens $C $A/me.jpg)"
check "not someone signed out" "0" "$(opens anon $A/me.jpg)"
check "searching for her gives her photo" "Ann Lee|$A/me.jpg" "$(as $C "select display_name || '|' || photo_path from public.search_people('ann')")"
check "her other files stay hers" "0|0" "$(opens $B $A/other.jpg)|$(opens $C $A/other.jpg)"
as $A "update public.profiles set discoverable = false where id = '$A'" > /dev/null
check "once she can't be found, only people who can see her name see it" "1|0" "$(opens $B $A/me.jpg)|$(opens $C $A/me.jpg)"
check "and searching doesn't find her" "" "$(as $C "select display_name from public.search_people('ann')")"

echo "-- people who'd rather not be found"
check "Dan sets a photo" "" "$(set_photo $D "'$D/me.jpg'" | has ERROR)"
check "strangers can't see it" "0|0|0" "$(opens $A $D/me.jpg)|$(opens $C $D/me.jpg)|$(opens anon $D/me.jpg)"
PUBLIC=$(as $A "insert into public.loved_ones (name, visibility) values ('Grandpa Joe', 'public') returning id")
as $D "insert into public.comments (loved_one_id, body) values ('$PUBLIC', 'He taught me to fish.')" > /dev/null
check "his name shows with his comment, and so does his photo" "1|1" "$(opens $A $D/me.jpg)|$(opens $C $D/me.jpg)"
check "still not to someone signed out" "0" "$(opens anon $D/me.jpg)"

echo "-- taking it off"
check "Ann takes hers off" "(none)" "$(set_photo $A null > /dev/null; photo_of $A)"
check "her friend can't open the old one any more; she still can (it's in her folder)" "0|1" "$(opens $B $A/me.jpg)|$(opens $A $A/me.jpg)"

echo "-- and if a borrowed path got in some other way, it opens nothing"
$PSQL -c "alter table public.profiles drop constraint profiles_photo_is_own" > /dev/null
$PSQL -c "update public.profiles set photo_path = '$A/other.jpg' where id = '$M'" > /dev/null
check "(a borrowed path is in the table, on someone anyone can find)" "$A/other.jpg" "$(photo_of $M)"
check "nobody else can open it through her" "0|0|0" "$(opens $M $A/other.jpg)|$(opens $C $A/other.jpg)|$(opens $B $A/other.jpg)"
$PSQL -q -f ../schema.sql > /dev/null 2>&1
check "running the schema again clears it and puts the rule back" "(none)|1" "$(photo_of $M)|$($PSQL -c "select count(*) from pg_constraint where conname = 'profiles_photo_is_own' and convalidated")"
check "Dan keeps his" "$D/me.jpg" "$(photo_of $D)"

finish
