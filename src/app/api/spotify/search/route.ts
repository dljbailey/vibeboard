import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';

let cachedToken: { token: string; expires: number } | null = null;

async function getSpotifyToken() {
  if (cachedToken && Date.now() < cachedToken.expires) {
    return cachedToken.token;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(`Missing Spotify credentials: ID=${clientId ? clientId.substring(0, 6) + '...' : 'MISSING'} (${(clientId || '').length} chars), Secret=${clientSecret ? clientSecret.substring(0, 6) + '...' : 'MISSING'} (${(clientSecret || '').length} chars)`);
  }

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
    },
    body: 'grant_type=client_credentials',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Spotify token request failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expires: Date.now() + (data.expires_in - 60) * 1000,
  };
  return cachedToken.token;
}

export async function GET(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q');
  if (!q) return NextResponse.json({ error: 'Missing query' }, { status: 400 });

  let token: string;
  try {
    token = await getSpotifyToken();
  } catch (e) {
    return NextResponse.json({ error: 'Spotify auth failed', detail: String(e) }, { status: 500 });
  }

  if (!token) {
    return NextResponse.json({ error: 'No Spotify token — check SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET env vars' }, { status: 500 });
  }

  const res = await fetch(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=playlist,album&limit=10`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (!res.ok) {
    const errBody = await res.text();
    return NextResponse.json({ error: 'Spotify API error', status: res.status, detail: errBody }, { status: 502 });
  }

  const data = await res.json();

  // Flatten playlists and albums into a simple list
  const results = [
    ...(data.playlists?.items || []).map((p: Record<string, unknown>) => ({
      id: p.id,
      name: p.name,
      type: 'playlist',
      owner: (p.owner as Record<string, unknown>)?.display_name || '',
      image: ((p.images as Record<string, unknown>[]) || [])[0]?.url || '',
      embedUrl: `https://open.spotify.com/embed/playlist/${p.id}?utm_source=generator&theme=0`,
    })),
    ...(data.albums?.items || []).map((a: Record<string, unknown>) => ({
      id: a.id,
      name: a.name,
      type: 'album',
      owner: ((a.artists as Record<string, unknown>[]) || []).map((ar) => ar.name).join(', '),
      image: ((a.images as Record<string, unknown>[]) || [])[0]?.url || '',
      embedUrl: `https://open.spotify.com/embed/album/${a.id}?utm_source=generator&theme=0`,
    })),
  ];

  return NextResponse.json(results);
}
