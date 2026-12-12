/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { activity, MAX_RECENT, peopleLine, snippet, unreadCount, type ActivityInput } from './activity.ts';
import type { AccessRequest, Comment, Ism, LovedOne } from './types.ts';

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse('2026-12-01T12:00:00Z');
const NAMES: Record<string, string> = { me: 'Me Myself', ann: 'Ann Lee', bob: 'Bob Stone', cat: 'Cat Moss', dan: 'Dan Fox', ned: 'Ned Mills' };

const lovedOne = (id: string, ownerId: string, name: string): LovedOne => ({
  id,
  ownerId,
  name,
  relationship: '',
  visibility: 'friends',
  createdAt: NOW - 100 * HOUR,
});
const ism = (id: string, ownerId: string, lovedOneId: string, text: string, at: number, extra: Partial<Ism> = {}): Ism => ({
  id,
  ownerId,
  lovedOneId,
  kind: 'quote',
  text,
  topics: [],
  createdAt: at,
  ...extra,
});
const comment = (id: string, authorId: string, on: { ismId?: string; lovedOneId?: string }, body: string, at: number): Comment => ({
  id,
  authorId,
  ...on,
  body,
  reviewStatus: 'ok',
  createdAt: at,
});

const JOE = lovedOne('joe', 'me', 'Joe Lee');
const SUE = lovedOne('sue', 'ann', 'Sue Moss');
const base: ActivityInput = {
  userId: 'me',
  nameOf: (id) => NAMES[id] ?? '',
  lovedOnes: [JOE, SUE],
  isms: [
    ism('mine', 'me', 'joe', 'Measure twice, cut once.', NOW - 50 * HOUR),
    ism('neds', 'ned', 'joe', 'Lunch is at noon, sharp.', NOW - 3 * HOUR),
    ism('anns', 'ann', 'sue', 'Waste not.', NOW - 2 * HOUR),
  ],
  comments: [],
  likes: [],
  friendships: [],
  groupInvites: [],
  accessRequests: [],
  reviewCount: 0,
  now: NOW,
};

test('names make a short line', () => {
  assert.equal(peopleLine([]), '');
  assert.equal(peopleLine(['Ann']), 'Ann');
  assert.equal(peopleLine(['Ann', 'Bob']), 'Ann and Bob');
  assert.equal(peopleLine(['Ann', 'Bob', 'Cat']), 'Ann, Bob and Cat');
  assert.equal(peopleLine(['Ann', 'Bob', 'Cat', 'Dan']), 'Ann, Bob and 2 others');
});

test('what someone wrote is shortened to one line', () => {
  assert.equal(snippet('  Hello\n\nthere  '), 'Hello there');
  assert.equal(snippet('abcdefghij', 5), 'abcd…');
  assert.equal(snippet('abcde', 5), 'abcde');
});

test('someone else adding a memory to your loved one, and comments on it and yours', () => {
  const { waiting, recent } = activity({
    ...base,
    comments: [
      comment('c1', 'bob', { ismId: 'mine' }, 'So true.', NOW - 1 * HOUR),
      comment('c2', 'ann', { lovedOneId: 'joe' }, 'Thinking of you.', NOW - 4 * HOUR),
      comment('c3', 'ann', { ismId: 'neds' }, 'Ha, I remember.', NOW - 2 * HOUR),
      // Not yours to hear about: your own comment, and one on someone else's loved one.
      comment('c4', 'me', { ismId: 'mine' }, 'Thanks!', NOW - 0.5 * HOUR),
      comment('c5', 'bob', { ismId: 'anns' }, 'Lovely.', NOW - 0.5 * HOUR),
    ],
  });
  assert.deepEqual(waiting, []);
  assert.deepEqual(
    recent.map((i) => [i.text, i.quote, i.link]),
    [
      ['Bob Stone commented on your quote', 'So true.', { to: 'ism', id: 'mine' }],
      ['Ann Lee commented on Ned Mills’s quote about Joe Lee', 'Ha, I remember.', { to: 'ism', id: 'neds' }],
      ['Ned Mills added a quote about Joe Lee', 'Lunch is at noon, sharp.', { to: 'ism', id: 'neds' }],
      ['Ann Lee commented on Joe Lee’s page', 'Thinking of you.', { to: 'loved-one-comments', id: 'joe' }],
    ],
  );
});

test('comments waiting for a review, or removed, aren’t news', () => {
  const held = { ...comment('c1', 'bob', { ismId: 'mine' }, 'Hmm.', NOW - HOUR), reviewStatus: 'pending' as const };
  const removed = { ...comment('c2', 'bob', { ismId: 'mine' }, 'Hmm.', NOW - HOUR), reviewStatus: 'removed' as const };
  const { recent } = activity({ ...base, comments: [held, removed] });
  assert.deepEqual(recent.map((i) => i.key), ['added:neds']);
});

