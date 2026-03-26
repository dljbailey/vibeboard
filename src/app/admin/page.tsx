'use client';

import { useEffect, useState } from 'react';
import { UserButton } from '@clerk/nextjs';
import { GRID_COLS, GRID_ROWS } from '@/lib/constants';

type Message = {
  id: string;
  lines: string[];
  sort_order: number;
  active: boolean;
};

export default function AdminPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLines, setEditLines] = useState<string[]>([]);

  // Fetch all messages (including inactive) via API route
  async function loadMessages() {
    const res = await fetch('/api/messages');
    const data = await res.json();
    setMessages(data);
    setLoading(false);
  }

  useEffect(() => {
    loadMessages();
  }, []);

  async function saveMessage(id: string, lines: string[], active: boolean) {
    await fetch('/api/messages', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, lines, active }),
    });
    loadMessages();
    setEditingId(null);
  }

  async function addMessage() {
    const lines = Array.from({ length: GRID_ROWS }, () => '');
    await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines }),
    });
    loadMessages();
  }

  async function deleteMessage(id: string) {
    await fetch('/api/messages', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    loadMessages();
  }

  function startEdit(msg: Message) {
    setEditingId(msg.id);
    // Ensure we always have exactly GRID_ROWS lines
    const lines = [...msg.lines];
    while (lines.length < GRID_ROWS) lines.push('');
    setEditLines(lines.slice(0, GRID_ROWS));
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-neutral-800">
        <h1 className="text-xl font-bold tracking-tight">
          FlipOff. <span className="text-neutral-500 font-normal text-sm">Admin</span>
        </h1>
        <UserButton />
      </header>

      {/* Content */}
      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <p className="text-neutral-400">
            {messages.filter((m) => m.active).length} active messages
          </p>
          <button
            onClick={addMessage}
            className="bg-white text-black px-4 py-2 rounded-lg text-sm font-semibold hover:bg-neutral-200 transition"
          >
            + Add message
          </button>
        </div>

        <div className="space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`border rounded-xl p-4 transition ${
                msg.active
                  ? 'border-neutral-700 bg-neutral-900'
                  : 'border-neutral-800 bg-neutral-900/50 opacity-50'
              }`}
            >
              {editingId === msg.id ? (
                /* ─── Edit mode ─── */
                <div className="space-y-2">
                  <p className="text-xs text-neutral-500 mb-2">
                    {GRID_ROWS} rows × {GRID_COLS} chars max per row
                  </p>
                  {editLines.map((line, i) => (
                    <input
                      key={i}
                      type="text"
                      maxLength={GRID_COLS}
                      value={line}
                      onChange={(e) => {
                        const updated = [...editLines];
                        updated[i] = e.target.value.toUpperCase();
                        setEditLines(updated);
                      }}
                      placeholder={`Row ${i + 1}`}
                      className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-neutral-500"
                    />
                  ))}
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => saveMessage(msg.id, editLines, msg.active)}
                      className="bg-white text-black px-4 py-1.5 rounded-lg text-sm font-semibold hover:bg-neutral-200"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-neutral-400 px-4 py-1.5 text-sm hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                /* ─── View mode ─── */
                <div className="flex items-start justify-between">
                  <div
                    className="font-mono text-sm leading-relaxed cursor-pointer flex-1"
                    onClick={() => startEdit(msg)}
                  >
                    {msg.lines
                      .filter((l) => l.trim())
                      .map((line, i) => (
                        <div key={i} className="text-neutral-300">
                          {line}
                        </div>
                      ))}
                    {msg.lines.every((l) => !l.trim()) && (
                      <div className="text-neutral-600 italic">Empty — click to edit</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 ml-4 shrink-0">
                    <button
                      onClick={() =>
                        saveMessage(msg.id, msg.lines, !msg.active)
                      }
                      className={`text-xs px-3 py-1 rounded-full border transition ${
                        msg.active
                          ? 'border-green-800 text-green-400 hover:bg-green-900/30'
                          : 'border-neutral-700 text-neutral-500 hover:bg-neutral-800'
                      }`}
                    >
                      {msg.active ? 'Active' : 'Inactive'}
                    </button>
                    <button
                      onClick={() => startEdit(msg)}
                      className="text-neutral-500 hover:text-white text-sm px-2"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        if (confirm('Delete this message?'))
                          deleteMessage(msg.id);
                      }}
                      className="text-neutral-600 hover:text-red-400 text-sm px-2"
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
