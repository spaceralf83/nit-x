import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Feather,
  Home,
  LogOut,
  Search,
  Settings,
  TrendingUp,
  User,
} from 'lucide-react';
import { usePwaInstall } from './hooks/usePwaInstall';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { useTrending } from './hooks/useTrending';
import { MastodonClient, type FediverseClient } from './api/client';
import { createDemoSession, DemoClient } from './api/mockClient';
import {
  clearPendingOAuthState,
  exchangeCodeForSession,
  loadSession,
  revokeSession,
  saveSession,
} from './api/oauth';
import { BookmarksView } from './components/BookmarksView';
import { BrandLogo } from './components/BrandLogo';
import { ComposeModal } from './components/ComposeModal';
import { FollowListView, type FollowListTab } from './components/FollowListView';
import { HomeView } from './components/HomeView';
import { LoginView } from './components/LoginView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { RightSidebar } from './components/RightSidebar';
import { SearchView } from './components/SearchView';
import { SettingsView, type ThemeMode } from './components/SettingsView';
import { ThreadView } from './components/ThreadView';
import { TrendingView } from './components/TrendingView';
import type {
  Account,
  AuthSession,
  CreateStatusPayload,
  InstanceInfo,
  Notification,
  Relationship,
  Status,
  UpdateProfilePayload,
} from './types/mastodon';
import { getDisplayName } from './utils/format';
import { extractHashtagsFromStatuses } from './utils/hashtags';
import {
  loadTrendInstances,
  saveTrendInstances,
} from './utils/trendInstances';
import {
  countUnreadNotifications,
  getNotificationReadKey,
  loadLastReadNotificationId,
  saveLastReadNotificationId,
} from './utils/notifications';

type Route =
  | { view: 'home' }
  | { view: 'notifications' }
  | { view: 'trending' }
  | { view: 'settings' }
  | { view: 'bookmarks' }
  | { view: 'search'; query: string }
  | { view: 'profile'; account: Account }
  | { view: 'follows'; account: Account; tab: FollowListTab }
  | { view: 'thread'; status: Status };

interface ScrollPosition {
  windowY: number;
  centerTop: number;
}

function getInitialRoute(): Route {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  return view === 'notifications' || view === 'trending' || view === 'settings'
    ? { view }
    : { view: 'home' };
}

const THEME_STORAGE_KEY = 'nitx_theme_v1';

