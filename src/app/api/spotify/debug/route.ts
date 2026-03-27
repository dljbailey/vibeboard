import { NextResponse } from 'next/server';

export async function GET() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  const diag = {
    clientIdPresent: !!clientId,
    clientIdLength: clientId?.length ?? 0,
    clientIdPrefix: clientId?.substring(0, 6) ?? 'MISSING',
    clientSecretPresent: !!clientSecret,
    clientSecretLength: clientSecret?.length ?? 0,
    clientSecretPrefix: clientSecret?.substring(0, 6) ?? 'MISSING',
  };

  // Try to get a token
  if (clientId && clientSecret) {
    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        },
        body: 'grant_type=client_credentials',
      });
      const body = await res.text();
      return NextResponse.json({ ...diag, tokenStatus: res.status, tokenResponse: body });
    } catch (e) {
      return NextResponse.json({ ...diag, tokenError: String(e) });
    }
  }

  return NextResponse.json(diag);
}
