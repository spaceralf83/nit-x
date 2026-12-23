import { useState } from 'react';
import type { Account, Relationship } from '../types/mastodon';
import { getDisplayName, sanitizeDisplayNameHtml, stripHtml } from '../utils/format';

interface AccountRowProps {
  account: Account;
  relationship?: Relationship;
  currentUserId: string;
  compact?: boolean;
  onSelectAccount: (account: Account) => void;
  onToggleFollow: (accountId: string, currentlyFollowing: boolean) => Promise<void>;
}

export function AccountRow({
  account,
  relationship,
  currentUserId,
  compact = false,
  onSelectAccount,
  onToggleFollow,
}: AccountRowProps) {
  const [busy, setBusy] = useState(false);
  const [hoverFollow, setHoverFollow] = useState(false);

  const isMe = account.id === currentUserId;
  const isFollowing = Boolean(relationship?.following);
  const isRequested = Boolean(relationship?.requested);
  const displayNameHtml = sanitizeDisplayNameHtml(getDisplayName(account), account.emojis);
  const bioText = compact ? '' : stripHtml(account.note);

  async function handleFollowClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await onToggleFollow(account.id, isFollowing || isRequested);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="account-row"
      onClick={() => onSelectAccount(account)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectAccount(account);
        }
      }}
    >
      <img
        src={account.avatar}
        alt={getDisplayName(account)}
        className={`avatar ${compact ? 'avatar-sm' : ''}`}
        loading="lazy"
      />
      <div className="account-row-main">
        <div className="account-row-header">
          <div className="account-row-names">
            <div
              className="account-row-display"
              dangerouslySetInnerHTML={{ __html: displayNameHtml }}
            />
            <div className="account-row-handle">
              @{account.acct}
              {relationship?.followed_by && (
                <span className="follows-you-badge">Folgt dir</span>
              )}
            </div>
          </div>

          {!isMe && (
            <button
              type="button"
              className={
                isFollowing || isRequested ? 'btn-outline following' : 'btn-solid'
              }
              disabled={busy}
              onClick={handleFollowClick}
              onMouseEnter={() => setHoverFollow(true)}
              onMouseLeave={() => setHoverFollow(false)}
            >
              {busy
                ? '…'
                : isRequested
                  ? 'Angefragt'
                  : isFollowing
                    ? hoverFollow
                      ? 'Entfolgen'
                      : 'Folge ich'
                    : 'Folgen'}
            </button>
          )}
        </div>

        {bioText && <div className="account-row-bio">{bioText}</div>}
      </div>
    </div>
  );
}