test('likes on the same thing make one line, at the newest', () => {
  const { recent } = activity({
    ...base,
    isms: [base.isms[0]],
    likes: [
      { userId: 'ann', ismId: 'mine', createdAt: NOW - 5 * HOUR },
      { userId: 'bob', ismId: 'mine', createdAt: NOW - 1 * HOUR },
      { userId: 'me', ismId: 'mine', createdAt: NOW - 0.5 * HOUR },
      { userId: 'cat', lovedOneId: 'joe', createdAt: NOW - 2 * HOUR },
      { userId: 'dan', lovedOneId: 'sue', createdAt: NOW - 2 * HOUR },
    ],
  });
  assert.deepEqual(
    recent.map((i) => [i.text, i.at, i.personId]),
    [
      ['Bob Stone and Ann Lee liked your quote', NOW - HOUR, 'bob'],
      ['Cat Moss liked Joe Lee’s page', NOW - 2 * HOUR, 'cat'],
    ],
  );
});

test('requests and invitations wait for an answer; accepted ones are news', () => {
  const request: AccessRequest = {
    id: 'r1',
    lovedOneId: 'joe',
    requesterId: 'ned',
    note: 'We worked at the mill.',
    status: 'pending',
    createdAt: NOW - 6 * HOUR,
  };
  const { waiting, recent } = activity({
    ...base,
    isms: [],
    friendships: [
      { otherId: 'ann', status: 'pending', incoming: true, createdAt: NOW - 2 * HOUR },
      { otherId: 'bob', status: 'pending', incoming: false, createdAt: NOW - 3 * HOUR },
      { otherId: 'cat', status: 'accepted', incoming: false, createdAt: NOW - 30 * HOUR, respondedAt: NOW - HOUR },
      { otherId: 'dan', status: 'accepted', incoming: true, createdAt: NOW - 30 * HOUR, respondedAt: NOW - HOUR },
    ],
    groupInvites: [{ groupId: 'g1', groupName: 'The Lees', invitedBy: 'bob', createdAt: NOW - 4 * HOUR }],
    accessRequests: [
      request,
      // Someone you let in already, and a request to see someone else's loved one: nothing to answer.
      { ...request, id: 'r2', requesterId: 'cat', status: 'allowed', respondedAt: NOW - 5 * HOUR },
      { ...request, id: 'r3', lovedOneId: 'sue' },
    ],
    reviewCount: 2,
  });
  assert.deepEqual(
    waiting.map((i) => [i.text, i.answer?.type]),
    [
      ['2 shared memories are waiting for you to review', undefined],
      ['Ann Lee wants to be friends', 'friend'],
      ['Bob Stone invited you to join The Lees', 'group'],
      ['Ned Mills asked to see Joe Lee’s page', 'request'],
    ],
  );
  assert.equal(waiting[3].quote, 'We worked at the mill.');
  assert.deepEqual(recent.map((i) => i.text), ['Cat Moss accepted your friend request']);
});

test('being let in to see a page is news', () => {
  const { waiting, recent } = activity({
    ...base,
    isms: [],
    accessRequests: [
      { id: 'r1', lovedOneId: 'sue', requesterId: 'me', note: 'Hi', status: 'allowed', createdAt: NOW - 9 * HOUR, respondedAt: NOW - HOUR },
    ],
  });
  assert.deepEqual(waiting, []);
  assert.deepEqual(
    recent.map((i) => [i.text, i.link]),
    [['You can now see Sue Moss’s page. Their family let you in.', { to: 'loved-one', id: 'sue' }]],
  );
});

test('only the last two months, and only so much', () => {
  const old = activity({ ...base, isms: [ism('old', 'ned', 'joe', 'Long ago.', NOW - 61 * 24 * HOUR)] });
  assert.deepEqual(old.recent, []);
  const lots = activity({
    ...base,
    isms: Array.from({ length: MAX_RECENT + 5 }, (_, n) => ism(`i${n}`, 'ned', 'joe', `Quote ${n}`, NOW - (n + 1) * HOUR)),
  });
  assert.equal(lots.recent.length, MAX_RECENT);
  assert.equal(lots.recent[0].key, 'added:i0');
});

test('unread: what waits for an answer, and what happened since you last looked', () => {
  const result = activity({
    ...base,
    friendships: [{ otherId: 'ann', status: 'pending', incoming: true, createdAt: NOW - 100 * HOUR }],
    comments: [comment('c1', 'bob', { ismId: 'mine' }, 'So true.', NOW - HOUR)],
  });
  assert.equal(unreadCount(result, NOW - 10 * HOUR), 3);
  assert.equal(unreadCount(result, NOW - 2 * HOUR), 2);
  assert.equal(unreadCount(result, NOW), 1);
});

test('someone whose name you can’t see is “Someone”', () => {
  const { recent } = activity({ ...base, nameOf: () => '' });
  assert.deepEqual(recent.map((i) => i.text), ['Someone added a quote about Joe Lee']);
});
