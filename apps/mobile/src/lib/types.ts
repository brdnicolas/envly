import type { WishOption } from '@/lib/wish-options';

export type User = {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  slug: string | null;
  description?: string | null;
  birthday?: Birthday | null;
  /** Show the one-time "when is your birthday?" prompt. */
  askBirthday?: boolean;
  /** New account: show the welcome tour once. */
  showOnboarding?: boolean;
};

/** Day + month only (no year, for privacy). */
export type Birthday = { day: number; month: number };

export type CollectionSummary = {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  isPublic: boolean;
  /** Owner and editors see which wishes are reserved (never by whom). */
  showReserved?: boolean;
  /** Owner only: secret link of a private list (null = not shared by link). */
  shareKey?: string | null;
  /** Occasion date (ISO), shown as a countdown. */
  eventDate?: string | null;
  _count: { wishes: number };
  wishes: { imageUrl: string | null }[];
  role?: 'owner' | 'collaborator';
};

export type FriendCollection = CollectionSummary & {
  owner: { id: string; name: string | null; image: string | null; slug: string | null };
};

export type Wish = {
  id: string;
  url: string | null;
  title: string;
  description: string | null;
  imageUrl: string | null;
  /** Photo size in pixels (null for old wishes): lets cards reserve the photo's space before it loads. */
  imageWidth?: number | null;
  imageHeight?: number | null;
  price: number | null;
  /** Gift details (size, colour…): see lib/wish-options.ts. */
  options?: WishOption[] | null;
  isPriority: boolean;
  /** Owner marked the gift as received ("Déjà offert" for friends). */
  receivedAt?: string | null;
  collectionId: string;
  creator?: { id: string; name: string | null } | null;
  /** Only sent to viewers (friends), never to the owner. */
  reservation?: { reservedBy: string } | null;
  /** Owner / editors, on lists with `showReserved` only: someone offers it (never who). */
  reserved?: boolean;
  /** Friends only: a running group gift ("cadeau commun") on this wish. */
  pool?: PoolSummary | null;
};

/** What a friend sees of a group gift on the list (see the API's lib/gift-pool.ts poolSummary). */
export type PoolSummary = {
  organizer: { name: string | null; image: string | null };
  collected: number;
  target: number | null;
  participants: number;
  closed: boolean;
  mine: 'organizer' | 'participant' | null;
};

export type CollectionDetail = Omit<CollectionSummary, 'wishes' | 'role'> & {
  user: { id: string; name: string | null; image: string | null; slug?: string | null };
  wishes: Wish[];
  role: 'owner' | 'collaborator' | 'viewer';
  /** People the list is shared with (accepted). */
  collaborators?: { id: string; userId: string; role: ShareRole; user: Person }[];
};

/** EDITOR adds wishes too; VIEWER only sees the list (private ones included) and can reserve. */
export type ShareRole = 'EDITOR' | 'VIEWER';

export type Collaborator = {
  id: string;
  userId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  role: ShareRole;
  user: Person & { slug?: string | null };
};

export type ScrapeResult = {
  title: string;
  description: string;
  imageUrl: string;
  images: string[];
  price: number | null;
  currency: string | null;
  /** The variant the link points to (size, colour…), when the shop says so. */
  options?: WishOption[];
};

export type Person = { id: string; name: string | null; image: string | null };

export type Santa = {
  id: string;
  name: string;
  budget: number | null;
  date: string | null;
  status: 'OPEN' | 'DRAWN';
  inviteCode: string;
  isOrganizer: boolean;
  organizer: Person;
  /** Organizer only: pairs of user ids who must not draw each other. */
  exclusions: [string, string][];
  me: { status: 'INVITED' | 'JOINED'; collection: { id: string; name: string } | null } | null;
  members: (Person & { status: 'INVITED' | 'JOINED'; hasList: boolean })[];
  /** Only ever my own pairing. */
  assignment: { user: Person; collection: { id: string; name: string } | null } | null;
};

/** A wish from any of my lists (import picker). */
export type MyWish = {
  id: string;
  title: string;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  isPriority: boolean;
  collectionId: string;
  collection: { name: string };
};

/** Someone I follow, as shown on the "Amis" screen. */
export type Friend = {
  id: string;
  name: string | null;
  image: string | null;
  slug: string | null;
  listCount: number;
  wishCount: number;
  lastAddedAt: string | null;
  /** Added something to a public list in the last 7 days. */
  hasNew: boolean;
};

/** A wish recently added by a friend (public lists only). */
export type FeedWish = {
  id: string;
  title: string;
  url: string | null;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  price: number | null;
  createdAt: string;
  collection: { id: string; name: string };
  owner: { id: string; name: string | null; image: string | null };
};

/** A friend's birthday or a dated public list coming up. */
export type UpcomingEvent = {
  kind: 'birthday' | 'event';
  date: string;
  days: number;
  user: { id: string; name: string | null; image: string | null };
  collection: { id: string; name: string } | null;
};

export type NewList = {
  id: string;
  name: string;
  createdAt: string;
  _count: { wishes: number };
  wishes: { imageUrl: string | null }[];
  owner: { id: string; name: string | null; image: string | null };
};

export type FriendsHome = { people: Friend[]; feed: FeedWish[]; upcoming?: UpcomingEvent[]; newLists?: NewList[] };

/** Gift idea from the "Découvrir" feed: anonymous, no list nor owner. */
export type DiscoverItem = {
  id: string;
  title: string;
  url: string | null;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  price: number | null;
  popularity: number;
};
export type DiscoverFeed = { budgets: { key: string; label: string }[]; items: DiscoverItem[] };

export type PublicProfile = {
  id: string;
  name: string | null;
  image: string | null;
  slug: string | null;
  description: string | null;
  birthday?: Birthday | null;
  isMe: boolean;
  /** I blocked this user: their lists are hidden. */
  isBlocked?: boolean;
  isFollowing: boolean;
  followsMe: boolean;
  followersCount: number;
  followingCount: number;
  wishCount: number;
  collections: CollectionSummary[];
};

export type UserSearchResult = { id: string; name: string | null; image: string | null; slug: string | null; isFollowing: boolean };

export type BlockedUser = { id: string; name: string | null; image: string | null };

/** One anonymous Secret Santa message: no author, only whether I wrote it. */
export type SantaMessage = { id: string; body: string; createdAt: string; mine: boolean };
export type SantaThreads = { recipient: SantaMessage[]; santa: SantaMessage[] };

/** In-app notification (same list as the website's bell). */
export type AppNotification = {
  id: string;
  type: 'NEW_FOLLOWER' | 'COLLABORATION_INVITE' | 'THANKS' | (string & {});
  data: {
    collectionId?: string;
    collectionName?: string;
    invitedByName?: string;
    collaboratorId?: string;
    added?: boolean;
    role?: 'EDITOR' | 'VIEWER';
    followerName?: string;
    fromName?: string;
    wishTitle?: string;
    message?: string;
  };
  read: boolean;
  createdAt: string;
  /** Who it's about, with their current name and photo. */
  actor: { id: string; name: string | null; image: string | null; slug: string | null } | null;
  /** I already follow the actor. */
  following: boolean;
  /** Old-style invitation still waiting for an answer. */
  pending: boolean;
};

/** "Découvrir" feed: friends' wishes (named, tap → their list) mixed with anonymous gift ideas. */
export type FeedItem = (FeedWish & { kind: 'friend' }) | (DiscoverItem & { kind: 'idea' });
export type MixedFeed = { budgets: { key: string; label: string }[]; hasFriends: boolean; items: FeedItem[] };
