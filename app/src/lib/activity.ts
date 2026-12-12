import { passedReview } from './advice.ts';
import { targetKey } from './social.ts';
import type { AccessRequest, Comment, Friendship, Ism, Like, LovedOne, Target } from './types.ts';

/** Where tapping something in your activity goes. */
export type ActivityLink =
  | { to: 'ism'; id: string }
  | { to: 'loved-one'; id: string }
  | { to: 'loved-one-comments'; id: string }
  | { to: 'person'; id: string }
  | { to: 'group'; id: string }
  | { to: 'review' };

/** Something that happened to do with you, or that waits for your answer. */
export interface ActivityItem {
  /** Unique, and the same each time the activity is worked out. */
  key: string;
  at: number;
  /** What happened, in a sentence. */
  text: string;
  /** What someone wrote, or the memory it's about, if anything. */
  quote?: string;
  /** Whose photo to show: a person's, or else a loved one's. */
  personId?: string;
  lovedOneId?: string;
  link?: ActivityLink;
  /** Waiting for your answer: a friend request, a group invitation, or someone asking to see a loved one's page. */
  answer?:
    | { type: 'friend'; personId: string }
    | { type: 'group'; groupId: string }
    | { type: 'request'; request: AccessRequest };
}

export interface ActivityInput {
  userId: string;
  /** Someone's name, or '' when it isn't known. */
  nameOf: (id: string) => string;
  /** Every loved one you can see, your own included. */
  lovedOnes: readonly LovedOne[];
  isms: readonly Ism[];
  comments: readonly Comment[];
  likes: readonly Like[];
  friendships: readonly Friendship[];
  groupInvites: readonly { groupId: string; groupName: string; invitedBy?: string; createdAt: number }[];
  /** Requests to see your loved ones' pages, and the pages you were let in to. */
  accessRequests: readonly AccessRequest[];
  /** Reviewers only: how many shared memories wait for a look. */
  reviewCount: number;
  now: number;
}

export interface Activity {
  /** Waiting for your answer, newest first. */
  waiting: ActivityItem[];
  /** What happened lately, newest first. */
  recent: ActivityItem[];
}

/** How far back, and how much of, what happened lately to show. */
export const RECENT_DAYS = 60;
export const MAX_RECENT = 50;
/** How much of what someone wrote to show. */
const QUOTE_CHARS = 140;

/** "Ann", "Ann and Bob", "Ann, Bob and Cat", "Ann, Bob and 3 others". */
export function peopleLine(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
}

/** The start of what someone wrote, on one line. */
export function snippet(text: string, chars = QUOTE_CHARS): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > chars ? `${line.slice(0, chars - 1).trimEnd()}…` : line;
}

const possessive = (name: string) => `${name}’s`;

