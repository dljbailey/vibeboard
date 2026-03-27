'use client';

import { useEffect, useState, useRef } from 'react';
import { UserButton } from '@clerk/nextjs';
import { GRID_COLS, GRID_ROWS } from '@/lib/constants';

type Message = {
  id: string;
  lines: string[];
  sort_order: number;
  active: boolean;
};

function extractSpotifyId(input: string): string | null {
  // Accept full URLs, embed URLs, or just the ID
  const match = input.match(
    /(?:open\.spotify\.com\/(?:embed\/)?(?:playlist|album|track|artist)\/)([a-zA-Z0-9]+)/
  );
  if (match) return match[1];
  // Bare ID (22 chars alphanumeric)
  if (/^[a-zA-Z0-9]{22}$/.test(input.trim())) return input.trim();
  return null;
}

export default function AdminPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLines, setEditLines] = useState<string[]>([]);
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifySaving, setSpotifySaving] = useState(false);
  const [spotifySearch, setSpotifySearch] = useState('');
  const [spotifyResults, setSpotifyResults] = useState<Array<{
    id: string; name: string; type: string; owner: string; image: string; embedUrl: string;
  }>>([]);
  const [spotifySearching, setSpotifySearching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const newMsgRef = useRef<HTMLDivElement>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll() {
    if (selected.size === messages.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(messages.map((m) => m.id)));
    }
  }

  async function deleteSelected() {
    if (!confirm(`Delete ${selected.size} message${selected.size > 1 ? 's' : ''}?`)) return;
    await Promise.all(
      Array.from(selected).map((id) =>
        fetch('/api/messages', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        })
      )
    );
    setSelected(new Set());
    await loadMessages();
    showToast(`Deleted ${selected.size} messages`);
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  }

  // Fetch messages
  async function loadMessages() {
    const res = await fetch('/api/messages');
    const data = await res.json();
    setMessages(data);
    setLoading(false);
  }

  // Fetch settings
  async function loadSettings() {
    const res = await fetch('/api/settings');
    const data = await res.json();
    const playlist = data.find((s: { key: string }) => s.key === 'spotify_playlist');
    if (playlist) {
      setSpotifyUrl(playlist.value);
      setSpotifyInput(playlist.value);
    }
  }

  useEffect(() => {
    loadMessages();
    loadSettings();
  }, []);

  async function saveMessage(id: string, lines: string[], active: boolean) {
    setSaving(id);
    await fetch('/api/messages', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, lines, active }),
    });
    await loadMessages();
    setSaving(null);
    setEditingId(null);
    showToast('Saved');
  }

  async function addMessage() {
    const lines = Array.from({ length: GRID_ROWS }, () => '');
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines }),
    });
    const newMsg = await res.json();
    await loadMessages();
    // Auto-open edit mode on the new message
    setEditingId(newMsg.id);
    setEditLines(lines);
    // Scroll to it
    setTimeout(() => newMsgRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  }

  async function deleteMessage(id: string) {
    await fetch('/api/messages', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    await loadMessages();
    showToast('Deleted');
  }

  async function saveSpotify(urlOverride?: string) {
    const input = (urlOverride || spotifyInput).trim();
    if (!input) return;

    // Build the embed URL
    const id = extractSpotifyId(input);
    let embedUrl: string;
    if (id) {
      const typeMatch = input.match(/\/(playlist|album|track|artist)\//);
      const type = typeMatch ? typeMatch[1] : 'playlist';
      embedUrl = `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0&autoplay=1`;
    } else if (input.includes('open.spotify.com/embed')) {
      embedUrl = input;
    } else {
      embedUrl = input;
    }

    setSpotifySaving(true);
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'spotify_playlist', value: embedUrl }),
    });
    setSpotifyUrl(embedUrl);
    setSpotifyInput(embedUrl);
    setSpotifySaving(false);
    setSpotifyResults([]);
    setSpotifySearch('');
    showToast('Spotify updated — TV will refresh in ~30s');
  }

  function handleSpotifySearch(query: string) {
    setSpotifySearch(query);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!query.trim()) {
      setSpotifyResults([]);
      return;
    }
    searchTimerRef.current = setTimeout(async () => {
      setSpotifySearching(true);
      try {
        const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (Array.isArray(data)) setSpotifyResults(data);
      } catch { /* ignore */ }
      setSpotifySearching(false);
    }, 400);
  }

  function startEdit(msg: Message) {
    setEditingId(msg.id);
    const lines = [...msg.lines];
    while (lines.length < GRID_ROWS) lines.push('');
    setEditLines(lines.slice(0, GRID_ROWS));
  }

  if (loading) {
    return (
      <div className="admin-page">
        <div className="admin-loading">Loading...</div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      {/* Header */}
      <header className="admin-header">
        <div className="admin-header-left">
          <h1 className="admin-title">Vibeboard</h1>
          <span className="admin-subtitle">Admin</span>
        </div>
        <div className="admin-header-right">
          <a href="/" target="_blank" className="admin-preview-link">
            ↗ View display
          </a>
          <UserButton />
        </div>
      </header>

      <main className="admin-main">
        {/* ─── Spotify Section ─── */}
        <section className="admin-section">
          <h2 className="admin-section-title">🎵 Spotify Player</h2>
          <p className="admin-section-desc">
            Search for a playlist or album, or paste a Spotify URL directly.
          </p>

          {/* Search */}
          <div className="admin-spotify-search">
            <input
              type="text"
              value={spotifySearch}
              onChange={(e) => handleSpotifySearch(e.target.value)}
              placeholder="Search Spotify playlists and albums..."
              className="admin-input admin-input-wide"
            />
            {spotifySearching && <span className="admin-spotify-searching">Searching...</span>}
          </div>

          {/* Search results */}
          {spotifyResults.length > 0 && (
            <div className="admin-spotify-results">
              {spotifyResults.map((r) => (
                <div
                  key={`${r.type}-${r.id}`}
                  className="admin-spotify-result"
                  onClick={() => saveSpotify(r.embedUrl)}
                >
                  {r.image && (
                    <img src={r.image} alt="" className="admin-spotify-result-img" />
                  )}
                  <div className="admin-spotify-result-info">
                    <div className="admin-spotify-result-name">{r.name}</div>
                    <div className="admin-spotify-result-meta">
                      {r.type === 'playlist' ? '♫' : '💿'} {r.owner}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Direct URL input */}
          <div className="admin-spotify-form">
            <input
              type="text"
              value={spotifyInput}
              onChange={(e) => setSpotifyInput(e.target.value)}
              placeholder="Or paste a URL: https://open.spotify.com/playlist/..."
              className="admin-input admin-input-wide"
            />
            <button
              onClick={() => saveSpotify()}
              disabled={spotifySaving || spotifyInput === spotifyUrl}
              className="admin-btn admin-btn-primary"
            >
              {spotifySaving ? 'Saving...' : 'Update'}
            </button>
          </div>

          {/* Current player preview */}
          {spotifyUrl && (
            <div className="admin-spotify-preview">
              <iframe
                src={spotifyUrl}
                width="300"
                height="80"
                frameBorder="0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                style={{ borderRadius: 12 }}
              />
            </div>
          )}
        </section>

        {/* ─── Messages Section ─── */}
        <section className="admin-section">
          <div className="admin-section-header">
            <div>
              <h2 className="admin-section-title">📋 Messages</h2>
              <p className="admin-section-desc">
                {messages.filter((m) => m.active).length} active of {messages.length} total · {GRID_ROWS} rows × {GRID_COLS} chars per row
              </p>
            </div>
            <button onClick={addMessage} className="admin-btn admin-btn-primary">
              + Add message
            </button>
          </div>

          {/* Bulk action bar */}
          {selected.size > 0 && (
            <div className="admin-bulk-bar">
              <div className="admin-bulk-bar-left">
                <span>{selected.size} selected</span>
                <button onClick={selectAll} className="admin-btn admin-btn-ghost">
                  {selected.size === messages.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              <div className="admin-bulk-bar-actions">
                <button onClick={() => setSelected(new Set())} className="admin-btn admin-btn-ghost">
                  Cancel
                </button>
                <button onClick={deleteSelected} className="admin-btn-danger">
                  Delete {selected.size}
                </button>
              </div>
            </div>
          )}

          <div className="admin-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                ref={msg.id === editingId ? newMsgRef : undefined}
                className={`admin-card ${!msg.active ? 'admin-card-inactive' : ''}`}
              >
                {editingId === msg.id ? (
                  /* ─── Edit mode ─── */
                  <div className="admin-edit">
                    <div className="admin-edit-grid">
                      {editLines.map((line, i) => (
                        <div key={i} className="admin-edit-row">
                          <span className="admin-edit-label">{i + 1}</span>
                          <input
                            type="text"
                            maxLength={GRID_COLS}
                            value={line}
                            onChange={(e) => {
                              const updated = [...editLines];
                              updated[i] = e.target.value.toUpperCase();
                              setEditLines(updated);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveMessage(msg.id, editLines, msg.active);
                              }
                              if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            placeholder={i === 0 || i === GRID_ROWS - 1 ? '(usually blank)' : `Line ${i + 1}`}
                            className="admin-input admin-input-mono"
                            autoFocus={i === 1}
                          />
                          <span className="admin-edit-count">
                            {line.length}/{GRID_COLS}
                          </span>
                        </div>
                      ))}
                    </div>
                    {/* Preview */}
                    <div className="admin-preview-board">
                      {editLines.map((line, i) => (
                        <div key={i} className="admin-preview-row">
                          {line || '\u00A0'}
                        </div>
                      ))}
                    </div>
                    <div className="admin-edit-actions">
                      <button
                        onClick={() => saveMessage(msg.id, editLines, msg.active)}
                        disabled={saving === msg.id}
                        className="admin-btn admin-btn-primary"
                      >
                        {saving === msg.id ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="admin-btn admin-btn-ghost"
                      >
                        Cancel
                      </button>
                      <span className="admin-edit-hint">Enter to save · Esc to cancel</span>
                    </div>
                  </div>
                ) : (
                  /* ─── View mode ─── */
                  <div className="admin-card-view" onClick={() => startEdit(msg)}>
                    <input
                      type="checkbox"
                      className="admin-checkbox"
                      checked={selected.has(msg.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleSelect(msg.id)}
                    />
                    <div className="admin-card-content">
                      {msg.lines.filter((l) => l.trim()).length > 0 ? (
                        msg.lines
                          .filter((l) => l.trim())
                          .map((line, i) => (
                            <div key={i} className="admin-card-line">{line}</div>
                          ))
                      ) : (
                        <div className="admin-card-empty">Empty — click to edit</div>
                      )}
                    </div>
                    <div className="admin-card-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => saveMessage(msg.id, msg.lines, !msg.active)}
                        className={`admin-badge ${msg.active ? 'admin-badge-active' : 'admin-badge-inactive'}`}
                      >
                        {msg.active ? '● Active' : '○ Inactive'}
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Delete this message?')) deleteMessage(msg.id);
                        }}
                        className="admin-btn-delete"
                        title="Delete"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Toast */}
      {toast && <div className="admin-toast">{toast}</div>}
    </div>
  );
}