function patchStatusInList(
  list: Status[],
  targetId: string,
  updater: (s: Status) => Status,
): Status[] {
  return list.map((item) => {
    if (item.id === targetId) {
      return updater(item);
    }
    if (item.reblog && item.reblog.id === targetId) {
      return { ...item, reblog: updater(item.reblog) };
    }
    return item;
  });
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' || saved === 'dim' || saved === 'dark' ? saved : 'dark';
  });

  const [session, setSession] = useState<AuthSession | null>(() => loadSession());
  const notificationReadKey = getNotificationReadKey(session);
  const [isExchangingCallback, setIsExchangingCallback] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [routeStack, setRouteStack] = useState<Route[]>(() => [getInitialRoute()]);
  const currentRoute = routeStack[routeStack.length - 1];
  const centerColumnRef = useRef<HTMLElement | null>(null);
  const scrollPositionsRef = useRef(new WeakMap<Route, ScrollPosition>());
  const pendingScrollRef = useRef<ScrollPosition | 'top' | null>(null);

  const [instanceInfo, setInstanceInfo] = useState<InstanceInfo | null>(null);
  const [trendInstances, setTrendInstances] = useState<string[]>(loadTrendInstances);
  const handleTrendInstancesChange = useCallback((instances: string[]) => {
    setTrendInstances(instances);
    saveTrendInstances(instances);
  }, []);

  // Home timeline state
  const [homeStatuses, setHomeStatuses] = useState<Status[]>([]);
  const [pendingHomeStatuses, setPendingHomeStatuses] = useState<Status[]>([]);
  const [homeNextMaxId, setHomeNextMaxId] = useState<string | null>(null);
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeLoadingMore, setHomeLoadingMore] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);

  // Notifications state
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const unreadNotifCount = useMemo(() => {
    if (currentRoute.view === 'notifications') return 0;
    return countUnreadNotifications(
      notifications,
      loadLastReadNotificationId(notificationReadKey),
    );
  }, [currentRoute.view, notifications, notificationReadKey]);
  const [notifNextMaxId, setNotifNextMaxId] = useState<string | null>(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifLoadingMore, setNotifLoadingMore] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState<Status[]>([]);
  const [bookmarksNextMaxId, setBookmarksNextMaxId] = useState<string | null>(null);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksLoadingMore, setBookmarksLoadingMore] = useState(false);
  const [bookmarksError, setBookmarksError] = useState<string | null>(null);

  // Relationship cache by account ID
  const [relationships, setRelationships] = useState<Record<string, Relationship>>({});

  // Compose / Reply modal
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<Status | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const { updateReady, applyUpdate } = usePwaUpdate();
  const {
    trends: trendingTopics,
    errors: trendingErrors,
    loading: trendingLoading,
    fetchedAt: trendingFetchedAt,
    refresh: refreshTrending,
  } = useTrending(trendInstances, Boolean(session));

  // Apply theme to <html> and sync PWA theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const color =
        theme === 'dark' ? '#000000' : theme === 'dim' ? '#15202b' : '#ffffff';
      metaTheme.setAttribute('content', color);
    }
  }, [theme]);

  // Handle OAuth2 redirect callback (?code=...&state=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const errorParam = params.get('error');
    const errorDesc = params.get('error_description');

    if (errorParam) {
      clearPendingOAuthState();
      setAuthError(errorDesc || `OAuth2 Fehler: ${errorParam}`);
      window.history.replaceState({}, document.title, '/');
      return;
    }

    if (!code) return;

    let cancelled = false;
    setIsExchangingCallback(true);
    setAuthError(null);

    exchangeCodeForSession(code, params.get('state'))
      .then((newSession) => {
        if (cancelled) return;
        setSession(newSession);
        window.history.replaceState({}, document.title, '/');
      })
      .catch((err) => {
        if (cancelled) return;
        setAuthError(
          err instanceof Error ? err.message : 'OAuth2 Anmeldung fehlgeschlagen.',
        );
        window.history.replaceState({}, document.title, '/');
      })
      .finally(() => {
        if (!cancelled) setIsExchangingCallback(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('view')) return;
    url.searchParams.delete('view');
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const sessionInstanceUrl = session?.instanceUrl;
  const sessionAccessToken = session?.accessToken;
  const sessionIsDemo = session?.isDemo;

  const client: FediverseClient | null = useMemo(() => {
    if (!sessionInstanceUrl || !sessionAccessToken) return null;
    return sessionIsDemo
      ? new DemoClient()
      : new MastodonClient({
          instanceUrl: sessionInstanceUrl,
          accessToken: sessionAccessToken,
        });
  }, [sessionInstanceUrl, sessionAccessToken, sessionIsDemo]);

  // Navigation helpers
  const scrollToPosition = useCallback((position: ScrollPosition) => {
    window.scrollTo({ top: position.windowY });
    centerColumnRef.current?.scrollTo({ top: position.centerTop });
  }, []);

  useLayoutEffect(() => {
    const pendingScroll = pendingScrollRef.current;
    if (!pendingScroll) return;
    pendingScrollRef.current = null;
    scrollToPosition(
      pendingScroll === 'top' ? { windowY: 0, centerTop: 0 } : pendingScroll,
    );
  }, [currentRoute, scrollToPosition]);

  const navigateRoot = useCallback((next: Route) => {
    pendingScrollRef.current = 'top';
    setRouteStack([next]);
  }, []);

  const pushRoute = useCallback(
    (next: Route) => {
      scrollPositionsRef.current.set(currentRoute, {
        windowY: window.scrollY,
        centerTop: centerColumnRef.current?.scrollTop ?? 0,
      });
      pendingScrollRef.current = 'top';
      setRouteStack((prev) => [...prev, next]);
    },
    [currentRoute],
  );

  const goBack = useCallback(() => {
    const previousRoute =
      routeStack.length > 1 ? routeStack[routeStack.length - 2] : null;
    pendingScrollRef.current = previousRoute
      ? scrollPositionsRef.current.get(previousRoute) ?? 'top'
      : 'top';
    setRouteStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ view: 'home' }]));
  }, [routeStack]);

  // Data loaders
  const loadHomeTimeline = useCallback(async () => {
    if (!client) return;
    setHomeLoading(true);
    setHomeError(null);
    try {
      const page = await client.getHomeTimeline();
      setHomeStatuses(page.items);
      setPendingHomeStatuses([]);
      setHomeNextMaxId(page.nextMaxId);
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'Home-Timeline konnte nicht geladen werden.');
    } finally {
      setHomeLoading(false);
    }
  }, [client]);

  const handleShowNewPosts = useCallback(() => {
    setPendingHomeStatuses((pending) => {
      if (pending.length === 0) return pending;
      setHomeStatuses((prev) => {
        const existing = new Set(prev.map((s) => s.id));
        const unique = pending.filter((s) => !existing.has(s.id));
        return [...unique, ...prev];
      });
      return [];
    });
  }, []);

  const loadMoreHome = useCallback(async () => {
    if (!client || !homeNextMaxId || homeLoadingMore) return;
    setHomeLoadingMore(true);
    try {
      const page = await client.getHomeTimeline(homeNextMaxId);
      setHomeStatuses((prev) => {
        const existing = new Set(prev.map((s) => s.id));
        const unique = page.items.filter((s) => !existing.has(s.id));
        return [...prev, ...unique];
      });
      setHomeNextMaxId(page.nextMaxId);
    } finally {
      setHomeLoadingMore(false);
    }
  }, [client, homeNextMaxId, homeLoadingMore]);

  const loadNotifications = useCallback(async () => {
    if (!client) return;
    setNotifLoading(true);
    setNotifError(null);
    try {
      const page = await client.getNotifications();
      setNotifications(page.items);
      setNotifNextMaxId(page.nextMaxId);
    } catch (err) {
      setNotifError(
        err instanceof Error ? err.message : 'Mitteilungen konnten nicht geladen werden.',
      );
    } finally {
      setNotifLoading(false);
    }
  }, [client]);

  const loadMoreNotifications = useCallback(async () => {
    if (!client || !notifNextMaxId || notifLoadingMore) return;
    setNotifLoadingMore(true);
    try {
      const page = await client.getNotifications(notifNextMaxId);
      setNotifications((prev) => {
        const existing = new Set(prev.map((n) => n.id));
        const unique = page.items.filter((n) => !existing.has(n.id));
        return [...prev, ...unique];
      });
      setNotifNextMaxId(page.nextMaxId);
    } finally {
      setNotifLoadingMore(false);
    }
  }, [client, notifNextMaxId, notifLoadingMore]);

  // Initial load on login
  useEffect(() => {
    if (!client) return;
    void loadHomeTimeline();
    void loadNotifications();
    void client.getInstanceInfo().then(setInstanceInfo).catch(() => {});
    if (!client.isDemo) {
      void client
        .verifyCredentials()
        .then((freshAccount) => {
          setSession((prev) => {
            if (!prev) return prev;
            const updated = { ...prev, account: freshAccount };
            saveSession(updated);
            return updated;
          });
        })
        .catch(() => {});
    }
  }, [client, loadHomeTimeline, loadNotifications]);

  useEffect(() => {
    if (currentRoute.view !== 'notifications' || !notificationReadKey) return;
    const latestNotificationId = notifications[0]?.id;
    if (!latestNotificationId) return;
    if (latestNotificationId === loadLastReadNotificationId(notificationReadKey)) return;
    saveLastReadNotificationId(notificationReadKey, latestNotificationId);
  }, [currentRoute.view, notifications, notificationReadKey]);

  // Keep refs in sync for gentle background polling without recreating intervals
  const latestHomeIdRef = useRef<string | undefined>(undefined);
  const latestNotifIdRef = useRef<string | undefined>(undefined);
  const lastPollAtRef = useRef<number>(0);

  useEffect(() => {
    latestHomeIdRef.current = pendingHomeStatuses[0]?.id || homeStatuses[0]?.id;
  }, [pendingHomeStatuses, homeStatuses]);

  useEffect(() => {
    latestNotifIdRef.current = notifications[0]?.id;
  }, [notifications]);

  // Tab-aware background polling (every 60s, paused when tab is hidden)
  useEffect(() => {
    if (!client || client.isDemo) return;

    const POLL_INTERVAL_MS = 60_000;
    const MIN_VISIBILITY_GAP_MS = 30_000;
    let cancelled = false;
    let inFlight = false;

    async function pollUpdates() {
      if (cancelled || inFlight || document.visibilityState !== 'visible') return;
      if (!client) return;

      const sinceHomeId = latestHomeIdRef.current;
      const sinceNotifId = latestNotifIdRef.current;

      inFlight = true;
      lastPollAtRef.current = Date.now();
      try {
        const [homeRes, notifRes] = await Promise.allSettled([
          sinceHomeId
            ? client.getHomeTimeline(undefined, 20, sinceHomeId)
            : Promise.resolve(null),
          client.getNotifications(undefined, undefined, 25, sinceNotifId),
        ]);

        if (cancelled) return;

        if (homeRes.status === 'fulfilled' && homeRes.value && homeRes.value.items.length > 0) {
          const freshItems = homeRes.value.items;
          setPendingHomeStatuses((prevPending) => {
            const existingIds = new Set(prevPending.map((s) => s.id));
            const uniqueFresh = freshItems.filter((s) => !existingIds.has(s.id));
            return uniqueFresh.length > 0 ? [...uniqueFresh, ...prevPending] : prevPending;
          });
        }

        if (
          notifRes.status === 'fulfilled' &&
          notifRes.value &&
          notifRes.value.items.length > 0
        ) {
          const freshNotifs = notifRes.value.items;
          setNotifications((prevNotifs) => {
            const existingIds = new Set(prevNotifs.map((n) => n.id));
            const uniqueFresh = freshNotifs.filter((n) => !existingIds.has(n.id));
            return uniqueFresh.length > 0 ? [...uniqueFresh, ...prevNotifs] : prevNotifs;
          });
        }
      } finally {
        inFlight = false;
      }
    }

    const intervalId = window.setInterval(() => {
      void pollUpdates();
    }, POLL_INTERVAL_MS);

    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastPollAtRef.current >= MIN_VISIBILITY_GAP_MS
      ) {
        void pollUpdates();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [client]);

  // Relationships
  const ensureRelationships = useCallback(
    async (ids: string[]) => {
      if (!client || ids.length === 0) return;
      const uniqueIds = Array.from(new Set(ids));
      try {
        const rels = await client.getRelationships(uniqueIds);
        setRelationships((prev) => {
          const next = { ...prev };
          for (const rel of rels) {
            next[rel.id] = rel;
          }
          return next;
        });
      } catch {
        // Non-fatal
      }
    },
    [client],
  );

  const handleToggleFollow = useCallback(
    async (accountId: string, currentlyFollowing: boolean) => {
      if (!client) return;
      try {
        const updated = currentlyFollowing
          ? await client.unfollowAccount(accountId)
          : await client.followAccount(accountId);
        setRelationships((prev) => ({ ...prev, [accountId]: updated }));
        showToast(currentlyFollowing ? 'Entfolgt' : 'Du folgst diesem Account jetzt');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Aktion fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleToggleNotify = useCallback(
    async (accountId: string, currentlyNotifying: boolean) => {
      if (!client) return;
      try {
        const updated = await client.setAccountNotify(accountId, !currentlyNotifying);
        setRelationships((prev) => ({ ...prev, [accountId]: updated }));
        showToast(
          !currentlyNotifying
            ? 'Mitteilungen für neue Beiträge aktiviert'
            : 'Mitteilungen für neue Beiträge deaktiviert',
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Einstellung fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleUpdateProfile = useCallback(
    async (payload: UpdateProfilePayload): Promise<Account> => {
      if (!client) throw new Error('Nicht angemeldet');
      const updated = await client.updateCredentials(payload);
      setSession((prev) => {
        if (!prev) return prev;
        const nextSession = { ...prev, account: updated };
        saveSession(nextSession);
        return nextSession;
      });
      setHomeStatuses((prev) =>
        prev.map((st) => ({
          ...st,
          account: st.account.id === updated.id ? updated : st.account,
          reblog:
            st.reblog && st.reblog.account.id === updated.id
              ? { ...st.reblog, account: updated }
              : st.reblog,
        })),
      );
      setRouteStack((prev) =>
        prev.map((r) =>
          (r.view === 'profile' || r.view === 'follows') && r.account.id === updated.id
            ? { ...r, account: updated }
            : r,
        ),
      );
      showToast('Profil aktualisiert');
      return updated;
    },
    [client, showToast],
  );

  // Status actions (Create, Reply, Like, Boost, Delete)
  const handleCreateStatus = useCallback(
    async (payload: CreateStatusPayload): Promise<Status> => {
      if (!client) throw new Error('Nicht angemeldet');
      const created = await client.createStatus(payload);
      if (!payload.in_reply_to_id) {
        setHomeStatuses((prev) => [created, ...prev]);
        showToast('Beitrag veröffentlicht');
      } else {
        setHomeStatuses((prev) =>
          patchStatusInList(prev, payload.in_reply_to_id!, (s) => ({
            ...s,
            replies_count: s.replies_count + 1,
          })),
        );
        showToast('Antwort gesendet');
      }
      return created;
    },
    [client, showToast],
  );

  const loadBookmarks = useCallback(async () => {
    if (!client) return;
    setBookmarksLoading(true);
    setBookmarksError(null);
    try {
      const page = await client.getBookmarks(undefined, 20);
      setBookmarks(page.items);
      setBookmarksNextMaxId(page.nextMaxId);
    } catch (err) {
      setBookmarksError(
        err instanceof Error ? err.message : 'Lesezeichen konnten nicht geladen werden.',
      );
    } finally {
      setBookmarksLoading(false);
    }
  }, [client]);

  const loadMoreBookmarks = useCallback(async () => {
    if (!client || !bookmarksNextMaxId || bookmarksLoadingMore) return;
    setBookmarksLoadingMore(true);
    try {
      const page = await client.getBookmarks(bookmarksNextMaxId, 20);
      setBookmarks((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        const fresh = page.items.filter((s) => !seen.has(s.id));
        return [...prev, ...fresh];
      });
      setBookmarksNextMaxId(page.nextMaxId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Fehler beim Nachladen');
    } finally {
      setBookmarksLoadingMore(false);
    }
  }, [client, bookmarksNextMaxId, bookmarksLoadingMore, showToast]);

  const handleToggleLike = useCallback(
    async (target: Status) => {
      if (!client) return;
      const wasLiked = Boolean(target.favourited);
      const applyPatch = (s: Status, liked: boolean, delta: number): Status => ({
        ...s,
        favourited: liked,
        favourites_count: Math.max(0, s.favourites_count + delta),
      });

      setHomeStatuses((prev) =>
        patchStatusInList(prev, target.id, (s) => applyPatch(s, !wasLiked, wasLiked ? -1 : 1)),
      );
      setBookmarks((prev) =>
        patchStatusInList(prev, target.id, (s) => applyPatch(s, !wasLiked, wasLiked ? -1 : 1)),
      );
      setNotifications((prev) =>
        prev.map((n) =>
          n.status && n.status.id === target.id
            ? { ...n, status: applyPatch(n.status, !wasLiked, wasLiked ? -1 : 1) }
            : n,
        ),
      );

      try {
        const updated = wasLiked
          ? await client.unfavouriteStatus(target.id)
          : await client.favouriteStatus(target.id);
        setHomeStatuses((prev) => patchStatusInList(prev, target.id, () => updated));
        setBookmarks((prev) => patchStatusInList(prev, target.id, () => updated));
      } catch (err) {
        // Revert on error
        setHomeStatuses((prev) =>
          patchStatusInList(prev, target.id, (s) => applyPatch(s, wasLiked, wasLiked ? 1 : -1)),
        );
        setBookmarks((prev) =>
          patchStatusInList(prev, target.id, (s) => applyPatch(s, wasLiked, wasLiked ? 1 : -1)),
        );
        showToast(err instanceof Error ? err.message : 'Like fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleToggleBoost = useCallback(
    async (target: Status) => {
      if (!client) return;
      const wasBoosted = Boolean(target.reblogged);
      const applyPatch = (s: Status, boosted: boolean, delta: number): Status => ({
        ...s,
        reblogged: boosted,
        reblogs_count: Math.max(0, s.reblogs_count + delta),
      });

      setHomeStatuses((prev) =>
        patchStatusInList(prev, target.id, (s) =>
          applyPatch(s, !wasBoosted, wasBoosted ? -1 : 1),
        ),
      );
      setBookmarks((prev) =>
        patchStatusInList(prev, target.id, (s) =>
          applyPatch(s, !wasBoosted, wasBoosted ? -1 : 1),
        ),
      );
      setNotifications((prev) =>
        prev.map((n) =>
          n.status && n.status.id === target.id
            ? { ...n, status: applyPatch(n.status, !wasBoosted, wasBoosted ? -1 : 1) }
            : n,
        ),
      );

      try {
        const updated = wasBoosted
          ? await client.unreblogStatus(target.id)
          : await client.reblogStatus(target.id);
        const canonical = updated.reblog || updated;
        setHomeStatuses((prev) => patchStatusInList(prev, target.id, () => canonical));
        setBookmarks((prev) => patchStatusInList(prev, target.id, () => canonical));
      } catch (err) {
        setHomeStatuses((prev) =>
          patchStatusInList(prev, target.id, (s) =>
            applyPatch(s, wasBoosted, wasBoosted ? 1 : -1),
          ),
        );
        setBookmarks((prev) =>
          patchStatusInList(prev, target.id, (s) =>
            applyPatch(s, wasBoosted, wasBoosted ? 1 : -1),
          ),
        );
        showToast(err instanceof Error ? err.message : 'Boost fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleToggleBookmark = useCallback(
    async (target: Status) => {
      if (!client) return;
      const wasBookmarked = Boolean(target.bookmarked);
      const applyPatch = (s: Status, bookmarked: boolean): Status => ({
        ...s,
        bookmarked,
      });

      setHomeStatuses((prev) =>
        patchStatusInList(prev, target.id, (s) => applyPatch(s, !wasBookmarked)),
      );
      setNotifications((prev) =>
        prev.map((n) =>
          n.status && n.status.id === target.id
            ? { ...n, status: applyPatch(n.status, !wasBookmarked) }
            : n,
        ),
      );
      if (wasBookmarked) {
        setBookmarks((prev) => prev.filter((s) => s.id !== target.id));
      } else {
        setBookmarks((prev) => {
          const nextItem = applyPatch(target, true);
          return [nextItem, ...prev.filter((s) => s.id !== target.id)];
        });
      }

      try {
        const updated = wasBookmarked
          ? await client.unbookmarkStatus(target.id)
          : await client.bookmarkStatus(target.id);
        setHomeStatuses((prev) => patchStatusInList(prev, target.id, () => updated));
        setNotifications((prev) =>
          prev.map((n) =>
            n.status && n.status.id === target.id ? { ...n, status: updated } : n,
          ),
        );
        if (!wasBookmarked) {
          setBookmarks((prev) => [updated, ...prev.filter((s) => s.id !== target.id)]);
          showToast('Als Lesezeichen gespeichert');
        } else {
          showToast('Lesezeichen entfernt');
        }
      } catch (err) {
        setHomeStatuses((prev) =>
          patchStatusInList(prev, target.id, (s) => applyPatch(s, wasBookmarked)),
        );
        setNotifications((prev) =>
          prev.map((n) =>
            n.status && n.status.id === target.id
              ? { ...n, status: applyPatch(n.status, wasBookmarked) }
              : n,
          ),
        );
        if (wasBookmarked) {
          setBookmarks((prev) => [target, ...prev.filter((s) => s.id !== target.id)]);
        } else {
          setBookmarks((prev) => prev.filter((s) => s.id !== target.id));
        }
        showToast(err instanceof Error ? err.message : 'Lesezeichen fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleDeleteStatus = useCallback(
    async (target: Status) => {
      if (!client) return;
      try {
        await client.deleteStatus(target.id);
        setHomeStatuses((prev) => prev.filter((s) => s.id !== target.id));
        setBookmarks((prev) => prev.filter((s) => s.id !== target.id));
        showToast('Beitrag gelöscht');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Löschen fehlgeschlagen');
      }
    },
    [client, showToast],
  );

  const handleStartDemo = useCallback(() => {
    const demo = createDemoSession();
    saveSession(demo);
    setSession(demo);
    setRouteStack([{ view: 'home' }]);
  }, []);

  const handleLogout = useCallback(async () => {
    if (session) {
      await revokeSession(session);
    }
    setSession(null);
    setHomeStatuses([]);
    setPendingHomeStatuses([]);
    setNotifications([]);
    setBookmarks([]);
    setBookmarksNextMaxId(null);
    setRelationships({});
    setInstanceInfo(null);
    setRouteStack([{ view: 'home' }]);
  }, [session]);

  const knownHashtags = useMemo(
    () => extractHashtagsFromStatuses(homeStatuses),
    [homeStatuses],
  );

  if (!session || !client) {
    return (
      <LoginView
        onAuthenticated={(newSession) => {
          setSession(newSession);
          setRouteStack([{ view: 'home' }]);
        }}
        onStartDemo={handleStartDemo}
        initialError={authError}
        isExchangingCallback={isExchangingCallback}
      />
    );
  }

  const currentUser = session.account;
  const maxCharacters = instanceInfo?.maxCharacters || 500;

  return (
    <div className="app-shell">
      {/* Left Sidebar (Desktop & Tablet) */}
      <aside className="left-sidebar" aria-label="Hauptnavigation">
        <div className="left-sidebar-top">
          <button
            type="button"
            className="brand-btn"
            onClick={() => navigateRoot({ view: 'home' })}
            aria-label="nit-x Startseite"
          >
            <BrandLogo size={30} />
            <span className="brand-wordmark">nit-x</span>
            {session.isDemo && <span className="brand-badge">DEMO</span>}
          </button>

          <nav className="nav-list">
            <button
              id="nav-home"
              type="button"
              className={`nav-item ${currentRoute.view === 'home' ? 'active' : ''}`}
              onClick={() => navigateRoot({ view: 'home' })}
            >
              <span className="nav-icon-wrap">
                <Home size={24} strokeWidth={currentRoute.view === 'home' ? 2.5 : 1.9} />
              </span>
              <span className="nav-label">Startseite</span>
            </button>

            <button
              id="nav-search"
              type="button"
              className={`nav-item ${currentRoute.view === 'search' ? 'active' : ''}`}
              onClick={() => navigateRoot({ view: 'search', query: '' })}
            >
              <span className="nav-icon-wrap">
                <Search size={24} strokeWidth={currentRoute.view === 'search' ? 2.5 : 1.9} />
              </span>
              <span className="nav-label">Entdecken</span>
            </button>

            <button
              id="nav-trending"
              type="button"
              className={`nav-item ${currentRoute.view === 'trending' ? 'active' : ''}`}
              onClick={() => navigateRoot({ view: 'trending' })}
            >
              <span className="nav-icon-wrap">
                <TrendingUp
                  size={24}
                  strokeWidth={currentRoute.view === 'trending' ? 2.5 : 1.9}
                />
              </span>
              <span className="nav-label">Trending</span>
            </button>

            <button
              id="nav-notifications"
              type="button"
              className={`nav-item ${currentRoute.view === 'notifications' ? 'active' : ''}`}
              onClick={() => {
                navigateRoot({ view: 'notifications' });
                void loadNotifications();
              }}
              aria-label={`Mitteilungen${unreadNotifCount > 0 ? `, ${unreadNotifCount} neu` : ''}`}
            >
              <span className="nav-icon-wrap">
                <Bell
                  size={24}
                  strokeWidth={currentRoute.view === 'notifications' ? 2.5 : 1.9}
                />
                {unreadNotifCount > 0 && currentRoute.view !== 'notifications' && (
                  <span className="nav-unread-badge" aria-hidden="true">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </span>
              <span className="nav-label">Mitteilungen</span>
            </button>

            <button
              id="nav-bookmarks"
              type="button"
              className={`nav-item ${currentRoute.view === 'bookmarks' ? 'active' : ''}`}
              onClick={() => {
                navigateRoot({ view: 'bookmarks' });
                void loadBookmarks();
              }}
            >
              <span className="nav-icon-wrap">
                <Bookmark
                  size={24}
                  strokeWidth={currentRoute.view === 'bookmarks' ? 2.5 : 1.9}
                />
              </span>
              <span className="nav-label">Lesezeichen</span>
            </button>

            <button
              id="nav-profile"
              type="button"
              className={`nav-item ${
                currentRoute.view === 'profile' &&
                currentRoute.account.id === currentUser.id
                  ? 'active'
                  : ''
              }`}
              onClick={() => navigateRoot({ view: 'profile', account: currentUser })}
            >
              <span className="nav-icon-wrap">
                <User
                  size={24}
                  strokeWidth={
                    currentRoute.view === 'profile' &&
                    currentRoute.account.id === currentUser.id
                      ? 2.5
                      : 1.9
                  }
                />
              </span>
              <span className="nav-label">Profil</span>
            </button>

            <button
              id="nav-settings"
              type="button"
              className={`nav-item ${currentRoute.view === 'settings' ? 'active' : ''}`}
              onClick={() => navigateRoot({ view: 'settings' })}
            >
              <span className="nav-icon-wrap">
                <Settings
                  size={24}
                  strokeWidth={currentRoute.view === 'settings' ? 2.5 : 1.9}
                />
              </span>
              <span className="nav-label">Einstellungen</span>
            </button>
          </nav>

          <button
            id="sidebar-compose-btn"
            type="button"
            className="sidebar-post-btn"
            onClick={() => {
              setReplyTarget(null);
              setComposeModalOpen(true);
            }}
          >
            <span className="post-text-label">Posten</span>
            <span className="post-icon-only">
              <Feather size={22} />
            </span>
          </button>
        </div>

        <div className="sidebar-footer">
          <div className="account-pill">
            <button
              type="button"
              style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, textAlign: 'left' }}
              onClick={() => navigateRoot({ view: 'profile', account: currentUser })}
            >
              <img
                src={currentUser.avatar}
                alt={getDisplayName(currentUser)}
                className="avatar"
              />
              <div className="account-pill-info">
                <div className="account-pill-name">{getDisplayName(currentUser)}</div>
                <div className="account-pill-handle">@{currentUser.acct}</div>
              </div>
            </button>

            <button
              id="logout-btn"
              type="button"
              className="logout-icon-btn"
              onClick={() => void handleLogout()}
              aria-label="Abmelden"
              title="Abmelden"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Center Column */}
      <main ref={centerColumnRef} className="center-column">
        {currentRoute.view === 'home' && (
          <HomeView
            client={client}
            currentUser={currentUser}
            maxCharacters={maxCharacters}
            knownHashtags={knownHashtags}
            statuses={homeStatuses}
            pendingNewCount={pendingHomeStatuses.length}
            loading={homeLoading}
            loadingMore={homeLoadingMore}
            hasMore={Boolean(homeNextMaxId)}
            error={homeError}
            onRefresh={() => void loadHomeTimeline()}
            onShowNewPosts={handleShowNewPosts}
            onLoadMore={() => void loadMoreHome()}
            onCreatePost={async (payload) => {
              await handleCreateStatus(payload);
            }}
            onReply={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onDelete={handleDeleteStatus}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'trending' && (
          <TrendingView
            instances={trendInstances}
            trends={trendingTopics}
            errors={trendingErrors}
            loading={trendingLoading}
            fetchedAt={trendingFetchedAt}
            onRefresh={() => void refreshTrending()}
            onSelectTrend={(name) =>
              navigateRoot({ view: 'search', query: `#${name}` })
            }
            onOpenSettings={() => navigateRoot({ view: 'settings' })}
          />
        )}

        {currentRoute.view === 'settings' && (
          <SettingsView
            client={client}
            vapidPublicKey={instanceInfo?.vapidPublicKey || session.vapidPublicKey}
            scopes={session.scopes}
            onReauthenticate={() => void handleLogout()}
            theme={theme}
            onThemeChange={setTheme}
            trendInstances={trendInstances}
            onTrendInstancesChange={handleTrendInstancesChange}
            canInstall={canInstall}
            isInstalled={isInstalled}
            onPromptInstall={promptInstall}
            onShowToast={showToast}
          />
        )}

        {currentRoute.view === 'notifications' && (
          <NotificationsView
            currentUser={currentUser}
            notifications={notifications}
            loading={notifLoading}
            loadingMore={notifLoadingMore}
            hasMore={Boolean(notifNextMaxId)}
            error={notifError}
            onRefresh={() => void loadNotifications()}
            onLoadMore={() => void loadMoreNotifications()}
            onReply={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'bookmarks' && (
          <BookmarksView
            currentUserId={currentUser.id}
            statuses={bookmarks}
            loading={bookmarksLoading}
            loadingMore={bookmarksLoadingMore}
            hasMore={Boolean(bookmarksNextMaxId)}
            error={bookmarksError}
            onRefresh={() => void loadBookmarks()}
            onLoadMore={() => void loadMoreBookmarks()}
            onReply={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onDelete={handleDeleteStatus}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'search' && (
          <SearchView
            client={client}
            currentUser={currentUser}
            initialQuery={currentRoute.query}
            relationships={relationships}
            onEnsureRelationships={ensureRelationships}
            onToggleFollow={handleToggleFollow}
            onReply={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'profile' && (
          <ProfileView
            client={client}
            account={currentRoute.account}
            currentUser={currentUser}
            relationship={relationships[currentRoute.account.id]}
            onBack={goBack}
            onEnsureRelationships={ensureRelationships}
            onToggleFollow={handleToggleFollow}
            onToggleNotify={handleToggleNotify}
            onOpenFollowList={(acc, tab) =>
              pushRoute({ view: 'follows', account: acc, tab })
            }
            onUpdateProfile={handleUpdateProfile}
            onReply={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onDelete={handleDeleteStatus}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'follows' && (
          <FollowListView
            key={`${currentRoute.account.id}-${currentRoute.tab}`}
            client={client}
            account={currentRoute.account}
            initialTab={currentRoute.tab}
            currentUser={currentUser}
            relationships={relationships}
            onBack={goBack}
            onEnsureRelationships={ensureRelationships}
            onToggleFollow={handleToggleFollow}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}

        {currentRoute.view === 'thread' && (
          <ThreadView
            client={client}
            status={currentRoute.status}
            currentUser={currentUser}
            maxCharacters={maxCharacters}
            knownHashtags={knownHashtags}
            onBack={goBack}
            onReplySubmit={handleCreateStatus}
            onReplyModal={(st) => {
              setReplyTarget(st);
              setComposeModalOpen(true);
            }}
            onToggleLike={handleToggleLike}
            onToggleBoost={handleToggleBoost}
            onToggleBookmark={handleToggleBookmark}
            onDelete={handleDeleteStatus}
            onOpenThread={(st) => pushRoute({ view: 'thread', status: st })}
            onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
          />
        )}
      </main>

      {/* Right Sidebar (Desktop) */}
      <RightSidebar
        client={client}
        currentUser={currentUser}
        instanceInfo={instanceInfo}
        relationships={relationships}
        onEnsureRelationships={ensureRelationships}
        onToggleFollow={handleToggleFollow}
        onSelectAccount={(acc) => pushRoute({ view: 'profile', account: acc })}
        onOpenFullSearch={(query) => navigateRoot({ view: 'search', query })}
        trends={trendingTopics}
        trendsLoading={trendingLoading}
        hasTrendInstances={trendInstances.length > 0}
        onSelectTrend={(name) => navigateRoot({ view: 'search', query: `#${name}` })}
        onOpenTrending={() => navigateRoot({ view: 'trending' })}
        onOpenSettings={() => navigateRoot({ view: 'settings' })}
      />

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'home' ? 'active' : ''}`}
          onClick={() => navigateRoot({ view: 'home' })}
          aria-label="Startseite"
        >
          <Home size={24} />
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'search' ? 'active' : ''}`}
          onClick={() => navigateRoot({ view: 'search', query: '' })}
          aria-label="Suchen"
        >
          <Search size={24} />
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'trending' ? 'active' : ''}`}
          onClick={() => navigateRoot({ view: 'trending' })}
          aria-label="Trending"
        >
          <TrendingUp size={24} />
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'notifications' ? 'active' : ''}`}
          onClick={() => {
            navigateRoot({ view: 'notifications' });
            void loadNotifications();
          }}
          aria-label={`Mitteilungen${unreadNotifCount > 0 ? `, ${unreadNotifCount} neu` : ''}`}
        >
          <span className="nav-icon-wrap">
            <Bell size={24} />
            {unreadNotifCount > 0 && currentRoute.view !== 'notifications' && (
              <span className="nav-unread-badge" aria-hidden="true">
                {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'bookmarks' ? 'active' : ''}`}
          onClick={() => {
            navigateRoot({ view: 'bookmarks' });
            void loadBookmarks();
          }}
          aria-label="Lesezeichen"
        >
          <Bookmark size={24} />
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${
            currentRoute.view === 'profile' && currentRoute.account.id === currentUser.id
              ? 'active'
              : ''
          }`}
          onClick={() => navigateRoot({ view: 'profile', account: currentUser })}
          aria-label="Profil"
        >
          <User size={24} />
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${currentRoute.view === 'settings' ? 'active' : ''}`}
          onClick={() => navigateRoot({ view: 'settings' })}
          aria-label="Einstellungen"
        >
          <Settings size={24} />
        </button>
      </nav>

      {/* Mobile Floating Compose Button */}
      <button
        type="button"
        className="mobile-fab"
        onClick={() => {
          setReplyTarget(null);
          setComposeModalOpen(true);
        }}
        aria-label="Neuen Beitrag verfassen"
      >
        <Feather size={22} />
      </button>

      {/* Compose / Reply Modal */}
      {composeModalOpen && (
        <ComposeModal
          client={client}
          currentUser={currentUser}
          maxCharacters={maxCharacters}
          knownHashtags={knownHashtags}
          replyTo={replyTarget}
          onClose={() => {
            setComposeModalOpen(false);
            setReplyTarget(null);
          }}
          onSubmit={async (payload) => {
            await handleCreateStatus(payload);
          }}
        />
      )}

      {updateReady && (
        <div className="update-banner" role="status" aria-live="polite">
          <span>Neue Version von nit-x verfügbar</span>
          <button
            type="button"
            className="btn-solid"
            style={{ height: 30, padding: '0 12px', fontSize: 13 }}
            onClick={applyUpdate}
          >
            Jetzt aktualisieren
          </button>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
