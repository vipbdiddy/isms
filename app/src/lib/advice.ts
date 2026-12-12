import { TOPICS } from './topics.ts';
import type { Ism, KindFilter, LovedOne, ReviewStatus, Scope } from './types.ts';

/** Who is looking: their id ('' when signed out), the ids of their friends, and of the groups they're in. */
export interface Viewer {
  userId: string;
  friendIds: ReadonlySet<string>;
  groupIds: ReadonlySet<string>;
}

/** Whether others may see something: not while it waits for a reviewer, or after one removed it. */
export function passedReview(item: { reviewStatus?: ReviewStatus }): boolean {
  return item.reviewStatus === undefined || item.reviewStatus === 'ok' || item.reviewStatus === 'approved';
}

/** Whether a loved one is shared with one of the viewer's groups. */
export function sharedWithMyGroup(lovedOne: Pick<LovedOne, 'visibility' | 'groupId'>, viewer: Viewer): boolean {
  return lovedOne.visibility === 'group' && !!lovedOne.groupId && viewer.groupIds.has(lovedOne.groupId);
}

/**
 * Whether a loved one's own sharing includes the viewer: everyone, the owner's friends, or the viewer's
 * group; or the viewer asked to see their page and was let in.
 */
function lovedOneSharedWith(lovedOne: LovedOne, viewer: Viewer): boolean {
  if (lovedOne.limited) return false;
  if (lovedOne.letIn || lovedOne.visibility === 'public') return true;
  if (lovedOne.visibility === 'friends') return viewer.friendIds.has(lovedOne.ownerId);
  return sharedWithMyGroup(lovedOne, viewer);
}

/**
 * Whether someone may see a loved one: always their own; otherwise only if the family shared them
 * with everyone, with their friends and the viewer is one, or with a group the viewer is in, or let the
 * viewer in after they asked, or (just whose they are) through a quote or story shared with the viewer.
 * Mirrors the rules in supabase/schema.sql.
 */
export function canSeeLovedOne(lovedOne: LovedOne, viewer: Viewer): boolean {
  if (lovedOne.ownerId === viewer.userId) return true;
  if (!passedReview(lovedOne)) return false;
  // The database only sends these when one of their quotes or stories is shared with the viewer.
  return !!lovedOne.limited || lovedOneSharedWith(lovedOne, viewer);
}

/**
 * Whether someone may add quotes and stories to a loved one: always to their own; to someone else's
 * when they can see them and the owner lets others add memories. Never to the built-in examples.
 */
export function canContribute(lovedOne: LovedOne, viewer: Viewer): boolean {
  if (!viewer.userId || lovedOne.id.startsWith('seed-') || lovedOne.limited) return false;
  if (lovedOne.ownerId === viewer.userId) return true;
  return lovedOne.allowContributions !== false && canSeeLovedOne(lovedOne, viewer);
}

/**
 * The loved ones someone would pick to add a story or quote to: their own, and others' they may add to
 * that were shared with their friends or groups, or that they've added to before. Not everyone shared
 * with everyone; they add to those from their page, through the link they were sent.
 */
export function lovedOnesToAddTo(lovedOnes: LovedOne[], isms: Ism[], viewer: Viewer): LovedOne[] {
  const addedTo = new Set(isms.filter((i) => i.ownerId === viewer.userId).map((i) => i.lovedOneId));
  return lovedOnes.filter(
    (l) => canContribute(l, viewer) && (inScope(l, viewer, 'friends') || addedTo.has(l.id)),
  );
}

/**
 * Whether a quote or story is shared with the viewer: by its own sharing (just its author, their friends,
 * some groups, or everyone), or else like its loved one.
 */
function ismSharedWith(ism: Ism, lovedOne: LovedOne, viewer: Viewer): boolean {
  switch (ism.visibility) {
    case 'private':
      return false;
    case 'public':
      return true;
    case 'friends':
      return viewer.friendIds.has(ism.ownerId);
    case 'group':
      return (ism.groupIds ?? []).some((g) => viewer.groupIds.has(g));
    default:
      return lovedOneSharedWith(lovedOne, viewer);
  }
}

/**
 * Whether someone may see an ism: always their own; whoever added its loved one sees what others add to
 * them; otherwise when it's shared with them. Mirrors the rules in supabase/schema.sql.
 */
export function canSee(ism: Ism, lovedOne: LovedOne | undefined, viewer: Viewer): boolean {
  if (ism.ownerId === viewer.userId) return true;
  if (!lovedOne || ism.keepPrivate || !passedReview(ism)) return false;
  if (lovedOne.ownerId === viewer.userId) return true;
  return passedReview(lovedOne) && ismSharedWith(ism, lovedOne, viewer);
}

/** Whether a quote or story's sharing is the same as its loved one's, so it can just follow theirs. */
export function sameSharingAsLovedOne(lovedOne: LovedOne, visibility: Ism['visibility'], groupIds: readonly string[]): boolean {
  if (visibility !== lovedOne.visibility) return false;
  return visibility !== 'group' || (groupIds.length === 1 && groupIds[0] === lovedOne.groupId);
}

/** Whether anyone besides its owner could see this, if it passed review. */
export function isShared(ism: Ism | undefined, lovedOne: LovedOne): boolean {
  if (ism?.visibility) return ism.visibility !== 'private';
  return (lovedOne.visibility !== 'private' || !!lovedOne.othersLetIn) && !ism?.keepPrivate;
}

/**
 * Whether a loved one (and so their memories) belongs in a scope. Each scope includes the one before it:
 * "friends" adds what friends share, what's shared with your groups and the pages you were let in to see,
 * "everyone" the rest.
 */
