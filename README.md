# Vibeboard

A retro split-flap display for your office TV. Cycles through messages with authentic mechanical animations, backed by a real-time admin panel and Spotify integration.

Originally forked from [magnum6actual/flipoff](https://github.com/magnum6actual/flipoff).

## What it does

- **Split-flap board** — fullscreen display that cycles through messages with scramble animations and clacking sounds
- **Admin panel** — add, edit, toggle, and bulk-delete messages from a web UI (protected by Clerk auth)
- **Spotify player** — embedded player on the display, with playlist search in admin
- **Real-time updates** — change a message or playlist in admin, the TV picks it up within 30 seconds

## Stack

- **Next.js** (App Router)
- **Supabase** (messages + settings storage)
- **Clerk** (auth for admin panel)
- **Spotify Web API** (playlist search)
- **Vercel** (hosting)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/your-org/vibeboard.git
cd vibeboard
npm install
```

### 2. Create a Supabase project

Create a project at [supabase.com](https://supabase.com), then run this SQL in the SQL Editor:

```sql
CREATE TABLE messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  lines text[] NOT NULL,
  sort_order int DEFAULT 0,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read active messages"
  ON messages FOR SELECT
  USING (active = true);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read settings"
  ON settings FOR SELECT
  USING (true);
```

### 3. Create a Clerk application

Sign up at [clerk.com](https://clerk.com), create an app, and enable Email sign-in. The admin panel (`/admin`) is protected by Clerk — only signed-in users can manage messages.

### 4. Create a Spotify developer app (optional)

For playlist search in the admin panel:

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)
2. Create an app, enable **Web API**
3. Grab the Client ID and Client Secret

Without this, you can still paste Spotify URLs directly in the admin panel.

### 5. Set up environment variables

```bash
cp .env.example .env.local
```

Fill in the values from Supabase (Settings → API), Clerk (API Keys), and Spotify (Dashboard → your app).

### 6. Run locally

```bash
npm run dev
```

- **Display:** [http://localhost:3000](http://localhost:3000)
- **Admin:** [http://localhost:3000/admin](http://localhost:3000/admin)

### 7. Deploy to Vercel

```bash
npm i -g vercel
vercel --prod
```

Add the same environment variables in the Vercel dashboard under Settings → Environment Variables.

## How it works

The display page fetches messages from Supabase and cycles through them with a split-flap animation. Each tile independently scrambles through random characters with colored backgrounds before landing on the target character.

The admin panel uses Clerk for auth and writes to Supabase via server-side API routes (using the service role key). The display polls Supabase every 30 seconds for changes.

When Spotify is active, the flap sound automatically drops to 15% volume.

## Keyboard shortcuts (display page)

| Key | Action |
|-----|--------|
| `Enter` / `Space` / `→` | Next message |
| `←` | Previous message |
| `F` | Toggle fullscreen |
| `M` | Toggle mute |

## Customisation

Edit `src/lib/constants.ts` to change:

- **Grid size** — `GRID_COLS` (default 22) and `GRID_ROWS` (default 5)
- **Animation timing** — `SCRAMBLE_DURATION`, `STAGGER_DELAY`, etc.
- **Colors** — `SCRAMBLE_COLORS` and `ACCENT_COLORS`

## Roadmap

- [ ] Channels — group messages into sets, show one channel at a time
- [ ] Live datafeeds — pull from external APIs as channels
- [ ] Clerk 2FA + allowlist

## License

MIT
