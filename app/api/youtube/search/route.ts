import { NextRequest, NextResponse } from "next/server";

type YouTubeItem = {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
  };
};
type YouTubeResponse = { items?: YouTubeItem[]; error?: { message?: string; errors?: { reason?: string }[] } };

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2) return NextResponse.json({ items: [] });
  if (query.length > 100) return NextResponse.json({ error: "Search text is too long." }, { status: 400 });
  const key = process.env.YOUTUBE_DATA_API_KEY;
  if (!key) return NextResponse.json({ error: "YouTube search is not configured yet. Add YOUTUBE_DATA_API_KEY to the Bamenya Vercel project environment variables." }, { status: 503 });
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet"); url.searchParams.set("type", "video"); url.searchParams.set("videoEmbeddable", "true"); url.searchParams.set("maxResults", "12"); url.searchParams.set("q", query); url.searchParams.set("key", key);
    const response = await fetch(url, { next: { revalidate: 60 } });
    const data = await response.json() as YouTubeResponse;
    if (!response.ok) { const reason = data.error?.errors?.[0]?.reason; return NextResponse.json({ error: reason === "quotaExceeded" ? "YouTube search quota has been reached. Try again later." : data.error?.message || "YouTube search failed." }, { status: response.status }); }
    const items = (data.items || []).map((item) => ({ videoId: item.id?.videoId, title: item.snippet?.title || "Untitled video", channelTitle: item.snippet?.channelTitle || "YouTube creator", thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || "" })).filter((item) => item.videoId && item.thumbnail);
    return NextResponse.json({ items });
  } catch { return NextResponse.json({ error: "Could not reach YouTube. Please try again." }, { status: 502 }); }
}
