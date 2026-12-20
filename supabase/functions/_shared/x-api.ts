/**
 * X API v2 (official, pay-per-use) for the X feeds. Replaces twitterapi.io, which shut down on 19 Dec 2026.
 *
 * Responses are reshaped into the twitterapi.io tweet shape the feeds already read
 * (id, url, text, createdAt, author{name,userName,profilePicture}, likeCount, retweetCount,
 * isRetweet, isReply, retweeted_tweet, quoted_tweet, entities.urls, extendedEntities.media),
 * so mapping, rules and Discord alerts stay unchanged.
 *
 * Billing: X charges per post returned (not per request) and counts a post once per UTC day,
 * so frequent runs that find nothing new cost (almost) nothing.
 * Secret: X_API_BEARER_TOKEN (Supabase Edge Function secret, never in the repo).
 */

const API = "https://api.x.com/2";
const BEARER = Deno.env.get("X_API_BEARER_TOKEN") || "";

/** Recent search only reaches 7 days back; start_time must also be a little in the past. */
const SEARCH_WINDOW_SECONDS = 7 * 24 * 60 * 60 - 5 * 60;
const MIN_LAG_SECONDS = 30;
export const X_PAGE_SIZE = 100;

const TWEET_FIELDS =
  "created_at,public_metrics,entities,attachments,referenced_tweets,note_tweet,author_id,in_reply_to_user_id";
const EXPANSIONS =
  "author_id,attachments.media_keys,referenced_tweets.id,referenced_tweets.id.author_id,referenced_tweets.id.attachments.media_keys";
const USER_FIELDS = "name,username,profile_image_url";
const MEDIA_FIELDS = "type,url,preview_image_url,width,height";

export class XApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function hasXApiToken() {
  return BEARER.length > 0;
}

type V2Tweet = {
  id: string;
  text?: string;
  created_at?: string;
  author_id?: string;
  in_reply_to_user_id?: string;
  public_metrics?: { like_count?: number; retweet_count?: number };
  entities?: { urls?: Record<string, unknown>[] } & Record<string, unknown>;
  note_tweet?: { text?: string; entities?: { urls?: Record<string, unknown>[] } & Record<string, unknown> };
  attachments?: { media_keys?: string[] };
  referenced_tweets?: { type: "retweeted" | "quoted" | "replied_to"; id: string }[];
};
type V2User = { id: string; name?: string; username?: string; profile_image_url?: string };
type V2Media = { media_key: string; type?: string; url?: string; preview_image_url?: string; width?: number; height?: number };
type V2Response = {
  data?: V2Tweet[] | V2User;
  includes?: { users?: V2User[]; media?: V2Media[]; tweets?: V2Tweet[] };
  meta?: { result_count?: number; next_token?: string };
  errors?: { message?: string; detail?: string; title?: string }[];
  title?: string;
  detail?: string;
};

/** twitterapi.io-shaped tweet (only the fields the feeds read). */
export type ShapedTweet = {
  id: string;
  url: string;
  text: string;
  createdAt?: string;
  likeCount?: number;
  retweetCount?: number;
  author: { name?: string; userName?: string; profilePicture?: string };
  isRetweet: boolean;
  isReply: boolean;
  retweeted_tweet: ShapedTweet | null;
  quoted_tweet: ShapedTweet | null;
  entities: Record<string, unknown>;
  extendedEntities: { media: Record<string, unknown>[] };
  [key: string]: unknown;
};

export type XPage = { tweets: ShapedTweet[]; has_next_page: boolean; next_cursor: string };

function toRfc3339(unix: number) {
  return new Date(unix * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Clamps a start time into the window recent search accepts. */
export function searchStartTime(sinceUnix: number) {
  const now = Math.floor(Date.now() / 1000);
  return toRfc3339(Math.min(Math.max(sinceUnix, now - SEARCH_WINDOW_SECONDS), now - MIN_LAG_SECONDS));
}

async function call(path: string, params: Record<string, string>): Promise<V2Response> {
  if (!BEARER) throw new XApiError("X_API_BEARER_TOKEN is not set", 401);
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ""));
  let res: Response;
  try {
    res = await fetch(`${API}${path}?${qs}`, { headers: { Authorization: `Bearer ${BEARER}` } });
  } catch (err) {
    throw new XApiError(`X API network: ${err instanceof Error ? err.message : String(err)}`, 0);
  }
  const body = (await res.json().catch(() => ({}))) as V2Response;
  if (!res.ok) {
    const first = body.errors?.[0];
    const msg = body.detail || body.title || first?.detail || first?.message || `HTTP ${res.status}`;
    throw new XApiError(`X API ${res.status}: ${msg}`, res.status);
  }
  return body;
}

