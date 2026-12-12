# Isms

A mobile app for keeping the sayings — the "isms" — of people you've lost, and finding the right one when you need it.

- **Loved ones** – add the people you miss with a photo and their obituary, then the things they always used to say (quotes) and longer memories about them (stories), each with a picture if you like. Each quote or story (and its picture) is seen by the same people as its loved one, or by whoever you choose for it: just you, your friends, one or more of your groups, or everyone (people it reaches who can't see the loved one see just their name and photo with it). The people who can see a loved one can add their own stories and quotes to them (the owner can turn this off and remove anything added), and "Invite someone who knew them" sends a link to their page. When someone adds a person who's already here (same name and years, or the same obituary), the app asks "Is this who you're looking for?".
- **Ask** – describe what you're going through ("my brother wants to borrow money again") or pick a situation, and get the sayings that fit.
- **Browse** – search everything, and filter by topic and by quotes, stories, or both.
- **Home** – why Isms exists (Bryce's story), the three things to do (add a loved one, share a story or quote, invite someone who knew them), "Whose wisdom are you looking for today?" with Ask and the topics, then one saying a day, the latest memories from you, your friends and your groups, and everything you've saved (the bookmark).
- **Help keep Isms free** – a quiet link under the story and in Settings opens the donate page on the website (`DONATE_URL` in `src/lib/config.ts`). Put the real donation link on [`donate.md`](../donate.md), so the app doesn't need an update.
- **Likes and comments** – like (♥) any quote, story or loved one you can see, and comment on it. Each quote or story has its own page with its comments; loved ones have a comments page for kind words to their family. Whoever shared something can delete comments on it.
- **Friends** – search for people by name, or (with permission) see which of your contacts use Isms, and send a friend request; they accept or decline. Friends see the loved ones you share with Friends. "Let people find me" in Settings turns off being found.
- **Groups** – make a group, like your family, from the Friends tab, and share loved ones with it. Members invite their friends and people they find by name; each person invited joins or says no. Leaving (or being removed) makes what you shared with the group private again.
- **Profiles** – tap a name to see what that person shares with you. Friends and people in your groups can open each other's profiles; "Public profile" in Settings opens yours to everyone. Everyone can add a photo of themselves in Settings; it shows wherever their name does.
- **Ask to see a page** – a loved one's family can turn on "Let people who knew them ask to see this page". Then "Find someone you knew" (on the Loved ones tab) finds them by name, showing just their name, years and photo, and you can ask, saying how you knew them. The family lets you in or says no (you're never told, and can't ask again); let in, you see the page like the people it's shared with. Requests go through the kindness review, and the family can report one.
- **Activity** – the bell at the top lists what waits for your answer (friend requests, group invitations, people asking to see your loved ones' pages, memories to review) and what happened lately (comments, likes and memories added to what you shared, accepted friend requests, pages you were let in to), with what's new since you last looked.
- **Kindness review** – shared quotes, stories, loved ones and comments whose words might hurt someone wait for a reviewer before anyone else sees them, and anyone can report something shared. Reviewers allow or remove them on the Review screen.
- **Mine / Friends / Everyone** – every screen can show just your own loved ones, add your friends' and your groups', or also what other families shared with everyone. Set your default in Settings (⚙).
- **Accounts** – sign in with email (and Google, Apple or Facebook once they're switched on) so memories are kept safe online.
- **Privacy** – each loved one is shared with just you, your friends, a group, or everyone. Either way you can keep individual quotes or stories private. The database enforces this, not just the app.

## Run it

```bash
npm install
npx expo start      # then scan the QR code with Expo Go, or press w for web
npm test            # advice-matching and privacy rules
npm run typecheck

# The database's own rules, on a local PostgreSQL (how to point it at one is at the top of the script)
supabase/tests/run.sh

# The web version, as published at https://vipbdiddy.github.io/isms/app/
ISMS_WEB_BASE_URL=/isms/app npx expo export --platform web
```

## How it's built

Expo (React Native) + Expo Router, TypeScript.

| Path | What |
| --- | --- |
| `src/app/(tabs)/` | Home, Ask, Browse, Loved ones, Friends |
| `src/app/settings.tsx` | Settings, opened from the ⚙ button |
| `src/app/activity.tsx`, `src/lib/activity.ts` | Your activity, opened from the bell, and working it out from what's loaded |
| `src/app/find.tsx`, `src/components/AskToSee.tsx`, `src/components/AccessRequests.tsx` | Finding someone you knew and asking to see their page; answering requests to see yours |
| `src/app/review.tsx` | The reviewers' list of held and reported memories |
| `src/app/loved-one/` | A loved one's page, their comments, inviting people to add memories, and the add/edit form |
| `src/app/ism/` | A quote or story with its comments (`[id].tsx`), and the add/edit form |
| `src/app/choose.tsx` | "Who is it about?", for Home's Share and Invite buttons |
| `src/lib/share.ts` | Sharing a message (or copying it, in browsers that can't share), and opening web pages |
| `src/app/group/[id].tsx` | A group: what's shared with it, members, invitations, leaving |
| `src/app/person/[id].tsx` | Someone's profile |
| `src/lib/photos.ts` | Picking a loved one's photo or a picture for a quote or story, making it smaller, and storing it |
| `src/app/picture.tsx` | A quote's or story's picture, full size |
| `src/lib/advice.ts` | Who can see what, the home feed, and matching a situation to sayings |
| `src/lib/social.ts` | Likes and comments by what they're on, and whose names and profiles you see |
| `src/lib/duplicates.ts` | Spotting a loved one who's already here ("Is this who you're looking for?") |
| `src/lib/contacts.ts` | Reading contacts' email addresses (with permission) and hashing them on the phone |
| `src/lib/topics.ts` | Situations and the words that suggest them |
| `src/lib/store.tsx` | App state, loaded from and saved to Supabase |
| `src/lib/db.ts`, `src/lib/auth.ts` | Talking to Supabase: data, sign-in |
| `supabase/` | Database setup script, tests of its rules, and dashboard steps ([setup guide](supabase/README.md)) |
| `public/` | The web version's page, home-screen icons and manifest (paths assume `/isms/app/`) |
| `assets/` | The logo (`logo.svg`: the Illustrator file `isms_logo_teal.ai` with its background removed), its halo and swoosh for the "Why Isms" card, and the app icons, launch screen and browser icon made from it |
| `src/components/Logo.tsx` | The logo, as shown in Home's header |
| `app.config.js` | Sets the web version's address (`ISMS_WEB_BASE_URL`) only when building it |
| `src/lib/seed.ts` | Example shared families so "Everyone" isn't empty |

## What's next

- Several family members adding to the same loved one, instead of each keeping their own.
- Phone notifications (push), for what the bell already lists.
- A smarter kindness check (an AI model instead of a word list), so fewer harmless memories wait for review.
- Loading shared memories a page at a time once there are many.
- Voice recordings, reminders on birthdays and anniversaries, and smarter matching for "Ask".