export function inScope(lovedOne: LovedOne, viewer: Viewer, scope: Scope): boolean {
  if (scope === 'everyone' || lovedOne.ownerId === viewer.userId) return true;
  return (
    scope === 'friends' &&
    (viewer.friendIds.has(lovedOne.ownerId) || sharedWithMyGroup(lovedOne, viewer) || !!lovedOne.letIn)
  );
}

/**
 * Whether a quote or story belongs in a scope: "mine" has your loved ones'; "friends" adds what your
 * friends add or are remembering, what's shared with your groups, and what's on the pages you were let in
 * to see; "everyone" has the rest.
 */
export function ismInScope(ism: Ism, lovedOne: LovedOne, viewer: Viewer, scope: Scope): boolean {
  if (scope === 'everyone' || lovedOne.ownerId === viewer.userId) return true;
  if (scope === 'mine') return false;
  if (viewer.friendIds.has(lovedOne.ownerId) || viewer.friendIds.has(ism.ownerId)) return true;
  if (ism.visibility === 'group') return (ism.groupIds ?? []).some((g) => viewer.groupIds.has(g));
  return !ism.visibility && (sharedWithMyGroup(lovedOne, viewer) || !!lovedOne.letIn);
}

export function visibleIsms(isms: Ism[], lovedOnes: LovedOne[], viewer: Viewer, scope: Scope): Ism[] {
  const byId = new Map(lovedOnes.map((l) => [l.id, l]));
  return isms.filter((ism) => {
    const lovedOne = byId.get(ism.lovedOneId);
    if (!lovedOne) return ism.ownerId === viewer.userId;
    return canSee(ism, lovedOne, viewer) && ismInScope(ism, lovedOne, viewer, scope);
  });
}

/** One entry in the home feed: a new quote or story, or a newly added loved one. */
export type FeedItem =
  | { type: 'ism'; id: string; at: number; ism: Ism }
  | { type: 'lovedOne'; id: string; at: number; lovedOne: LovedOne };

/** Everything in a scope that the viewer may see, newest first. */
export function feed(isms: Ism[], lovedOnes: LovedOne[], viewer: Viewer, scope: Scope): FeedItem[] {
  // Loved ones seen only through a quote or story come with it, not on their own.
  const people: FeedItem[] = lovedOnes
    .filter((l) => !l.limited && canSeeLovedOne(l, viewer) && inScope(l, viewer, scope))
    .map((l) => ({ type: 'lovedOne', id: `loved-one-${l.id}`, at: l.createdAt, lovedOne: l }));
  const memories: FeedItem[] = visibleIsms(isms, lovedOnes, viewer, scope).map((ism) => ({
    type: 'ism',
    id: `ism-${ism.id}`,
    at: ism.createdAt,
    ism,
  }));
  return [...memories, ...people].sort((a, b) => b.at - a.at);
}

export function matchesKind(ism: Ism, filter: KindFilter): boolean {
  return filter === 'all' || ism.kind === filter;
}

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ')} `;
}

/** Guess which topics a free-text description of someone's situation touches on. */
export function detectTopics(situation: string): string[] {
  let text = normalize(situation);
  const found = new Set<string>();
  // Longest phrases first, removing each match, so "broke up" doesn't also count as "broke".
  for (const [kw, topicId] of KEYWORDS) {
    if (text.includes(` ${kw} `)) {
      found.add(topicId);
      text = text.replaceAll(` ${kw} `, ' | ');
    }
  }
  return TOPICS.map((t) => t.id).filter((id) => found.has(id));
}

const KEYWORDS: [string, string][] = TOPICS.flatMap((t) =>
  t.keywords.map((kw): [string, string] => [kw, t.id]),
).sort((a, b) => b[0].split(' ').length - a[0].split(' ').length);

const STOP_WORDS = new Set(
  ('a about after again all am an and any are as at be because been being but by can could did do does ' +
    'doing don dont for from had has have having he her here hers him his how i im if in into is it its ' +
    'ive just know like me more my myself no not now of off on once only or other our out over own really ' +
    'same she should so some such than that the their them then there these they this those through to too ' +
    'under up very was we were what when where which while who why will with would you your feel feeling ' +
    'going get got want need today right thing things think').split(' '),
);

function meaningfulWords(text: string): Set<string> {
  return new Set(
    normalize(text)
      .trim()
      .split(' ')
      .map((w) => w.replace(/'/g, ''))
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
  );
}

export interface AdviceMatch {
  ism: Ism;
  score: number;
}

/**
 * Rank isms for someone's situation. Topic matches (picked or detected) weigh most;
 * shared words between the situation and the ism or its story break ties.
 */
export function findAdvice(
  situation: string,
  pickedTopics: string[],
  isms: Ism[],
  userId: string,
): AdviceMatch[] {
  const topics = new Set([...pickedTopics, ...detectTopics(situation)]);
  const words = meaningfulWords(situation);
  if (topics.size === 0 && words.size === 0) return [];

  return isms
    .map((ism) => {
      let score = ism.topics.filter((t) => topics.has(t)).length * 3;
      const ismWords = meaningfulWords(`${ism.title ?? ''} ${ism.text} ${ism.context ?? ''}`);
      for (const w of words) if (ismWords.has(w)) score += 1;
      return { ism, score };
    })
    .filter((m) => m.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.ism.ownerId === userId) - Number(a.ism.ownerId === userId) ||
        b.ism.createdAt - a.ism.createdAt,
    );
}