function shape(t: V2Tweet, inc: NonNullable<V2Response["includes"]>, depth = 0): ShapedTweet {
  const user = (inc.users ?? []).find((u) => u.id === t.author_id);
  const username = user?.username ?? "";
  const mediaByKey = new Map((inc.media ?? []).map((m) => [m.media_key, m]));
  const entities = (t.note_tweet?.entities ?? t.entities ?? {}) as Record<string, unknown>;
  const allUrls = Array.isArray(entities.urls) ? (entities.urls as Record<string, unknown>[]) : [];
  // Media t.co links sit in entities.urls with a media_key; they belong to the media item (as twitterapi.io had it).
  const mediaLink = new Map<string, string>();
  for (const u of [...(t.entities?.urls ?? []), ...allUrls]) {
    if (typeof u.media_key === "string" && typeof u.url === "string") mediaLink.set(u.media_key, u.url);
  }
  const media = (t.attachments?.media_keys ?? [])
    .map((k) => mediaByKey.get(k))
    .filter((m): m is V2Media => Boolean(m))
    .map((m) => ({
      type: m.type,
      media_url_https: m.url ?? m.preview_image_url ?? null,
      ...(mediaLink.has(m.media_key) ? { url: mediaLink.get(m.media_key) } : {}),
      original_info: { width: m.width ?? 0, height: m.height ?? 0 },
      media_key: m.media_key,
    }))
    .filter((m) => typeof m.media_url_https === "string");

  const ref = (type: string) => t.referenced_tweets?.find((r) => r.type === type)?.id;
  const nested = (id: string | undefined) => {
    if (!id || depth > 0) return null;
    const found = (inc.tweets ?? []).find((x) => x.id === id);
    return found ? shape(found, inc, depth + 1) : null;
  };
  const retweeted = nested(ref("retweeted"));
  const quoted = nested(ref("quoted"));

  return {
    id: t.id,
    url: username ? `https://x.com/${username}/status/${t.id}` : `https://x.com/i/status/${t.id}`,
    text: t.note_tweet?.text ?? t.text ?? "",
    createdAt: t.created_at,
    likeCount: t.public_metrics?.like_count,
    retweetCount: t.public_metrics?.retweet_count,
    author: { name: user?.name, userName: user?.username, profilePicture: user?.profile_image_url },
    isRetweet: Boolean(ref("retweeted")),
    isReply: Boolean(ref("replied_to") || t.in_reply_to_user_id),
    retweeted_tweet: retweeted,
    quoted_tweet: quoted,
    entities: { ...entities, urls: allUrls.filter((u) => typeof u.media_key !== "string") },
    extendedEntities: { media },
  };
}

function toPage(body: V2Response): XPage {
  const list = Array.isArray(body.data) ? body.data : [];
  const inc = body.includes ?? {};
  const next = body.meta?.next_token ?? "";
  return { tweets: list.map((t) => shape(t, inc)), has_next_page: next !== "", next_cursor: next };
}

const FIELDS = {
  "tweet.fields": TWEET_FIELDS,
  expansions: EXPANSIONS,
  "user.fields": USER_FIELDS,
  "media.fields": MEDIA_FIELDS,
};

/** Recent search (last 7 days), newest first. `query` uses X v2 operators, e.g. `from:x -is:reply`. */
export async function searchRecent(query: string, sinceUnix: number, cursor: string): Promise<XPage> {
  return toPage(
    await call("/tweets/search/recent", {
      query,
      start_time: searchStartTime(sinceUnix),
      max_results: String(X_PAGE_SIZE),
      next_token: cursor,
      ...FIELDS,
    }),
  );
}

const userIds = new Map<string, string>();

/** User id for a username (one paid user read per cold start). */
export async function userIdFor(username: string): Promise<string> {
  const cached = userIds.get(username.toLowerCase());
  if (cached) return cached;
  const body = await call(`/users/by/username/${encodeURIComponent(username)}`, {});
  const user = body.data as V2User | undefined;
  if (!user?.id) throw new XApiError(`X API: user ${username} not found`, 404);
  userIds.set(username.toLowerCase(), user.id);
  return user.id;
}

/** The account's own timeline (no replies), newest first. */
export async function userTweets(userId: string, cursor: string): Promise<XPage> {
  return toPage(
    await call(`/users/${userId}/tweets`, {
      exclude: "replies",
      max_results: String(X_PAGE_SIZE),
      pagination_token: cursor,
      ...FIELDS,
    }),
  );
}

/** Usage counters of the X project (numbers only). */
export async function usage(): Promise<Record<string, unknown>> {
  const body = (await call("/usage/tweets", {})) as Record<string, unknown>;
  return (body.data ?? body) as Record<string, unknown>;
}
