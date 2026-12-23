import type {
  Account,
  AuthSession,
  CreateStatusPayload,
  InstanceInfo,
  Notification,
  PageResult,
  Relationship,
  SearchResults,
  Status,
  StatusContext,
  StatusTag,
  UpdateProfilePayload,
} from '../types/mastodon';

export interface FediverseClient {
  readonly instanceUrl: string;
  readonly isDemo: boolean;
  verifyCredentials(): Promise<Account>;
  updateCredentials(payload: UpdateProfilePayload): Promise<Account>;
  getInstanceInfo(): Promise<InstanceInfo>;
  getHomeTimeline(
    maxId?: string,
    limit?: number,
    sinceId?: string,
  ): Promise<PageResult<Status>>;
  getNotifications(
    maxId?: string,
    types?: string[],
    limit?: number,
    sinceId?: string,
  ): Promise<PageResult<Notification>>;
  search(
    query: string,
    type?: 'accounts' | 'statuses' | 'hashtags',
    resolve?: boolean,
    limit?: number,
  ): Promise<SearchResults>;
  searchHashtags(query: string, limit?: number): Promise<StatusTag[]>;
  getAccount(id: string): Promise<Account>;
  getAccountStatuses(id: string, maxId?: string, limit?: number): Promise<PageResult<Status>>;
  getAccountFollowing(id: string, maxId?: string, limit?: number): Promise<PageResult<Account>>;
  getAccountFollowers(id: string, maxId?: string, limit?: number): Promise<PageResult<Account>>;
  getRelationships(ids: string[]): Promise<Relationship[]>;
  followAccount(id: string): Promise<Relationship>;
  unfollowAccount(id: string): Promise<Relationship>;
  setAccountNotify(id: string, notify: boolean): Promise<Relationship>;
  createStatus(payload: CreateStatusPayload): Promise<Status>;
  favouriteStatus(id: string): Promise<Status>;
  unfavouriteStatus(id: string): Promise<Status>;
  reblogStatus(id: string): Promise<Status>;
  unreblogStatus(id: string): Promise<Status>;
  getStatus(id: string): Promise<Status>;
  getStatusContext(id: string): Promise<StatusContext>;
  deleteStatus(id: string): Promise<void>;
}

function parseNextMaxId(linkHeader: string | null, items: { id: string }[], limit: number): string | null {
  if (linkHeader) {
    const nextMatch = linkHeader.match(/<[^>]*[?&]max_id=([^&>]+)[^>]*>;\s*rel="next"/i);
    if (nextMatch?.[1]) {
      return decodeURIComponent(nextMatch[1]);
    }
  }
  // Fallback when CORS doesn't expose Link header (common on self-hosted GoToSocial)
  if (items.length >= limit) {
    return items[items.length - 1].id;
  }
  return null;
}

export class MastodonClient implements FediverseClient {
  readonly instanceUrl: string;
  readonly isDemo = false;
  private readonly accessToken: string;

  constructor(session: Pick<AuthSession, 'instanceUrl' | 'accessToken'>) {
    this.instanceUrl = session.instanceUrl.replace(/\/+$/, '');
    this.accessToken = session.accessToken;
  }

