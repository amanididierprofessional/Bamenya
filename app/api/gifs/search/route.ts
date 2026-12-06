import { NextRequest, NextResponse } from "next/server";

type TenorResult = {
  id: string;
  content_description?: string;
  media_formats?: {
    gif?: { url?: string };
    tinygif?: { url?: string };
    mediumgif?: { url?: string };
  };
};

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 80) || "";
  const key = process.env.TENOR_API_KEY;
  if (!key) return NextResponse.json({ error: "GIF search is not configured yet. Add TENOR_API_KEY to the Bamenya Vercel project environment variables." }, { status: 503 });
  try {
    const endpoint = query.length >= 2 ? "search" : "featured";
    const url = new URL(`https://tenor.googleapis.com/v2/${endpoint}`);
    url.searchParams.set("key", key);
    url.searchParams.set("client_key", "bamenya");
    url.searchParams.set("limit", "24");
    url.searchParams.set("media_filter", "gif,tinygif,mediumgif");
    url.searchParams.set("contentfilter", "high");
    url.searchParams.set("country", "RW");
    url.searchParams.set("locale", "en_RW");
    if (query.length >= 2) url.searchParams.set("q", query);
    const response = await fetch(url, { next: { revalidate: 120 } });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data.error?.message || "Tenor GIF search failed." }, { status: response.status });
    const items = ((data.results || []) as TenorResult[]).map(item => ({
      id: item.id,
      title: item.content_description || "GIF reaction",
      url: item.media_formats?.gif?.url || item.media_formats?.mediumgif?.url || "",
      preview: item.media_formats?.tinygif?.url || item.media_formats?.mediumgif?.url || item.media_formats?.gif?.url || ""
    })).filter(item => item.id && item.url && item.preview);
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ error: "Could not reach the GIF library. Please try again." }, { status: 502 });
  }
}
