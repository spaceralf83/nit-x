export interface CustomEmoji {
  shortcode: string;
  url: string;
  static_url: string;
  visible_in_picker?: boolean;
}

export interface AccountField {
  name: string;
  value: string;
  verified_at?: string | null;
}

export interface AccountSource {
  note?: string;
  fields?: AccountField[];
  privacy?: StatusVisibility;
  sensitive?: boolean;
  language?: string;
}

export interface Account {
  id: string;
  username: string;
  acct: string;
  display_name: string;
  locked: boolean;
  bot?: boolean;
  created_at: string;
  note: string;
  url: string;
  avatar: string;
  avatar_static?: string;
  header: string;
  header_static?: string;
  followers_count: number;
  following_count: number;
  statuses_count: number;
  emojis?: CustomEmoji[];
  fields?: AccountField[];
  source?: AccountSource;
}

export interface MediaAttachment {
  id: string;
  type: 'unknown' | 'image' | 'gifv' | 'video' | 'audio';
  url: string;
  preview_url?: string | null;
  description?: string | null;
  blurhash?: string | null;
  meta?: {
    original?: {
      width?: number;
      height?: number;
      aspect?: number;
    };
  };
}

export interface StatusMention {
  id: string;
  username: string;
  url: string;
  acct: string;
}

export interface StatusTagHistory {
  day: string;
  uses: string;
  accounts: string;
}

export interface StatusTag {
  name: string;
  url: string;
  history?: StatusTagHistory[];
}

export type StatusVisibility = 'public' | 'unlisted' | 'private' | 'direct';

export interface Status {
  id: string;
  created_at: string;
  in_reply_to_id: string | null;
  in_reply_to_account_id: string | null;
  sensitive: boolean;
  spoiler_text: string;
  visibility: StatusVisibility;
  language?: string | null;
  uri: string;
  url?: string | null;
  replies_count: number;
  reblogs_count: number;
  favourites_count: number;
  edited_at?: string | null;
  favourited?: boolean;
  reblogged?: boolean;
  bookmarked?: boolean;
  content: string;
  reblog: Status | null;
  account: Account;
  media_attachments: MediaAttachment[];
  mentions?: StatusMention[];
  tags?: StatusTag[];
  emojis?: CustomEmoji[];
}

export type NotificationType =
  | 'mention'
  | 'status'
  | 'reblog'
  | 'follow'
  | 'follow_request'
  | 'favourite'
  | 'poll'
  | 'update'
  | string;

export interface Notification {
  id: string;
  type: NotificationType;
  created_at: string;
  account: Account;
  status?: Status | null;
}

export interface WebPushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface WebPushSubscription {
  id: string | number;
  endpoint: string;
  standard?: boolean;
  server_key: string;
  alerts?: Record<string, boolean>;
}

export interface Relationship {
  id: string;
  following: boolean;
  showing_reblogs?: boolean;
  notifying?: boolean;
  followed_by: boolean;
  blocking: boolean;
  blocked_by?: boolean;
  muting: boolean;
  requested: boolean;
}

export interface SearchResults {
  accounts: Account[];
  statuses: Status[];
  hashtags: StatusTag[];
}

export interface StatusContext {
  ancestors: Status[];
  descendants: Status[];
}

export interface InstanceInfo {
  domain: string;
  title: string;
  description?: string;
  version?: string;
  maxCharacters: number;
  vapidPublicKey?: string;
}

export interface CreateStatusPayload {
  status: string;
  in_reply_to_id?: string;
  visibility?: StatusVisibility;
  spoiler_text?: string;
  sensitive?: boolean;
  media_ids?: string[];
}

export interface UpdateProfilePayload {
  display_name?: string;
  note?: string;
  avatar?: File | null;
  header?: File | null;
  locked?: boolean;
}

export interface PageResult<T> {
  items: T[];
  nextMaxId: string | null;
}

export interface AuthSession {
  instanceUrl: string;
  accessToken: string;
  clientId: string;
  clientSecret: string;
  account: Account;
  isDemo?: boolean;
  scopes?: string;
  vapidPublicKey?: string;
}

export interface OAuthAppRegistration {
  id: string;
  name: string;
  client_id: string;
  client_secret: string;
  redirect_uri?: string;
  vapid_key?: string;
}