/** Everything about you, worked out from what you can see. */
export function activity(input: ActivityInput): Activity {
  const { userId, nameOf, now } = input;
  const who = (id: string) => nameOf(id) || 'Someone';
  const lovedOnesById = new Map(input.lovedOnes.map((l) => [l.id, l]));
  const ismsById = new Map(input.isms.map((i) => [i.id, i]));
  const mineLovedOne = (id: string | undefined) => !!id && lovedOnesById.get(id)?.ownerId === userId;
  const nameOfLovedOne = (id: string) => lovedOnesById.get(id)?.name.trim() || 'them';

  /**
   * What a like or comment is on, when it's yours to hear about: your own quotes, stories and loved ones,
   * and what others added to your loved ones. Undefined otherwise.
   */
  const about = (target: Target): { what: string; quote?: string; link: ActivityLink; lovedOneId: string } | undefined => {
    if (target.lovedOneId !== undefined) {
      if (!mineLovedOne(target.lovedOneId)) return undefined;
      return {
        what: `${possessive(nameOfLovedOne(target.lovedOneId))} page`,
        link: { to: 'loved-one-comments', id: target.lovedOneId },
        lovedOneId: target.lovedOneId,
      };
    }
    const ism = ismsById.get(target.ismId);
    if (!ism) return undefined;
    const kind = ism.kind === 'story' ? 'story' : 'quote';
    const quote = snippet(ism.title || ism.text);
    const link: ActivityLink = { to: 'ism', id: ism.id };
    if (ism.ownerId === userId) return { what: `your ${kind}`, quote, link, lovedOneId: ism.lovedOneId };
    if (!mineLovedOne(ism.lovedOneId)) return undefined;
    const author = nameOf(ism.ownerId);
    const lovedOneName = nameOfLovedOne(ism.lovedOneId);
    return {
      what: author ? `${possessive(author)} ${kind} about ${lovedOneName}` : `a ${kind} about ${lovedOneName}`,
      quote,
      link,
      lovedOneId: ism.lovedOneId,
    };
  };

  const waiting: ActivityItem[] = [];
  const recent: ActivityItem[] = [];

  for (const f of input.friendships) {
    if (f.status === 'pending' && f.incoming) {
      waiting.push({
        key: `friend:${f.otherId}`,
        at: f.createdAt,
        text: `${who(f.otherId)} wants to be friends`,
        personId: f.otherId,
        link: { to: 'person', id: f.otherId },
        answer: { type: 'friend', personId: f.otherId },
      });
    } else if (f.status === 'accepted' && !f.incoming && f.respondedAt) {
      recent.push({
        key: `accepted:${f.otherId}`,
        at: f.respondedAt,
        text: `${who(f.otherId)} accepted your friend request`,
        personId: f.otherId,
        link: { to: 'person', id: f.otherId },
      });
    }
  }

  for (const invite of input.groupInvites) {
    waiting.push({
      key: `group:${invite.groupId}`,
      at: invite.createdAt,
      text: invite.invitedBy
        ? `${who(invite.invitedBy)} invited you to join ${invite.groupName}`
        : `You’re invited to join ${invite.groupName}`,
      personId: invite.invitedBy,
      link: { to: 'group', id: invite.groupId },
      answer: { type: 'group', groupId: invite.groupId },
    });
  }

  for (const request of input.accessRequests) {
    if (request.requesterId === userId) {
      if (request.status === 'allowed') {
        recent.push({
          key: `let-in:${request.lovedOneId}`,
          at: request.respondedAt ?? request.createdAt,
          text: `You can now see ${possessive(nameOfLovedOne(request.lovedOneId))} page. Their family let you in.`,
          lovedOneId: request.lovedOneId,
          link: { to: 'loved-one', id: request.lovedOneId },
        });
      }
    } else if (request.status === 'pending' && mineLovedOne(request.lovedOneId)) {
      waiting.push({
        key: `request:${request.id}`,
        at: request.createdAt,
        text: `${who(request.requesterId)} asked to see ${possessive(nameOfLovedOne(request.lovedOneId))} page`,
        quote: snippet(request.note, 500),
        personId: request.requesterId,
        link: { to: 'loved-one', id: request.lovedOneId },
        answer: { type: 'request', request },
      });
    }
  }

  if (input.reviewCount > 0) {
    const n = input.reviewCount;
    waiting.push({
      key: 'review',
      at: now,
      text: `${n} shared ${n === 1 ? 'memory is' : 'memories are'} waiting for you to review`,
      link: { to: 'review' },
    });
  }

  for (const comment of input.comments) {
    if (comment.authorId === userId || !passedReview(comment)) continue;
    const on = about(comment.ismId !== undefined ? { ismId: comment.ismId } : { lovedOneId: comment.lovedOneId! });
    if (!on) continue;
    recent.push({
      key: `comment:${comment.id}`,
      at: comment.createdAt,
      text: `${who(comment.authorId)} commented on ${on.what}`,
      quote: snippet(comment.body),
      personId: comment.authorId,
      link: on.link,
    });
  }

  // Likes on the same thing make one line, at the time of the newest.
  const likesOn = new Map<string, Like[]>();
  for (const like of input.likes) {
    if (like.userId === userId) continue;
    const key = targetKey(like);
    likesOn.set(key, [...(likesOn.get(key) ?? []), like]);
  }
  for (const [key, likes] of likesOn) {
    const first = likes[0];
    const on = about(first.ismId !== undefined ? { ismId: first.ismId } : { lovedOneId: first.lovedOneId! });
    if (!on) continue;
    const newestFirst = [...likes].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    recent.push({
      key: `likes:${key}`,
      at: newestFirst[0].createdAt ?? 0,
      text: `${peopleLine(newestFirst.map((l) => who(l.userId)))} liked ${on.what}`,
      quote: on.quote,
      personId: newestFirst[0].userId,
      link: on.link,
    });
  }

  for (const ism of input.isms) {
    if (ism.ownerId === userId || !mineLovedOne(ism.lovedOneId)) continue;
    recent.push({
      key: `added:${ism.id}`,
      at: ism.createdAt,
      text: `${who(ism.ownerId)} added a ${ism.kind === 'story' ? 'story' : 'quote'} about ${nameOfLovedOne(ism.lovedOneId)}`,
      quote: snippet(ism.title || ism.text),
      personId: ism.ownerId,
      link: { to: 'ism', id: ism.id },
    });
  }

  const since = now - RECENT_DAYS * 24 * 60 * 60 * 1000;
  const newestFirst = (a: ActivityItem, b: ActivityItem) => b.at - a.at;
  return {
    waiting: waiting.sort(newestFirst),
    recent: recent
      .filter((item) => item.at > since)
      .sort(newestFirst)
      .slice(0, MAX_RECENT),
  };
}

/** How many things wait for your answer, plus what happened since you last looked. */
export function unreadCount({ waiting, recent }: Activity, seenAt: number): number {
  return waiting.length + recent.filter((item) => item.at > seenAt).length;
}
