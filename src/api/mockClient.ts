import type {
  Account,
  AuthSession,
  CreateStatusPayload,
  InstanceInfo,
  MediaAttachment,
  Notification,
  PageResult,
  Relationship,
  SearchResults,
  Status,
  StatusContext,
  StatusTag,
  UpdateProfilePayload,
  WebPushSubscription,
  WebPushSubscriptionInput,
} from '../types/mastodon';
import { rankSimilarHashtags } from '../utils/hashtags';
import type { FediverseClient } from './client';

function makeAvatar(initials: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Inter,system-ui,sans-serif" font-size="46" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeBanner(c1: string, c2: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300" viewBox="0 0 900 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="900" height="300" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

function makeDemoTag(name: string, uses: number, accounts: number): StatusTag {
  return {
    name,
    url: `https://gts.demo.local/tags/${encodeURIComponent(name.toLowerCase())}`,
    history: [
      {
        day: String(Math.floor(Date.now() / 1000)),
        uses: String(uses),
        accounts: String(accounts),
      },
    ],
  };
}

const INITIAL_DEMO_HASHTAGS: StatusTag[] = [
  makeDemoTag('GoToSocial', 148, 62),
  makeDemoTag('Fediverse', 420, 195),
  makeDemoTag('OpenSource', 310, 140),
  makeDemoTag('SelfHosted', 185, 84),
  makeDemoTag('ActivityPub', 124, 53),
  makeDemoTag('Mastodon', 290, 130),
  makeDemoTag('TypeScript', 215, 92),
  makeDemoTag('React', 176, 78),
  makeDemoTag('Linux', 264, 118),
  makeDemoTag('Datenschutz', 132, 61),
  makeDemoTag('Frankfurt', 94, 41),
  makeDemoTag('Hessen', 68, 29),
  makeDemoTag('WebDev', 154, 70),
  makeDemoTag('DevOps', 112, 48),
  makeDemoTag('HomeLab', 139, 57),
];

const DEMO_ME: Account = {
  id: 'me-1',
  username: 'ralf',
  acct: 'ralf',
  display_name: 'Ralf (Demo)',
  locked: false,
  created_at: '2024-03-10T12:00:00.000Z',
  note: '<p>Entwickle <strong>nit-x</strong> — des is halt nit X. Self-hosted auf GoToSocial.</p>',
  source: {
    note: 'Entwickle nit-x — des is halt nit X. Self-hosted auf GoToSocial.',
  },
  url: 'https://gts.demo.local/@ralf',
  avatar: makeAvatar('RA', '#1D9BF0'),
  header: makeBanner('#0F2027', '#203A43'),
  followers_count: 142,
  following_count: 68,
  statuses_count: 319,
};

const DEMO_ACCOUNTS: Account[] = [
  DEMO_ME,
  {
    id: 'acc-2',
    username: 'gotosocial',
    acct: 'gotosocial@superseriousbusiness.org',
    display_name: 'GoToSocial',
    locked: false,
    created_at: '2022-01-15T10:00:00.000Z',
    note: '<p>Fast, fun, ActivityPub server, powered by Go. Lightweight Fediverse social network server.</p>',
    url: 'https://superseriousbusiness.org/@gotosocial',
    avatar: makeAvatar('GTS', '#00BA7C'),
    header: makeBanner('#0B3B2E', '#134E4A'),
    followers_count: 18420,
    following_count: 42,
    statuses_count: 912,
  },
  {
    id: 'acc-3',
    username: 'lena_dev',
    acct: 'lena_dev@chaos.social',
    display_name: 'Lena Weber',
    locked: false,
    created_at: '2023-05-20T08:30:00.000Z',
    note: '<p>Frontend-Architektur, React, TypeScript &amp; offene Protokolle. ☕️ Frankfurt am Main.</p>',
    url: 'https://chaos.social/@lena_dev',
    avatar: makeAvatar('LW', '#F91880'),
    header: makeBanner('#2C1A29', '#4A1942'),
    followers_count: 1290,
    following_count: 340,
    statuses_count: 2140,
  },
  {
    id: 'acc-4',
    username: 'hessen_tech',
    acct: 'hessen_tech@hessen.social',
    display_name: 'Hessen Tech',
    locked: false,
    created_at: '2023-09-02T14:00:00.000Z',
    note: '<p>Open Source, Linux &amp; Fediverse aus dem Rhein-Main-Gebiet. Gude!</p>',
    url: 'https://hessen.social/@hessen_tech',
    avatar: makeAvatar('HT', '#E67E22'),
    header: makeBanner('#2E1F0F', '#5C3A16'),
    followers_count: 684,
    following_count: 195,
    statuses_count: 540,
  },
  {
    id: 'acc-5',
    username: 'fediverse_news',
    acct: 'fediverse_news@mastodon.social',
    display_name: 'Fediverse Weekly',
    locked: false,
    created_at: '2022-11-01T10:00:00.000Z',
    note: '<p>Kuratierte Updates zu Mastodon, GoToSocial, Pixelfed &amp; ActivityPub Clients.</p>',
    url: 'https://mastodon.social/@fediverse_news',
    avatar: makeAvatar('FW', '#3B82F6'),
    header: makeBanner('#10203D', '#1E3A5F'),
    followers_count: 9430,
    following_count: 120,
    statuses_count: 1580,
  },
];

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

const INITIAL_STATUSES: Status[] = [
  {
    id: 'st-105',
    created_at: minsAgo(6),
    in_reply_to_id: null,
    in_reply_to_account_id: null,
    sensitive: false,
    spoiler_text: '',
    visibility: 'public',
    uri: 'https://chaos.social/@lena_dev/105',
    url: 'https://chaos.social/@lena_dev/105',
    replies_count: 2,
    reblogs_count: 5,
    favourites_count: 18,
    favourited: false,
    reblogged: false,
    content:
      '<p>Endlich ein schlankes, schnelles Frontend für <a href="https://gotosocial.org">#GoToSocial</a> im klaren X-Layout — ohne Algorithmus-Lärm, einfach chronologische Timeline und volle Kontrolle über den eigenen Server. 🚀</p>',
    reblog: null,
    account: DEMO_ACCOUNTS[2],
    media_attachments: [],
    mentions: [],
    tags: [{ name: 'GoToSocial', url: 'https://chaos.social/tags/gotosocial' }],
  },
  {
    id: 'st-104',
    created_at: minsAgo(28),
    in_reply_to_id: null,
    in_reply_to_account_id: null,
    sensitive: false,
    spoiler_text: '',
    visibility: 'public',
    uri: 'https://hessen.social/@hessen_tech/104',
    url: 'https://hessen.social/@hessen_tech/104',
    replies_count: 1,
    reblogs_count: 12,
    favourites_count: 34,
    favourited: true,
    reblogged: false,
    content: '',
    reblog: {
      id: 'st-104-orig',
      created_at: minsAgo(45),
      in_reply_to_id: null,
      in_reply_to_account_id: null,
      sensitive: false,
      spoiler_text: '',
      visibility: 'public',
      uri: 'https://superseriousbusiness.org/@gotosocial/104',
      url: 'https://superseriousbusiness.org/@gotosocial/104',
      replies_count: 7,
      reblogs_count: 48,
      favourites_count: 129,
      favourited: true,
      reblogged: false,
      content:
        '<p>GoToSocial läuft problemlos auf einem 5€ VPS mit SQLite und bietet volle Mastodon Client API Kompatibilität inkl. OAuth2 + PKCE. Perfekt für eigene Single-User- oder Familien-Instanzen! 🦥</p>',
      reblog: null,
      account: DEMO_ACCOUNTS[1],
      media_attachments: [],
    },
    account: DEMO_ACCOUNTS[3],
    media_attachments: [],
  },
  {
    id: 'st-103',
    created_at: minsAgo(95),
    in_reply_to_id: null,
    in_reply_to_account_id: null,
    sensitive: false,
    spoiler_text: '',
    visibility: 'public',
    uri: 'https://gts.demo.local/@ralf/103',
    url: 'https://gts.demo.local/@ralf/103',
    replies_count: 1,
    reblogs_count: 2,
    favourites_count: 9,
    favourited: false,
    reblogged: false,
    content:
      '<p>Gude Fediverse! Teste gerade das neue MVP von <strong>nit-x</strong> gegen meine lokale GoToSocial-Instanz. OAuth2, Home-Timeline, Notifications, Suche, Follow/Unfollow, Likes &amp; Boosts laufen alle sauber. „Des is halt nit X!“</p>',
    reblog: null,
    account: DEMO_ME,
    media_attachments: [],
  },
  {
    id: 'st-102',
    created_at: minsAgo(190),
    in_reply_to_id: null,
    in_reply_to_account_id: null,
    sensitive: true,
    spoiler_text: 'Tipp für GoToSocial + lokale Entwicklung',
    visibility: 'public',
    uri: 'https://mastodon.social/@fediverse_news/102',
    url: 'https://mastodon.social/@fediverse_news/102',
    replies_count: 3,
    reblogs_count: 14,
    favourites_count: 41,
    favourited: false,
    reblogged: false,
    content:
      '<p>Wenn du einen SPA-Client gegen GoToSocial testest, achte darauf, dass <code>POST /oauth/token</code> als <code>application/x-www-form-urlencoded</code> gesendet wird — genau so verlangt es fosite.</p>',
    reblog: null,
    account: DEMO_ACCOUNTS[4],
    media_attachments: [],
  },
];

const INITIAL_REPLIES: Record<string, Status[]> = {
  'st-105': [
    {
      id: 'st-105-r1',
      created_at: minsAgo(3),
      in_reply_to_id: 'st-105',
      in_reply_to_account_id: 'acc-3',
      sensitive: false,
      spoiler_text: '',
      visibility: 'public',
      uri: 'https://hessen.social/@hessen_tech/105-r1',
      url: 'https://hessen.social/@hessen_tech/105-r1',
      replies_count: 0,
      reblogs_count: 0,
      favourites_count: 4,
      favourited: false,
      reblogged: false,
      content: '<p>@lena_dev Stimme voll zu! Gerade die vertraute 3-Spalten-Navigation macht den Umstieg super angenehm.</p>',
      reblog: null,
      account: DEMO_ACCOUNTS[3],
      media_attachments: [],
    },
  ],
};

export function createDemoSession(): AuthSession {
  return {
    instanceUrl: 'https://gts.demo.local',
    accessToken: 'demo-token',
    clientId: 'demo-client',
    clientSecret: 'demo-secret',
    account: DEMO_ME,
    isDemo: true,
  };
}

export class DemoClient implements FediverseClient {
  readonly instanceUrl = 'https://gts.demo.local';
  readonly isDemo = true;

  private accounts: Account[] = structuredClone(DEMO_ACCOUNTS);
  private statuses: Status[] = structuredClone(INITIAL_STATUSES);
  private replies: Record<string, Status[]> = structuredClone(INITIAL_REPLIES);
  private followingSet = new Set<string>(['acc-2', 'acc-3', 'acc-4']);
  private notifyingSet = new Set<string>(['acc-3']);
  private hashtags: StatusTag[] = structuredClone(INITIAL_DEMO_HASHTAGS);
  private notifications: Notification[] = [
    {
      id: 'notif-1',
      type: 'mention',
      created_at: minsAgo(12),
      account: DEMO_ACCOUNTS[2],
      status: {
        id: 'st-mention-1',
        created_at: minsAgo(12),
        in_reply_to_id: 'st-103',
        in_reply_to_account_id: 'me-1',
        sensitive: false,
        spoiler_text: '',
        visibility: 'public',
        uri: 'https://chaos.social/@lena_dev/m1',
        replies_count: 0,
        reblogs_count: 0,
        favourites_count: 3,
        favourited: false,
        reblogged: false,
        content: '<p>@ralf Sieht richtig stark aus! Probier mal den Thread-View und die Account-Suche rechts aus.</p>',
        reblog: null,
        account: DEMO_ACCOUNTS[2],
        media_attachments: [],
      },
    },
    {
      id: 'notif-2',
      type: 'favourite',
      created_at: minsAgo(35),
      account: DEMO_ACCOUNTS[3],
      status: INITIAL_STATUSES[2],
    },
    {
      id: 'notif-3',
      type: 'reblog',
      created_at: minsAgo(52),
      account: DEMO_ACCOUNTS[1],
      status: INITIAL_STATUSES[2],
    },
    {
      id: 'notif-4',
      type: 'follow',
      created_at: minsAgo(120),
      account: DEMO_ACCOUNTS[4],
      status: null,
    },
  ];

  private uploadedMedia = new Map<string, MediaAttachment>();
  private bookmarkedIds: string[] = [];

  private findStatusById(id: string): Status | undefined {
    for (const s of this.statuses) {
      if (s.id === id) return s;
      if (s.reblog && s.reblog.id === id) return s.reblog;
    }
    for (const list of Object.values(this.replies)) {
      const found = list.find((s) => s.id === id);
      if (found) return found;
    }
    for (const n of this.notifications) {
      if (n.status && n.status.id === id) return n.status;
    }
    return undefined;
  }

  async verifyCredentials(): Promise<Account> {
    return structuredClone(this.accounts[0]);
  }

  async updateCredentials(payload: UpdateProfilePayload): Promise<Account> {
    const me = this.accounts[0];
    if (payload.display_name !== undefined) {
      me.display_name = payload.display_name.trim();
    }
    if (payload.note !== undefined) {
      const rawNote = payload.note.trim();
      const escaped = rawNote
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
      me.note = rawNote ? `<p>${escaped}</p>` : '';
      me.source = { ...(me.source || {}), note: rawNote };
    }
    if (payload.locked !== undefined) {
      me.locked = payload.locked;
    }
    if (payload.avatar instanceof File) {
      me.avatar = await fileToDataUrl(payload.avatar);
    }
    if (payload.header instanceof File) {
      me.header = await fileToDataUrl(payload.header);
    }

    // Keep author snapshot in sync on existing statuses
    for (const st of this.statuses) {
      if (st.account.id === me.id) {
        st.account = structuredClone(me);
      }
      if (st.reblog && st.reblog.account.id === me.id) {
        st.reblog.account = structuredClone(me);
      }
    }

    return structuredClone(me);
  }

  async getInstanceInfo(): Promise<InstanceInfo> {
    return {
      domain: 'gts.demo.local',
      title: 'GoToSocial Demo',
      description: 'Lokaler Demo-Modus zum Testen aller nit-x Funktionen',
      version: '0.18.0-demo (GoToSocial)',
      maxCharacters: 500,
    };
  }

  async getHomeTimeline(
    maxId?: string,
    _limit?: number,
    sinceId?: string,
  ): Promise<PageResult<Status>> {
    if (maxId || sinceId) return { items: [], nextMaxId: null };
    return { items: structuredClone(this.statuses), nextMaxId: null };
  }

  async getNotifications(
    maxId?: string,
    types?: string[],
    _limit?: number,
    sinceId?: string,
  ): Promise<PageResult<Notification>> {
    if (maxId || sinceId) return { items: [], nextMaxId: null };
    let list = this.notifications;
    if (types && types.length > 0) {
      list = list.filter((n) => types.includes(n.type));
    }
    return { items: structuredClone(list), nextMaxId: null };
  }

  getPushSubscription(): Promise<WebPushSubscription | null> {
    return Promise.resolve(null);
  }

  subscribeToPush(_subscription: WebPushSubscriptionInput): Promise<WebPushSubscription> {
    return Promise.reject(new Error('Push-Benachrichtigungen sind im Demo-Modus nicht verfügbar.'));
  }

  unsubscribeFromPush(): Promise<void> {
    return Promise.resolve();
  }

  async search(
    query: string,
    type?: 'accounts' | 'statuses' | 'hashtags',
    _resolve?: boolean,
    limit = 20,
  ): Promise<SearchResults> {
    const q = query.trim().toLowerCase().replace(/^[@#]/, '');
    const accounts =
      type && type !== 'accounts'
        ? []
        : this.accounts.filter(
            (a) =>
              a.username.toLowerCase().includes(q) ||
              a.acct.toLowerCase().includes(q) ||
              a.display_name.toLowerCase().includes(q),
          );
    const statuses =
      type && type !== 'statuses'
        ? []
        : this.statuses.filter((s) => {
            const target = s.reblog || s;
            return (
              target.content.toLowerCase().includes(q) ||
              target.account.display_name.toLowerCase().includes(q)
            );
          });
    const hashtags =
      type && type !== 'hashtags'
        ? []
        : rankSimilarHashtags(q, this.hashtags, limit).map((item) => item.tag);

    return {
      accounts: structuredClone(accounts),
      statuses: structuredClone(statuses),
      hashtags: structuredClone(hashtags),
    };
  }

  async searchHashtags(query: string, limit = 10): Promise<StatusTag[]> {
    const cleaned = query.trim().replace(/^#/, '');
    if (!cleaned) return [];
    const ranked = rankSimilarHashtags(cleaned, this.hashtags, limit);
    return structuredClone(ranked.map((item) => item.tag));
  }

  async getAccount(id: string): Promise<Account> {
    const found = this.accounts.find((a) => a.id === id);
    if (!found) throw new Error('Account nicht gefunden');
    return structuredClone(found);
  }

  async getAccountStatuses(id: string): Promise<PageResult<Status>> {
    const items = this.statuses.filter(
      (s) => s.account.id === id || (s.reblog && s.reblog.account.id === id),
    );
    return { items: structuredClone(items), nextMaxId: null };
  }

  async getAccountFollowing(id: string): Promise<PageResult<Account>> {
    let ids: string[];
    if (id === 'me-1') {
      ids = Array.from(this.followingSet);
    } else if (id === 'acc-2') {
      ids = ['acc-3', 'acc-5'];
    } else if (id === 'acc-3') {
      ids = ['me-1', 'acc-2', 'acc-4', 'acc-5'];
    } else if (id === 'acc-4') {
      ids = ['me-1', 'acc-2', 'acc-3'];
    } else {
      ids = ['acc-2', 'acc-3', 'acc-4'];
    }
    const items = ids
      .map((accId) => this.accounts.find((a) => a.id === accId))
      .filter((a): a is Account => Boolean(a));
    return { items: structuredClone(items), nextMaxId: null };
  }

  async getAccountFollowers(id: string): Promise<PageResult<Account>> {
    let ids: string[];
    if (id === 'me-1') {
      ids = ['acc-3', 'acc-4', 'acc-5'];
    } else if (id === 'acc-2') {
      ids = ['me-1', 'acc-3', 'acc-4', 'acc-5'];
    } else if (id === 'acc-3') {
      ids = ['me-1', 'acc-2', 'acc-4'];
    } else if (id === 'acc-4') {
      ids = ['me-1', 'acc-3', 'acc-5'];
    } else {
      ids = ['acc-2', 'acc-3'];
    }
    const items = ids
      .map((accId) => this.accounts.find((a) => a.id === accId))
      .filter((a): a is Account => Boolean(a));
    return { items: structuredClone(items), nextMaxId: null };
  }

  async getRelationships(ids: string[]): Promise<Relationship[]> {
    return ids.map((id) => ({
      id,
      following: this.followingSet.has(id),
      notifying: this.followingSet.has(id) && this.notifyingSet.has(id),
      followed_by: id === 'acc-3' || id === 'acc-4' || id === 'acc-5',
      blocking: false,
      muting: false,
      requested: false,
    }));
  }

  async followAccount(id: string): Promise<Relationship> {
    if (!this.followingSet.has(id)) {
      this.followingSet.add(id);
      const target = this.accounts.find((a) => a.id === id);
      if (target) target.followers_count += 1;
      this.accounts[0].following_count += 1;
    }
    return (await this.getRelationships([id]))[0];
  }

  async unfollowAccount(id: string): Promise<Relationship> {
    if (this.followingSet.has(id)) {
      this.followingSet.delete(id);
      this.notifyingSet.delete(id);
      const target = this.accounts.find((a) => a.id === id);
      if (target) target.followers_count = Math.max(0, target.followers_count - 1);
      this.accounts[0].following_count = Math.max(0, this.accounts[0].following_count - 1);
    }
    return (await this.getRelationships([id]))[0];
  }

  async setAccountNotify(id: string, notify: boolean): Promise<Relationship> {
    if (!this.followingSet.has(id)) {
      throw new Error('Du musst diesem Account zuerst folgen.');
    }
    if (notify) {
      this.notifyingSet.add(id);
    } else {
      this.notifyingSet.delete(id);
    }
    return (await this.getRelationships([id]))[0];
  }

  async uploadMedia(file: File, description?: string): Promise<MediaAttachment> {
    const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let type: MediaAttachment['type'] = 'image';
    if (file.type.startsWith('video/')) {
      type = 'video';
    } else if (file.type.startsWith('audio/')) {
      type = 'audio';
    }

    const url = type === 'image' ? await fileToDataUrl(file) : URL.createObjectURL(file);
    const attachment: MediaAttachment = {
      id,
      type,
      url,
      preview_url: type === 'image' ? url : null,
      description: description?.trim() || null,
    };
    this.uploadedMedia.set(id, attachment);
    return structuredClone(attachment);
  }

  async createStatus(payload: CreateStatusPayload): Promise<Status> {
    const escaped = payload.status
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br />');

    const extractedTags: StatusTag[] = [];
    const hashtagMatches = payload.status.matchAll(/(?:^|[\s([{"'„‚])#([\p{L}\p{N}_-]+)/gu);
    for (const match of hashtagMatches) {
      const tagName = match[1];
      if (!tagName) continue;
      const existing = this.hashtags.find(
        (t) => t.name.toLowerCase() === tagName.toLowerCase(),
      );
      if (existing) {
        if (existing.history?.[0]) {
          existing.history[0].uses = String((Number.parseInt(existing.history[0].uses, 10) || 0) + 1);
        }
        extractedTags.push(structuredClone(existing));
      } else {
        const createdTag = makeDemoTag(tagName, 1, 1);
        this.hashtags.push(createdTag);
        extractedTags.push(structuredClone(createdTag));
      }
    }

    const attachments: MediaAttachment[] = [];
    if (payload.media_ids && payload.media_ids.length > 0) {
      for (const mediaId of payload.media_ids) {
        const found = this.uploadedMedia.get(mediaId);
        if (found) {
          attachments.push(structuredClone(found));
        }
      }
    }

    const newStatus: Status = {
      id: `st-${Date.now()}`,
      created_at: new Date().toISOString(),
      in_reply_to_id: payload.in_reply_to_id || null,
      in_reply_to_account_id: null,
      sensitive: Boolean(payload.sensitive || payload.spoiler_text),
      spoiler_text: payload.spoiler_text || '',
      visibility: payload.visibility || 'public',
      uri: `https://gts.demo.local/@ralf/${Date.now()}`,
      url: `https://gts.demo.local/@ralf/${Date.now()}`,
      replies_count: 0,
      reblogs_count: 0,
      favourites_count: 0,
      favourited: false,
      reblogged: false,
      content: escaped ? `<p>${escaped}</p>` : '',
      reblog: null,
      account: structuredClone(this.accounts[0]),
      media_attachments: attachments,
      tags: extractedTags,
    };

    if (payload.in_reply_to_id) {
      const parent = this.findStatusById(payload.in_reply_to_id);
      if (parent) {
        parent.replies_count += 1;
      }
      if (!this.replies[payload.in_reply_to_id]) {
        this.replies[payload.in_reply_to_id] = [];
      }
      this.replies[payload.in_reply_to_id].push(newStatus);
    } else {
      this.statuses.unshift(newStatus);
    }
    this.accounts[0].statuses_count += 1;
    return structuredClone(newStatus);
  }

  async favouriteStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    if (!target.favourited) {
      target.favourited = true;
      target.favourites_count += 1;
    }
    return structuredClone(target);
  }

  async unfavouriteStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    if (target.favourited) {
      target.favourited = false;
      target.favourites_count = Math.max(0, target.favourites_count - 1);
    }
    return structuredClone(target);
  }

  async reblogStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    if (!target.reblogged) {
      target.reblogged = true;
      target.reblogs_count += 1;
    }
    return structuredClone(target);
  }

  async unreblogStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    if (target.reblogged) {
      target.reblogged = false;
      target.reblogs_count = Math.max(0, target.reblogs_count - 1);
    }
    return structuredClone(target);
  }

  async bookmarkStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    target.bookmarked = true;
    this.bookmarkedIds = [id, ...this.bookmarkedIds.filter((item) => item !== id)];
    return structuredClone(target);
  }

  async unbookmarkStatus(id: string): Promise<Status> {
    const target = this.findStatusById(id);
    if (!target) throw new Error('Beitrag nicht gefunden');
    target.bookmarked = false;
    this.bookmarkedIds = this.bookmarkedIds.filter((item) => item !== id);
    return structuredClone(target);
  }

  async getBookmarks(maxId?: string, limit = 20): Promise<PageResult<Status>> {
    const allBookmarked: Status[] = [];
    for (const id of this.bookmarkedIds) {
      const found = this.findStatusById(id);
      if (found && found.bookmarked) {
        allBookmarked.push(structuredClone(found));
      }
    }

    let startIndex = 0;
    if (maxId) {
      const idx = allBookmarked.findIndex((s) => s.id === maxId);
      if (idx >= 0) {
        startIndex = idx + 1;
      }
    }

    const slice = allBookmarked.slice(startIndex, startIndex + limit);
    const hasMore = startIndex + limit < allBookmarked.length;
    return {
      items: slice,
      nextMaxId: hasMore && slice.length > 0 ? slice[slice.length - 1].id : null,
    };
  }

  async getStatus(id: string): Promise<Status> {
    const found = this.findStatusById(id);
    if (!found) throw new Error('Beitrag nicht gefunden');
    return structuredClone(found);
  }

  async getStatusContext(id: string): Promise<StatusContext> {
    const descendants = this.replies[id] || [];
    return {
      ancestors: [],
      descendants: structuredClone(descendants),
    };
  }

  async deleteStatus(id: string): Promise<void> {
    this.statuses = this.statuses.filter((s) => s.id !== id);
    this.bookmarkedIds = this.bookmarkedIds.filter((item) => item !== id);
    for (const key of Object.keys(this.replies)) {
      this.replies[key] = this.replies[key].filter((s) => s.id !== id);
    }
  }
}