  private async request<T>(
    path: string,
    init?: RequestInit,
  ): Promise<{ data: T; response: Response }> {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    headers.set('Accept', 'application/json');
    if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(`${this.instanceUrl}${path}`, {
      ...init,
      headers,
    });

    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as { error?: string; error_description?: string };
        detail = errJson.error_description || errJson.error || '';
      } catch {
        detail = await response.text().catch(() => '');
      }
      throw new Error(detail || `API-Fehler (${response.status})`);
    }

    if (response.status === 204) {
      return { data: undefined as T, response };
    }

    const data = (await response.json()) as T;
    return { data, response };
  }

  async verifyCredentials(): Promise<Account> {
    const { data } = await this.request<Account>('/api/v1/accounts/verify_credentials');
    return data;
  }

  async updateCredentials(payload: UpdateProfilePayload): Promise<Account> {
    const formData = new FormData();
    if (payload.display_name !== undefined) {
      formData.append('display_name', payload.display_name);
    }
    if (payload.note !== undefined) {
      formData.append('note', payload.note);
    }
    if (payload.locked !== undefined) {
      formData.append('locked', String(payload.locked));
    }
    if (payload.avatar instanceof File) {
      formData.append('avatar', payload.avatar);
    }
    if (payload.header instanceof File) {
      formData.append('header', payload.header);
    }
    const { data } = await this.request<Account>('/api/v1/accounts/update_credentials', {
      method: 'PATCH',
      body: formData,
    });
    return data;
  }

  async getInstanceInfo(): Promise<InstanceInfo> {
    const domain = new URL(this.instanceUrl).host;
    try {
      const { data } = await this.request<{
        domain?: string;
        title?: string;
        description?: string;
        version?: string;
        configuration?: { statuses?: { max_characters?: number } };
      }>('/api/v2/instance');
      return {
        domain: data.domain || domain,
        title: data.title || domain,
        description: data.description,
        version: data.version,
        maxCharacters: data.configuration?.statuses?.max_characters || 500,
      };
    } catch {
      // Fallback for GoToSocial / older Mastodon versions exposing v1
      try {
        const { data } = await this.request<{
          uri?: string;
          title?: string;
          short_description?: string;
          version?: string;
          max_toot_chars?: number;
          configuration?: { statuses?: { max_characters?: number } };
        }>('/api/v1/instance');
        return {
          domain: data.uri || domain,
          title: data.title || domain,
          description: data.short_description,
          version: data.version,
          maxCharacters:
            data.configuration?.statuses?.max_characters || data.max_toot_chars || 500,
        };
      } catch {
        return { domain, title: domain, maxCharacters: 500 };
      }
    }
  }

  async getHomeTimeline(
    maxId?: string,
    limit = 20,
    sinceId?: string,
  ): Promise<PageResult<Status>> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (maxId) params.set('max_id', maxId);
    if (sinceId) params.set('since_id', sinceId);
    const { data, response } = await this.request<Status[]>(
      `/api/v1/timelines/home?${params.toString()}`,
    );
    return {
      items: data,
      nextMaxId: parseNextMaxId(response.headers.get('Link'), data, limit),
    };
  }

  async getNotifications(
    maxId?: string,
    types?: string[],
    limit = 25,
    sinceId?: string,
  ): Promise<PageResult<Notification>> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (maxId) params.set('max_id', maxId);
    if (sinceId) params.set('since_id', sinceId);
    if (types && types.length > 0) {
      for (const t of types) {
        params.append('types[]', t);
      }
    }
    const { data, response } = await this.request<Notification[]>(
      `/api/v1/notifications?${params.toString()}`,
    );
    return {
      items: data,
      nextMaxId: parseNextMaxId(response.headers.get('Link'), data, limit),
    };
  }

  async search(
    query: string,
    type?: 'accounts' | 'statuses' | 'hashtags',
    resolve = true,
    limit = 20,
  ): Promise<SearchResults> {
    const params = new URLSearchParams({
      q: query,
      resolve: String(resolve),
      limit: String(limit),
    });
    if (type) params.set('type', type);
    const { data } = await this.request<SearchResults>(`/api/v2/search?${params.toString()}`);
    return {
      accounts: data.accounts || [],
      statuses: data.statuses || [],
      hashtags: data.hashtags || [],
    };
  }

  async searchHashtags(query: string, limit = 10): Promise<StatusTag[]> {
    const cleaned = query.trim().replace(/^#/, '');
    if (!cleaned) return [];
    const results = await this.search(cleaned, 'hashtags', false, limit);
    return results.hashtags;
  }

  async getAccount(id: string): Promise<Account> {
    const { data } = await this.request<Account>(`/api/v1/accounts/${encodeURIComponent(id)}`);
    return data;
  }

  async getAccountStatuses(
    id: string,
    maxId?: string,
    limit = 20,
  ): Promise<PageResult<Status>> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (maxId) params.set('max_id', maxId);
    const { data, response } = await this.request<Status[]>(
      `/api/v1/accounts/${encodeURIComponent(id)}/statuses?${params.toString()}`,
    );
    return {
      items: data,
      nextMaxId: parseNextMaxId(response.headers.get('Link'), data, limit),
    };
  }

  async getAccountFollowing(
    id: string,
    maxId?: string,
    limit = 40,
  ): Promise<PageResult<Account>> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (maxId) params.set('max_id', maxId);
    const { data, response } = await this.request<Account[]>(
      `/api/v1/accounts/${encodeURIComponent(id)}/following?${params.toString()}`,
    );
    return {
      items: data,
      nextMaxId: parseNextMaxId(response.headers.get('Link'), data, limit),
    };
  }

  async getAccountFollowers(
    id: string,
    maxId?: string,
    limit = 40,
  ): Promise<PageResult<Account>> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (maxId) params.set('max_id', maxId);
    const { data, response } = await this.request<Account[]>(
      `/api/v1/accounts/${encodeURIComponent(id)}/followers?${params.toString()}`,
    );
    return {
      items: data,
      nextMaxId: parseNextMaxId(response.headers.get('Link'), data, limit),
    };
  }

  async getRelationships(ids: string[]): Promise<Relationship[]> {
    if (ids.length === 0) return [];
    const params = new URLSearchParams();
    for (const id of ids) {
      params.append('id[]', id);
    }
    const { data } = await this.request<Relationship[]>(
      `/api/v1/accounts/relationships?${params.toString()}`,
    );
    return data;
  }

  async followAccount(id: string): Promise<Relationship> {
    const { data } = await this.request<Relationship>(
      `/api/v1/accounts/${encodeURIComponent(id)}/follow`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    return data;
  }

  async unfollowAccount(id: string): Promise<Relationship> {
    const { data } = await this.request<Relationship>(
      `/api/v1/accounts/${encodeURIComponent(id)}/unfollow`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    return data;
  }

  async setAccountNotify(id: string, notify: boolean): Promise<Relationship> {
    const { data } = await this.request<Relationship>(
      `/api/v1/accounts/${encodeURIComponent(id)}/follow`,
      { method: 'POST', body: JSON.stringify({ notify }) },
    );
    return data;
  }

  async createStatus(payload: CreateStatusPayload): Promise<Status> {
    const { data } = await this.request<Status>('/api/v1/statuses', {
      method: 'POST',
      body: JSON.stringify({
        status: payload.status,
        in_reply_to_id: payload.in_reply_to_id || undefined,
        visibility: payload.visibility || 'public',
        spoiler_text: payload.spoiler_text || undefined,
        sensitive: payload.sensitive || undefined,
      }),
    });
    return data;
  }

  async favouriteStatus(id: string): Promise<Status> {
    const { data } = await this.request<Status>(
      `/api/v1/statuses/${encodeURIComponent(id)}/favourite`,
      { method: 'POST' },
    );
    return data;
  }

  async unfavouriteStatus(id: string): Promise<Status> {
    const { data } = await this.request<Status>(
      `/api/v1/statuses/${encodeURIComponent(id)}/unfavourite`,
      { method: 'POST' },
    );
    return data;
  }

  async reblogStatus(id: string): Promise<Status> {
    const { data } = await this.request<Status>(
      `/api/v1/statuses/${encodeURIComponent(id)}/reblog`,
      { method: 'POST' },
    );
    return data;
  }

  async unreblogStatus(id: string): Promise<Status> {
    const { data } = await this.request<Status>(
      `/api/v1/statuses/${encodeURIComponent(id)}/unreblog`,
      { method: 'POST' },
    );
    return data;
  }

  async getStatus(id: string): Promise<Status> {
    const { data } = await this.request<Status>(`/api/v1/statuses/${encodeURIComponent(id)}`);
    return data;
  }

  async getStatusContext(id: string): Promise<StatusContext> {
    const { data } = await this.request<StatusContext>(
      `/api/v1/statuses/${encodeURIComponent(id)}/context`,
    );
    return data;
  }

  async deleteStatus(id: string): Promise<void> {
    await this.request<void>(`/api/v1/statuses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }
}
