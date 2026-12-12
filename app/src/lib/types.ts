/** Who can see a loved one's memories: only you, your friends too, one of your groups, or everyone. */
export type Visibility = 'private' | 'friends' | 'group' | 'public';

/** Whose words to draw from: only your own loved ones, your friends' too, or everything shared with you. */
export type Scope = 'mine' | 'friends' | 'everyone';

/**
 * Whether others may see something shared. Words that might be hurtful wait for a reviewer ('pending');
 * a reviewer either allows them ('approved') or hides them from everyone but their owner ('removed').
 */
export type ReviewStatus = 'ok' | 'pending' | 'approved' | 'removed';

export interface LovedOne {
  id: string;
  ownerId: string;
  name: string;
  relationship: string;
  /** Free-form, e.g. "1941 – 2019". */
  years?: string;
  about?: string;
  /** Where the profile photo is kept in storage. */
  photoPath?: string;
  /** A link the app can show the photo from (fetched for photoPath, or bundled for examples). */
  photoUri?: string;
  obituary?: string;
  /**
   * Public loved ones (and their isms) are visible to every user of the app; friends-only ones to the owner's
   * friends; group ones to the members of `groupId`.
   */
  visibility: Visibility;
  /** The group they're shared with, when `visibility` is 'group'. */
  groupId?: string;
  /**
   * Whether the people who can see them may add their own quotes and stories (missing means yes).
   * The owner can always remove what others added.
   */
  allowContributions?: boolean;
  /**
   * Whether people who knew them can find them by name and ask to see their page (missing means no).
   * Whoever added them decides who gets in.
   */
  allowRequests?: boolean;
  /** The viewer asked to see their page, and was let in. */
  letIn?: boolean;
  /** Your own loved ones only: someone asked to see their page, and you let them in. */
  othersLetIn?: boolean;
  /** Missing for the bundled examples, which are always fine. */
  reviewStatus?: ReviewStatus;
  createdAt: number;
  /**
   * Seen only through quotes and stories shared with you, not shared with you themselves: just whose
   * they are (name, relationship, years and photo). You can't see the rest of their page, add to it, or
   * comment on it.
   */
  limited?: boolean;
}

/** A short saying in their words, or a longer story about them. */
export type EntryKind = 'quote' | 'story';

/** Which kinds of entries to show. */
export type KindFilter = 'all' | EntryKind;

export interface Ism {
  id: string;
  kind: EntryKind;
  ownerId: string;
  lovedOneId: string;
  /** Stories only: a short title, e.g. "The summer we drove to Memphis". */
  title?: string;
  /** For a quote, the words as they used to say it; for a story, the story itself. */
  text: string;
  /** Quotes only: when or why they'd say it. */
  context?: string;
  topics: string[];
  /** Only whoever added it can see it ('private' sharing); what older versions of the app know. */
  keepPrivate?: boolean;
  /**
   * Who can see it, when that's not the same people as its loved one (missing means the same): just
   * whoever added it, their friends, the groups in `groupIds`, or everyone.
   */
  visibility?: Visibility;
  /** The groups it's shared with, when `visibility` is 'group'. */
  groupIds?: string[];
  /** A picture with it: where it's stored, a link the app can show it from, and its size in pixels. */
  picturePath?: string;
  pictureUri?: string;
  pictureWidth?: number;
  pictureHeight?: number;
  reviewStatus?: ReviewStatus;
  createdAt: number;
}

/** The fields a person fills in for a loved one. */
export type LovedOneInput = Omit<
  LovedOne,
  'id' | 'ownerId' | 'createdAt' | 'photoPath' | 'photoUri' | 'reviewStatus' | 'letIn' | 'othersLetIn' | 'limited'
>;
/** The fields a person fills in for a quote or story. */
/** A picture saved for a quote or story: where it's stored, and its size in pixels. */
export interface SavedPicture {
  path: string;
  width: number;
  height: number;
}

export type IsmInput = Omit<
  Ism,
  'id' | 'ownerId' | 'createdAt' | 'reviewStatus' | 'picturePath' | 'pictureUri' | 'pictureWidth' | 'pictureHeight'
>;

export interface Settings {
  displayName: string;
  defaultScope: Scope;
}

