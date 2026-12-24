import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { FediverseClient } from '../api/client';
import type { Account, CreateStatusPayload, Status, StatusTag } from '../types/mastodon';
import { Composer } from './Composer';
import { StatusCard } from './StatusCard';

interface ThreadViewProps {
  client: FediverseClient;
  status: Status;
  currentUser: Account;
  maxCharacters: number;
  knownHashtags: StatusTag[];
  onBack: () => void;
  onReplySubmit: (payload: CreateStatusPayload) => Promise<Status>;
  onReplyModal: (status: Status) => void;
  onToggleLike: (status: Status) => Promise<void>;
  onToggleBoost: (status: Status) => Promise<void>;
  onToggleBookmark: (status: Status) => Promise<void>;
  onDelete: (status: Status) => Promise<void>;
  onOpenThread: (status: Status) => void;
  onSelectAccount: (account: Account) => void;
}

export function ThreadView({
  client,
  status: initialStatus,
  currentUser,
  maxCharacters,
  knownHashtags,
  onBack,
  onReplySubmit,
  onReplyModal,
  onToggleLike,
  onToggleBoost,
  onToggleBookmark,
  onDelete,
  onOpenThread,
  onSelectAccount,
}: ThreadViewProps) {
  const [focalStatus, setFocalStatus] = useState<Status>(initialStatus);
  const [ancestors, setAncestors] = useState<Status[]>([]);
  const [descendants, setDescendants] = useState<Status[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setFocalStatus(initialStatus);
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [fresh, ctx] = await Promise.all([
          client.getStatus(initialStatus.id).catch(() => initialStatus),
          client.getStatusContext(initialStatus.id).catch(() => ({
            ancestors: [],
            descendants: [],
          })),
        ]);
        if (cancelled) return;
        setFocalStatus(fresh);
        setAncestors(ctx.ancestors);
        setDescendants(ctx.descendants);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, initialStatus]);

  function updateLocalStatus(id: string, updater: (s: Status) => Status) {
    setFocalStatus((prev) => (prev.id === id ? updater(prev) : prev));
    setAncestors((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
    setDescendants((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  }

  async function handleLike(target: Status) {
    await onToggleLike(target);
    updateLocalStatus(target.id, (s) => ({
      ...s,
      favourited: !s.favourited,
      favourites_count: s.favourited
        ? Math.max(0, s.favourites_count - 1)
        : s.favourites_count + 1,
    }));
  }

  async function handleBoost(target: Status) {
    await onToggleBoost(target);
    updateLocalStatus(target.id, (s) => ({
      ...s,
      reblogged: !s.reblogged,
      reblogs_count: s.reblogged
        ? Math.max(0, s.reblogs_count - 1)
        : s.reblogs_count + 1,
    }));
  }

  async function handleBookmark(target: Status) {
    await onToggleBookmark(target);
    updateLocalStatus(target.id, (s) => ({
      ...s,
      bookmarked: !s.bookmarked,
    }));
  }

  return (
    <section aria-label="Beitrag und Antworten">
      <header className="sticky-header">
        <div className="header-bar">
          <div className="header-left">
            <button
              type="button"
              className="icon-btn"
              onClick={onBack}
              aria-label="Zurück"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="header-title">Beitrag</h1>
          </div>
        </div>
      </header>

      {ancestors.map((st) => (
        <StatusCard
          key={st.id}
          status={st}
          currentUserId={currentUser.id}
          onReply={onReplyModal}
          onToggleLike={handleLike}
          onToggleBoost={handleBoost}
          onToggleBookmark={handleBookmark}
          onDelete={onDelete}
          onOpenThread={onOpenThread}
          onSelectAccount={onSelectAccount}
        />
      ))}

      <StatusCard
        key={focalStatus.id}
        status={focalStatus}
        currentUserId={currentUser.id}
        focal
        onReply={onReplyModal}
        onToggleLike={handleLike}
        onToggleBoost={handleBoost}
        onToggleBookmark={handleBookmark}
        onDelete={async (st) => {
          await onDelete(st);
          onBack();
        }}
        onOpenThread={onOpenThread}
        onSelectAccount={onSelectAccount}
      />

      <Composer
        client={client}
        currentUser={currentUser}
        maxCharacters={maxCharacters}
        knownHashtags={knownHashtags}
        replyTo={focalStatus}
        placeholder="Deine Antwort posten…"
        submitLabel="Antworten"
        onSubmit={async (payload) => {
          const created = await onReplySubmit(payload);
          setDescendants((prev) => [...prev, created]);
          setFocalStatus((prev) => ({
            ...prev,
            replies_count: prev.replies_count + 1,
          }));
        }}
      />

      {loading ? (
        <div className="loading-center">
          <span className="spinner" />
        </div>
      ) : descendants.length === 0 ? (
        <div className="empty-state">
          <p>Noch keine Antworten. Schreibe die erste Antwort!</p>
        </div>
      ) : (
        descendants.map((reply) => (
          <StatusCard
            key={reply.id}
            status={reply}
            currentUserId={currentUser.id}
            onReply={onReplyModal}
            onToggleLike={handleLike}
            onToggleBoost={handleBoost}
            onToggleBookmark={handleBookmark}
            onDelete={async (st) => {
              await onDelete(st);
              setDescendants((prev) => prev.filter((item) => item.id !== st.id));
            }}
            onOpenThread={onOpenThread}
            onSelectAccount={onSelectAccount}
          />
        ))
      )}
    </section>
  );
}
