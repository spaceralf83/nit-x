import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, RotateCcw, X } from 'lucide-react';
import type { Account, UpdateProfilePayload } from '../types/mastodon';
import { getDisplayName, stripHtml } from '../utils/format';

interface EditProfileModalProps {
  account: Account;
  onClose: () => void;
  onSave: (payload: UpdateProfilePayload) => Promise<void>;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function EditProfileModal({ account, onClose, onSave }: EditProfileModalProps) {
  const initialNote = account.source?.note ?? stripHtml(account.note || '');

  const [displayName, setDisplayName] = useState(account.display_name || '');
  const [note, setNote] = useState(initialNote);
  const [locked, setLocked] = useState(Boolean(account.locked));

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);

  const [headerFile, setHeaderFile] = useState<File | null>(null);
  const [headerPreviewUrl, setHeaderPreviewUrl] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const headerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, saving]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  useEffect(() => {
    return () => {
      if (headerPreviewUrl) URL.revokeObjectURL(headerPreviewUrl);
    };
  }, [headerPreviewUrl]);

  function handleSelectImage(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'header',
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Bitte wähle eine gültige Bilddatei aus (PNG, JPG, WebP oder GIF).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Das ausgewählte Bild ist zu groß (maximal 10 MB).');
      return;
    }

    setError(null);
    const objectUrl = URL.createObjectURL(file);
    if (kind === 'avatar') {
      setAvatarFile(file);
      setAvatarPreviewUrl(objectUrl);
    } else {
      setHeaderFile(file);
      setHeaderPreviewUrl(objectUrl);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      await onSave({
        display_name: displayName.trim(),
        note: note.trim(),
        locked,
        avatar: avatarFile,
        header: headerFile,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Profil konnte nicht gespeichert werden.',
      );
    } finally {
      setSaving(false);
    }
  }

  const currentHeaderSrc =
    headerPreviewUrl ||
    (account.header && !account.header.endsWith('/missing.png') ? account.header : '');
  const currentAvatarSrc = avatarPreviewUrl || account.avatar;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Profil bearbeiten"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <form className="modal-card edit-profile-modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              disabled={saving}
              aria-label="Schließen"
            >
              <X size={20} />
            </button>
            <span className="modal-title">Profil bearbeiten</span>
          </div>

          <button
            type="submit"
            className="btn-solid"
            disabled={saving}
          >
            {saving ? (
              <span className="spinner" style={{ width: 15, height: 15, borderWidth: 2 }} />
            ) : (
              'Speichern'
            )}
          </button>
        </div>

        <div className="edit-profile-scroll">
          {/* Header / Banner Upload */}
          <div className="edit-profile-banner-wrap">
            {currentHeaderSrc ? (
              <img
                src={currentHeaderSrc}
                alt="Header-Vorschau"
                className="profile-banner"
              />
            ) : (
              <div className="profile-banner-placeholder" />
            )}
            <div className="edit-profile-media-overlay">
              <button
                type="button"
                className="media-upload-circle-btn"
                onClick={() => headerInputRef.current?.click()}
                aria-label="Neuen Header hochladen"
                title="Neuen Header hochladen"
              >
                <Camera size={20} />
              </button>
              {headerFile && (
                <button
                  type="button"
                  className="media-upload-circle-btn"
                  onClick={() => {
                    setHeaderFile(null);
                    setHeaderPreviewUrl(null);
                  }}
                  aria-label="Header-Auswahl zurücksetzen"
                  title="Zurücksetzen"
                >
                  <RotateCcw size={18} />
                </button>
              )}
            </div>
            <input
              ref={headerInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleSelectImage(e, 'header')}
              aria-label="Header-Bild auswählen"
            />
          </div>

          <div className="edit-profile-body">
            {/* Avatar Upload */}
            <div className="edit-profile-avatar-wrap">
              <img
                src={currentAvatarSrc}
                alt={getDisplayName(account)}
                className="avatar avatar-profile"
                style={{ marginTop: 0 }}
              />
              <div className="edit-profile-avatar-overlay">
                <button
                  type="button"
                  className="media-upload-circle-btn"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Neues Profilbild hochladen"
                  title="Neues Profilbild hochladen"
                >
                  <Camera size={18} />
                </button>
              </div>
              {avatarFile && (
                <button
                  type="button"
                  className="edit-avatar-reset-btn"
                  onClick={() => {
                    setAvatarFile(null);
                    setAvatarPreviewUrl(null);
                  }}
                  aria-label="Profilbild-Auswahl zurücksetzen"
                  title="Auswahl zurücksetzen"
                >
                  <X size={13} />
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleSelectImage(e, 'avatar')}
                aria-label="Profilbild auswählen"
              />
            </div>

            {error && (
              <div className="alert-box alert-error" role="alert" style={{ marginBottom: 14 }}>
                {error}
              </div>
            )}

            <div className="edit-profile-fields">
              <div>
                <label className="field-label" htmlFor="edit-display-name">
                  Anzeigename
                </label>
                <input
                  id="edit-display-name"
                  type="text"
                  className="text-input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  placeholder={account.username}
                />
              </div>

              <div>
                <label className="field-label" htmlFor="edit-bio">
                  Bio
                </label>
                <textarea
                  id="edit-bio"
                  className="text-area-input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={4}
                  maxLength={500}
                  placeholder="Erzähle etwas über dich…"
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={locked}
                  onChange={(e) => setLocked(e.target.checked)}
                />
                <span>Privater Account (Follower-Anfragen manuell bestätigen)</span>
              </label>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