/** The name other people see, and their photo. */
export interface Profile {
  id: string;
  displayName: string;
  /** Where their photo is kept in storage, and a link the app can show it from. */
  photoPath?: string;
  photoUri?: string;
  /** Your own profile only: whether others can find you by name or in their contacts. */
  discoverable?: boolean;
  /** Whether anyone may open their profile, not only their friends and the people in their groups. */
  publicProfile?: boolean;
}

/** How you stand with someone: friends, you asked them, they asked you, or neither. */
export type Relationship = 'friends' | 'sent' | 'received' | 'none';

/** Someone found by name or in your contacts. */
export interface PersonResult {
  id: string;
  displayName: string;
  mutualFriends: number;
  relationship: Relationship;
  photoPath?: string;
  photoUri?: string;
}

/** A friend, or a request to be friends that hasn't been answered yet. */
export interface Friendship {
  /** The other person. */
  otherId: string;
  status: 'pending' | 'accepted';
  /** True when they asked you; false when you asked them. */
  incoming: boolean;
  createdAt: number;
  /** When it was accepted. */
  respondedAt?: number;
}

/** What happened when you asked someone to be friends. */
export type FriendRequestResult =
  | { result: 'not_found' | 'self' | 'need_name' | 'too_many' }
  | { result: 'sent' | 'already_sent' | 'already_friends' | 'now_friends'; name: string };

/** A circle of people, like a family, that loved ones can be shared with. */
export interface Group {
  id: string;
  name: string;
  ownerId: string;
  createdAt: number;
}

/** Someone in a group, or invited to it. Members see everyone; people invited only see their own invitation. */
export interface GroupMember {
  groupId: string;
  userId: string;
  status: 'invited' | 'member';
  /** Who sent the invitation. */
  invitedBy?: string;
  createdAt: number;
}

export type CreateGroupResult = { result: 'need_name' | 'bad_name' | 'too_many' } | { result: 'created'; id: string };

/** What happened when you invited someone to a group. */
export type GroupInviteResult =
  | { result: 'not_found' | 'self' | 'need_name' | 'too_many' | 'full' }
  | { result: 'invited' | 'already_invited' | 'already_member'; name: string };

/** A quote or story, or a loved one: the things that can be liked, commented on and reported. */
export type Target = { ismId: string; lovedOneId?: undefined } | { lovedOneId: string; ismId?: undefined };

export interface Like {
  userId: string;
  ismId?: string;
  lovedOneId?: string;
  createdAt?: number;
}

export interface Comment {
  id: string;
  authorId: string;
  ismId?: string;
  lovedOneId?: string;
  body: string;
  /** Only the author sees their own comments that wait for a reviewer or were removed. */
  reviewStatus: ReviewStatus;
  createdAt: number;
}

/** Something shared that's waiting for a reviewer: held for its words, or reported. */
export interface ReviewItem {
  /** 'request': what someone wrote asking to see a loved one's page; `ownerName` is who asked. */
  kind: 'ism' | 'loved_one' | 'comment' | 'request';
  id: string;
  lovedOneId: string;
  lovedOneName: string;
  ownerName: string;
  title?: string;
  body: string;
  context?: string;
  visibility: Visibility;
  reviewStatus: ReviewStatus;
  reportCount: number;
  reasons: string[];
  createdAt: number;
  /** A quote's or story's picture, if it has one: where it's stored, and a link to show it from. */
  picturePath?: string;
  pictureUri?: string;
}

/**
 * Someone asking to see one of your loved ones' pages, saying how they knew them, or someone you let in.
 * Or, when `requesterId` is you, a page you asked to see and were let in to.
 */
export interface AccessRequest {
  id: string;
  lovedOneId: string;
  requesterId: string;
  /** How they knew them, in their words. */
  note: string;
  status: 'pending' | 'allowed';
  createdAt: number;
  /** When they were let in. */
  respondedAt?: number;
}

/**
 * How you stand with a loved one you might ask to see: you can see their page anyway ('shared'), you were
 * let in ('allowed'), you asked ('asked', also after their family said no, which is never told), or not yet.
 */
export type Access = 'shared' | 'allowed' | 'asked' | 'none';

/** A loved one whose family lets people who knew them ask to see their page: only whose they are. */
export interface AskableLovedOne {
  id: string;
  name: string;
  years?: string;
  photoPath?: string;
  photoUri?: string;
  access: Access;
}

/** What happened when you asked to see a loved one's page. */
export type AskResult = { result: Access | 'need_name' | 'need_note' | 'not_found' | 'too_many' };
