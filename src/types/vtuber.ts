/**
 * Mild-R content types
 * Shape follows: doc/vtuber-data-schema.md
 */

export interface SocialLink {
  id: string;
  platform:
    | "youtube"
    | "x"
    | "tiktok"
    | "facebook"
    | "discord"
    | "twitch"
    | "other";
  label: string;
  url: string;
  handle?: string;
}

export interface HashtagGroup {
  id: string;
  category: "general" | "art" | "meme" | "fan" | "other";
  tags: string[];
}

/** Credited person (illustrator, rigger, BGM, etc.) */
export interface CreditPerson {
  name: string;
  handle?: string;
  url?: string;
  /** Public URL path under /public */
  image?: string;
}

/** Extra staff credit beyond mama/papa */
export interface StaffCredit extends CreditPerson {
  id: string;
  /** Display role, e.g. "BGM1", "Logo & Overlay" */
  role: string;
  roleLocal?: string;
}

/** Eye companions (LoVe) */
export interface CharacterCompanion {
  id: string;
  name: string;
  nameLocal?: string;
  /** From viewer's perspective of the character art */
  side: "left" | "right";
  personality?: string;
  description?: string;
}

/** A later outfit (new costume set) with its own credits, shown under the debut team in About. */
export interface CharacterOutfit {
  id: string;
  /** Chip text, e.g. "ชุดใหม่" */
  label: string;
  name: string;
  /** Release day `YYYY-MM-DD` (Asia/Bangkok) */
  releasedAt: string;
  /** Full image + thumbnail under /public */
  image: string;
  thumb: string;
  imageAlt: string;
  /** Head-and-shoulders crop for the About profile card (same framing as the debut photo) */
  profileImage?: string;
  /** Outfit reveal stream */
  liveUrl?: string;
  /** Post that first showed the outfit */
  sourceUrl?: string;
  credits: StaffCredit[];
}

export interface CharacterDesign {
  illustrator: CreditPerson;
  rigger: CreditPerson;
  /** Mama / Papa nicknames (optional labels) */
  illustratorLabel?: string;
  riggerLabel?: string;
  /** What Mama / Papa made, shown under the name (Thai) */
  illustratorRoleLocal?: string;
  riggerRoleLocal?: string;
  credits?: StaffCredit[];
  /** Group label for eye companions */
  companionGroupName?: string;
  companionGroupNameLocal?: string;
  /** One-line caption for the companion group */
  companionGroupTagline?: string;
  companions?: CharacterCompanion[];
  /** Debut set label in the team box when `outfits` exist */
  debutOutfitLabel?: string;
  /** New outfits after the debut model, newest last */
  outfits?: CharacterOutfit[];
  notes?: string;
}

export interface LoreBlock {
  summary: string;
  theme?: string;
  /** Pull quote for the STORY box (home · About) */
  quote?: string;
  paragraphs: string[];
  chapters?: Array<{
    id: string;
    title: string;
    body: string;
  }>;
}

export interface FanIdentity {
  fanName: string;
  fanNameEn?: string;
  oshiMark: string;
  greetingToFans?: string;
}

export interface MembershipPerk {
  icon: string;
  label: string;
}

export interface MembershipTier {
  id: string;
  name: string;
  /** Monthly price on YouTube (THB) */
  priceThb: number;
  /** Perks added at this tier; higher tiers include every lower tier. */
  perks: MembershipPerk[];
}

export interface MembershipBadge {
  id: string;
  src: string;
  /** Membership duration that unlocks the badge */
  label: string;
}

export interface MembershipEmoji {
  id: string;
  src: string;
  alt: string;
}

export interface MembershipInfo {
  title: string;
  description: string;
  joinUrl: string;
  introVideoUrl?: string;
  tiers: MembershipTier[];
  badges: MembershipBadge[];
  emojis: MembershipEmoji[];
}

export interface ParallaxLayer {
  id: string;
  /** Public URL path under /public (omit the `public` segment) */
  src: string;
  /** GSAP scroll parallax factor (<1 farther / slower, >1 closer / faster) */
  speed: number;
  alt?: string;
  zIndex?: number;
}

export type GalleryTileSize = "sm" | "md" | "lg" | "tall" | "wide";

export interface GalleryItem {
  id: string;
  src: string;
  /** Smaller webp for grid tiles (written by scripts/sync-gallery.ts); the lightbox uses `src`. */
  thumb?: string;
  alt: string;
  caption?: string;
  credit?: string;
  /** Bento span preset */
  size?: GalleryTileSize;
  /** Intrinsic pixel size (mobile masonry keeps the real aspect ratio). */
  width?: number;
  height?: number;
  /** When true, item is sorted after the rest of the board. */
  loadOnDemand?: boolean;
  /**
   * Not in gallery.json: "x" = Mild-R's X posts (src/lib/x-gallery.ts),
   * "upload" = uploaded at /admin/moments (src/lib/moment-photos.ts).
   */
  source?: "x" | "upload";
  /** ISO time: the X post, or when the photo was uploaded. Moments sorts by it. */
  postedAt?: string;
  /** Link to the X post (source "x"). */
  postUrl?: string;
}

/** Fan-submitted / community art (separate from official archive gallery) */
export interface FanArtItem extends GalleryItem {
  artist: {
    name: string;
    handle?: string;
    url?: string;
  };
}

export interface VtuberBasic {
  name: string;
  nameLocal?: string;
  unit: string;
  agency: string;
  greeting: string;
  catchphrase?: string;
  /** Home hero · one-time "tap me" bubble (once per visit). */
  tapHint?: string;
  /** Home hero · lines the bubble picks from on each tap — the first one always shows on tap 1. */
  tapLines?: string[];
  /** Home hero · secret line on every 12th tap (12 Dec). */
  tapSecret?: string;
  /** Home hero · "she noticed you" box — mouse resting on her, or no tap yet on a phone. Default "…". */
  tapIdle?: string;
  /**
   * Home hero · mouse rubbed left–right over her head. A list = one line per pat
   * (1st pat → [0], 2nd → [1] …); the last line repeats from then on.
   */
  tapPat?: string | string[];
  debutDate: string;
  /** Species / identity tag, e.g. "Mutant" */
  species?: string;
  /** Thai label for the species, e.g. "มนุษย์กลายพันธุ์" */
  speciesLocal?: string;
  /** Height in centimeters */
  heightCm?: number;
  /** Month-day without year, ISO-ish `MM-DD` */
  birthday?: string;
  /** Human label, e.g. "12 Dec" */
  birthdayLabel?: string;
  likes?: string[];
  dislikes?: string[];
  originalSong?: {
    title: string;
    titleEn?: string;
    url?: string;
    releasedAt?: string;
    /** Fun fact / lyric note */
    note?: string;
  };
}

export type ProjectStatus = "upcoming" | "active" | "ended";

export interface ProjectCta {
  label: string;
  url: string;
}

/** Promo / campaign project (Cafe, MV, …) listed under /projects */
export interface ProjectItem {
  id: string;
  slug: string;
  title: string;
  titleLocal?: string;
  summary: string;
  /** Optional: without one, cards and the detail page show a "เร็ว ๆ นี้" placeholder. */
  cover?: string;
  status: ProjectStatus;
  /** Campaign / release year shown on project cards */
  year?: number;
  category: string;
  highlights?: string[];
  body: string[];
  /** Primary CTA (backwards compatible) */
  cta?: ProjectCta;
  /** Extra CTAs — rendered with `cta` when present */
  ctas?: ProjectCta[];
  /** Optional YouTube watch URL (e.g. MV pages) */
  youtubeUrl?: string;
  /** Last line of the project card: what opening it gives (ดูคลิป · ดาวน์โหลดเกม …). */
  cardAction?: string;
  /** Labelled facts under the hero (แนวเกม · ความยาว · รองรับ …). */
  facts?: ProjectFact[];
  /** Title of the story teaser box over `body` (e.g. "เรื่องย่อ"); default "เกี่ยวกับโปรเจกต์". */
  bodyTitle?: string;
  /** One mint note under the story teaser (e.g. a content note). */
  notice?: string;
  /** Characters teaser (name + role; no pictures yet). */
  cast?: ProjectCastMember[];
  /** Teaser cards (e.g. what is in the cafe): title, one line, small tag. */
  teaserCards?: ProjectTeaserCard[];
  /** Title of the teaser cards box (default "ไฮไลต์"). */
  teaserCardsTitle?: string;
  /** Small note on the right of the teaser cards box. */
  teaserCardsNote?: string;
  /** Credits list (role → names); the page lists all of them in a scrolling box. */
  credits?: ProjectCredit[];
  /** "ดูแบบเต็ม" box: where the full thing is. No actions = shows "เร็ว ๆ นี้". */
  full?: ProjectFull;
  /** Other versions of the main clip (e.g. Instrumental): tabs under the player. */
  moreVideos?: ProjectVideo[];
  /** Song lyrics: one string, lines split by "\n", verses by a blank line. Shown only when set. */
  lyrics?: string;
}

/** One labelled fact on a project page. */
export interface ProjectFact {
  label: string;
  value: string;
}

/** One character in a project's teaser. */
export interface ProjectCastMember {
  name: string;
  role?: string;
  /** Square portrait (head + shoulders, transparent background). None = icon placeholder. */
  image?: string;
}

/** One teaser card: title, one line of text, small tag. */
export interface ProjectTeaserCard {
  title: string;
  text: string;
  tag?: string;
}

/** The "ดูแบบเต็ม" box: 1st action = main button, 2nd = outline, rest = text links. */
export interface ProjectFull {
  /** Small line above the title (default "ดูแบบเต็ม"). */
  eyebrow?: string;
  title: string;
  sub?: string;
  actions: ProjectCta[];
}

/** Another YouTube clip of the project. */
export interface ProjectVideo {
  label: string;
  url: string;
  /** "15 Dec 2024" (English dates). */
  date?: string;
}

/** One credit row: role → names. */
export interface ProjectCredit {
  role: string;
  names: string;
}

/** Fan-facing calendar event (collab, cafe, stage, …) */
export type CalendarEventStatus = "upcoming" | "ongoing" | "ended";
export type CalendarEventFormat = "offline" | "online" | "campaign";
export type CalendarEventTheme =
  | "birthday"
  | "christmas"
  | "contest"
  | "debut"
  | "expo"
  | "fan-meet"
  | "gaming"
  | "halloween"
  | "music"
  | "songkran"
  | "valentine";

/** What kind of event this is: sets the /events filter, the detail page's section order and its main button. */
export type EventKind = "live" | "stage" | "meet" | "campaign";

/** One line on Mild-R's part in the event (shown on cards and the detail page). */
export interface EventMildRRole {
  label: string;
  note?: string;
}

/** A ticket type; `earlyPrice` = the Early Bird price when that round sells it. */
export interface EventTicket {
  name: string;
  note?: string;
  price: number;
  earlyPrice?: number;
}

export type EventHighlightIcon = "users" | "camera" | "game" | "gift" | "ticket" | "star" | "mic" | "play";

/** "มีอะไรในงาน" item, or one step of "วิธีร่วม" for campaigns. */
export interface EventHighlight {
  title: string;
  text: string;
  icon?: EventHighlightIcon;
}

/** One product in an event's goods zone. Text follows the shop page. */
export interface EventGoodsItem {
  /** Full product name as the shop lists it. */
  name: string;
  /** Short name for the picker and the buy button. */
  shortName: string;
  price: number;
  /** "ชิ้นละ" / "เซตละ", as the shop writes it. */
  priceUnit: string;
  image: string;
  thumb: string;
  /** Product page on the shop. */
  url: string;
  badge?: string;
  /** Lines above the name (e.g. the set's tagline). */
  intro?: string[];
  details: string[];
  /** One line for the picker row. */
  summary: string;
  /** What a set contains; no price = only in the set. */
  includes?: { name: string; price?: number; note?: string; /** Shop page of this piece (`perPiece`). */ url?: string }[];
  /**
   * Each piece in `includes` is sold on its own: the picker and the price line show every
   * piece's price ("250 · 690"), and the pieces show as cards (name, `note`, price). When every
   * piece has its own `url`, each card has its own buy button in place of the item's one.
   */
  perPiece?: boolean;
  /** Lines under `includes`. */
  footnotes?: string[];
}

/** Goods zone on the event page (pick an item, see it, buy on the shop). */
export interface EventGoods {
  title: string;
  shop: string;
  items: EventGoodsItem[];
  notesTitle?: string;
  notes?: string[];
}

export interface CalendarEvent {
  id: string;
  kind: EventKind;
  mildR?: EventMildRRole;
  /** Ticket table (meet events). */
  tickets?: EventTicket[];
  /** Line under the ticket table, e.g. what the Special room includes. */
  ticketsNote?: string;
  /** Merch / goods zone; its shop pages stay out of the post gallery. */
  goods?: EventGoods;
  /** Ticket shop; when set the main button becomes "ซื้อบัตร". */
  ticketUrl?: string;
  highlights?: EventHighlight[];
  /** Campaigns: how to take part, in order. */
  steps?: EventHighlight[];
  title: string;
  titleLocal?: string;
  /** ISO date YYYY-MM-DD */
  date: string;
  endDate?: string;
  timeLabel?: string;
  venue?: string;
  platform?: string;
  format: CalendarEventFormat;
  themes: CalendarEventTheme[];
  url?: string;
  sources?: { label: string; url: string }[];
  /** Derived from date/endDate (Bangkok) by `resolveEventsBoard`; not stored in JSON. */
  status: CalendarEventStatus;
  /** Derived with `status`: days left (ongoing, today counts) or days until start (upcoming). */
  statusDays?: number;
  summary?: string;
  /** Long-form paragraphs for /events/[id] */
  details?: string[];
  /** Dated slots — fan meets, stage times, live vs. campaign dates */
  schedule?: CalendarEventScheduleItem[];
  /** Caveats shown on the detail page (e.g. what the sources do not confirm) */
  notes?: string[];
  /** Cover image path under /public */
  cover: string;
  coverAlt?: string;
  /** Additional local images shown in the event details */
  images?: { src: string; alt: string }[];
  /** Archive images in event-gallery.json; filled by `getEventsBoard`. */
  galleryCount?: number;
  /** YouTube lives tied to the event, resolved from Supabase on /events/[id]. */
  lives?: CalendarEventLiveRef[];
}

export type EventVideoKind = "live" | "video";

/** Optional fields are the fallback when the video is not in Supabase. */
export interface CalendarEventLiveRef {
  videoId: string;
  /** Omitted = "live"; "video" is an uploaded clip such as a stage recording. */
  kind?: EventVideoKind;
  title?: string;
  /** ISO date YYYY-MM-DD (Bangkok) */
  date?: string;
  /** e.g. "20:00" */
  time?: string;
  channel?: string;
}

/** A linked live ready to render on /events/[id]. */
export interface EventLive {
  videoId: string;
  kind: EventVideoKind;
  title: string;
  url: string;
  cover: string;
  channelName?: string;
  date?: string;
  time?: string;
  durationLabel?: string;
  views?: number;
}

export interface CalendarEventScheduleItem {
  /** ISO date YYYY-MM-DD */
  date: string;
  endDate?: string;
  /** e.g. "16:00–17:00 น." */
  time?: string;
  label: string;
  note?: string;
}

/** `events.json` row — `status` is derived at request time. */
/** One ticket type of a fan meet (from the ticket shop). */
export interface EventMeetTicketType {
  name: string;
  /** "normal" rounds are the group rounds, "special" the one-talent rounds. */
  kind: EventMeetKind;
  price: number;
  /** e.g. "คุย 60 วินาที" */
  talk: string;
  includes?: string[];
  /** ISO date-time (Bangkok) the type goes on sale. */
  saleStart: string;
  /** Last sale day (YYYY-MM-DD) when the type has one, e.g. Early Bird. */
  saleEnd?: string;
}

export type EventMeetKind = "normal" | "special";

export interface EventMeetRound {
  n: number;
  /** "HH:MM" Bangkok */
  start: string;
  end: string;
  kind: EventMeetKind;
  talents: string[];
}

export interface EventMeetTalent {
  name: string;
  /** Generation, e.g. "Lumina-World-End". The page groups talents by it, in file order. */
  gen?: string;
  /** Picture under /public; the page shows initials until the file exists. */
  avatar?: string;
}

/** Ticket types + meet rounds per talent: `/events/[id]/tickets`. Stored in event-meets.json. */
export interface EventMeet {
  sourceLabel: string;
  sourceUrl: string;
  /** When the data was last checked against the shop (ISO, Bangkok). */
  checkedAt: string;
  /** Talent highlighted by default on the main site (Mild-R). Not used on the standalone domain. */
  focus: string;
  ticketTypes: EventMeetTicketType[];
  rounds: EventMeetRound[];
  talents: EventMeetTalent[];
}

export type CalendarEventInput = Omit<
  CalendarEvent,
  "status" | "statusDays" | "galleryCount"
>;

/** One processed image from the event research archive. */
export interface EventGalleryImage {
  src: string;
  thumb: string;
  width: number;
  height: number;
  alt: string;
  sourceUrl: string;
  publishedAt?: string;
  /** Short heading from the post (manifest `title`, else its first line). */
  title?: string;
  /** Full text of the post the image comes from. */
  caption?: string;
  /** "ส่วน 2/15" when the post is part of a numbered thread. */
  part?: string;
  /** Posts with the same group show as one stacked tile (e.g. 8 design previews). */
  group?: string;
}

export type LivePlatform = "youtube" | "x" | "other";

/** Stream flavor for calendar accents */
export type LiveSlotKind = "solo" | "collab" | "special";

/** Single live/stream slot inside a week */
export interface LiveSlot {
  id: string;
  /** ISO date YYYY-MM-DD */
  date: string;
  /** Display time, e.g. "20:00" or "LIVE" (primary / current) */
  time: string;
  /** Previous scheduled time when rescheduled (strikethrough) */
  timePrevious?: string;
  /** New scheduled time when timePrevious is set */
  timeUpdated?: string;
  title: string;
  titleLocal?: string;
  platform?: LivePlatform;
  url?: string;
  note?: string;
  /** Manual preview placeholder until a real YouTube live is linked */
  isPreview?: boolean;
  /** Members-only stream (manual or tagged) */
  isMember?: boolean;
  /** Default solo — collab gets calendar accent when not own */
  kind?: LiveSlotKind;
  isOwnChannel?: boolean;
  /** Short roster title (e.g. Xonebu) for guest channel badge */
  sourceTitle?: string | null;
  /** Stream lifecycle for modal/detail */
  status?: "live" | "upcoming" | "ended" | "cancelled";
  /** Scheduled display (same style as table; may include reschedule) */
  scheduledLabel?: string;
  scheduledPrevious?: string;
  scheduledUpdated?: string;
  /** Actual start HH:mm Bangkok */
  actualStartLabel?: string | null;
  /** Actual end HH:mm Bangkok */
  actualEndLabel?: string | null;
  /** Human duration e.g. "2 ชม. 15 นาที" */
  durationLabel?: string | null;
  viewsOnEnd?: number | null;
  latestViews?: number | null;
  channelName?: string | null;
  /** Best available cover (Storage current → YouTube → generated) */
  coverUrl?: string | null;
  /** Archived cover versions, newest first */
  coverHistory?: { url: string; capturedAt: string }[];
  /** DB row created_at — tie-break when same calendar time */
  createdAt?: string;
  /** Linked slot when a live was rescheduled to another calendar day */
  rescheduleLink?: {
    direction: "from" | "to";
    date: string;
    time?: string;
    slotId: string;
  };
}

/** Day intentionally marked offline (no stream) — driven by content JSON */
export interface LiveOfflineDay {
  /** ISO date YYYY-MM-DD */
  date: string;
  note?: string;
}

export interface LiveWeekBanner {
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl?: string;
  imageAlt?: string;
  linkUrl?: string;
  buttonLabel?: string;
}

/** One calendar week of lives (Sunday-start) */
export interface LiveWeek {
  id: string;
  /** Sunday of the week, ISO YYYY-MM-DD */
  weekStart: string;
  label?: string;
  slots: LiveSlot[];
  /** Explicit offline days — only these show the Offline badge */
  offlineDays?: LiveOfflineDay[];
  /** Optional weekly highlight banner (Desktop split / Mobile stack) */
  banner?: LiveWeekBanner;
}

export interface EventsBoard {
  events: CalendarEvent[];
  liveWeeks: LiveWeek[];
}

/** Playlist group for home Media section */
export type MediaCategory =
  | "original"
  | "cover"
  | "event"
  | "birthday-pv"
  | "new-year"
  | "pv";

/** Homepage / media strip YouTube clip */
export interface MediaClip {
  id: string;
  title: string;
  titleLocal?: string;
  description?: string;
  youtubeUrl: string;
  /** Playlist group (Original, Cover, Event, PV, …) */
  category: MediaCategory;
  /**
   * When true, embed with iframe on the site.
   * When false/omitted, show thumbnail and open on YouTube (avoids embed blocks).
   */
  embedExternal?: boolean;
  /** Show as primary selection on home Media section */
  featured?: boolean;
}

/** Birthday wish card (image optional — ready for future upload/Storage) */
export interface HbdWish {
  id: string;
  from: string;
  message: string;
  image?: string;
  alt?: string;
  /** Optional uploader avatar (defaults on UI if missing) */
  avatar?: string;
  /** Future: sourced from Supabase Storage upload */
  fromUpload?: boolean;
  loadOnDemand?: boolean;
  /** JPEG download endpoint for the card */
  downloadUrl?: string;
}

/** Birthday wishes page content */
export interface HbdPage {
  title: string;
  titleLocal?: string;
  subtitle: string;
  year?: number;
  occasionLabel?: string;
  /** Last section of /hbd/2026: English lines (one line each, written in script), Thai lines (`|` = wrap point), a signature. */
  closing?: { en: string[]; th: string[]; sign?: string };
  wishes: HbdWish[];
}

export interface CafeMenuItem {
  id: string;
  name: string;
  nameLocal?: string;
  description?: string;
  priceLabel?: string;
  /** Menu photo path under /public */
  image?: string;
  imageAlt?: string;
}

/** Venue / house menu plates (SOCIEFEE × CHOUXSTORY), separate from signature drinks */
export interface CafeVenueMenuItem {
  id: string;
  image: string;
  imageAlt?: string;
  caption?: string;
  captionLocal?: string;
  /** Book tab this page belongs to (e.g. "เครื่องดื่ม"). Pages of one group sit next to each other. */
  group?: string;
}

/** @deprecated Use CafeVenueMenuItem */
export type CafeOtherMenuItem = CafeVenueMenuItem;

export interface CafeGoodsItem {
  id: string;
  name: string;
  nameLocal?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  /** More than one design of the same piece (Sticker 3 ลาย): the card shows them one at a time. `image` stays the first. */
  images?: string[];
  /** "giveaway" = comes with a provision set (see `CafeSetGift.goodsId`). Default "sale". */
  kind?: "sale" | "giveaway";
  /** Sale price, shown only while `CafeGoodsSection.saleListed` is on. */
  priceLabel?: string;
}

export interface CafeScheduleItem {
  /** Clock time ("09:00"). Leave out for entries with no set time and give `label` instead. */
  time?: string;
  /** Shown in the time slot when there is no `time`, e.g. "Mission 01". */
  label?: string;
  title?: string;
  titleLocal?: string;
  detail?: string;
  /** Marks a key moment: red top edge and a gold time on the timeline. */
  highlight?: boolean;
  /** Rubber stamp on a timed entry ("OPEN", "CASE CLOSED", "FILED"). */
  stamp?: string;
  /** Mission entries: where the box leads, e.g. "#mission-01". */
  href?: string;
  /** A line at the foot of a timed entry that leads to another page (16:00: sign up at the mission file). */
  link?: { note?: string; label: string; href: string };
}

/** Section heading chrome on `/cafe` (eyebrow, stamp, bilingual title) */
export interface CafeSectionHead {
  eyebrow?: string;
  stamp?: string;
  title: string;
  titleLocal?: string;
}

export interface CafeScheduleWindow {
  label: string;
  detail?: string;
  /** ISO datetime for countdown (doors open), e.g. 2026-11-29T10:00:00+07:00 */
  startsAt?: string;
  /** ISO datetime when the case day ends */
  endsAt?: string;
}

export interface CafeLocation {
  label: string;
  detail?: string;
  mapUrl?: string;
  image?: string;
  imageAlt?: string;
}

export interface CafeDispatchSection extends CafeSectionHead {
  schedule: CafeScheduleWindow;
  location: CafeLocation;
}

export type CafeVisualKind = "atmosphere" | "location" | "art" | "other";

/** Atmosphere / location / sample art plates on `/cafe` */
export interface CafeVisual {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  kind?: CafeVisualKind;
}

export interface CafePlatesSection extends CafeSectionHead {
  items: CafeVisual[];
}

export interface CafeDayScheduleSection extends CafeSectionHead {
  dateLabel?: string;
  items: CafeScheduleItem[];
}

/** @deprecated Use CafeDayScheduleSection */
export type CafeDaySchedule = CafeDayScheduleSection;

export type CafeOperationsKind = "mission" | "teaser" | "preorder";

/** One numbered step on a mission card (design 4 · mission post style). */
export interface CafeMissionStep {
  title: string;
  sub?: string;
  /** Signature-menu ids to show as photos with prices, "หรือ" between them. */
  menuIds?: string[];
  /** Picture beside the step (sample drink, channel avatar). */
  image?: string;
  imageAlt?: string;
  /** Line under the picture, e.g. the drink price range. */
  imageNote?: string;
  /** Small print under the picture, e.g. "*ภาพเครื่องดื่มเป็นตัวอย่าง". */
  imageHint?: string;
  /** Channel card next to the avatar. */
  channel?: { name: string; handle: string; href: string; label: string };
  /** Hashtags with a copy button. */
  tags?: string[];
  link?: { href: string; label: string };
}

/** A giveaway shown as a cut-out on the mission's reward shelf. */
export interface CafeMissionReward {
  name: string;
  image: string;
  imageAlt?: string;
  /** Cut-out height on the shelf in px at desktop size (wide pieces use `wide`). */
  height?: number;
  wide?: boolean;
  /** Width in px at desktop size for a wide piece (default 270). */
  width?: number;
  /** A flat printed piece shown as a card with soft edges (no cut-out yet). */
  card?: boolean;
  /** A square photo on a dark backdrop: its edges fade into the board. */
  fade?: boolean;
}

/** Closing panel under the missions: the big prize for finishing all four. */
export interface CafeMissionFinale {
  label: string;
  title: string;
  highlight?: string;
  titleEnd?: string;
  seal?: string;
  detail?: string;
  image?: string;
  imageAlt?: string;
  imageCaption?: string;
  rules?: string[];
}

export interface CafeOperationsItem {
  id: string;
  /** Where the row is allowed to appear on the board. */
  kind?: CafeOperationsKind;
  name: string;
  nameLocal?: string;
  detail?: string;
  /** Promo art path under /public — primary visual for HQ */
  image?: string;
  imageAlt?: string;
  /** Short label under the image (optional) */
  caption?: string;
  /** Button on the mission card, e.g. into the evidence hunt. */
  link?: { href: string; label: string };
  /** Mission title in two tones: [cream part, gold part]. */
  titleParts?: [string, string];
  steps?: CafeMissionStep[];
  /** Large photo left of the steps (missions with one action). */
  visual?: { image: string; alt: string };
  rewards?: CafeMissionReward[];
  /** One label for the whole shelf (e.g. a set of stickers) instead of one per piece. */
  rewardLabel?: string;
  rewardNote?: string;
  /** Confirmed rules only; open questions stay out of the data. */
  rules?: string[];
}

export interface CafeOperationsGroup {
  id: string;
  code?: string;
  title: string;
  titleLocal?: string;
  detail?: string;
  /**
   * promo = image-first cards (default for teaser groups)
   * brief = compact rows with optional thumbnail
   */
  layout?: "promo" | "brief";
  items: CafeOperationsItem[];
  finale?: CafeMissionFinale;
  /** Rules for every mission (day, opening hours, stock). */
  rules?: string[];
}

/** Doc §8 — HQ briefing; promo images are the primary content */
/** Way in to the mission file (/cafe/hunt), shown under the Activities heading. */
export interface CafeCaseEntry {
  eyebrow?: string;
  title: string;
  detail?: string;
  label: string;
  href: string;
}

export interface CafeOperationsSection extends CafeSectionHead {
  intro?: string;
  groups: CafeOperationsGroup[];
  /** Way in to the mission file; hidden with the missions. */
  caseEntry?: CafeCaseEntry;
}

export interface CafeSignatureMenuSection extends CafeSectionHead {
  items: CafeMenuItem[];
  /** One line under the menu rows: what ordering a special menu unlocks in the missions. */
  missionNote?: string;
  /** Jump from that line to the missions zone, e.g. `#activities`. */
  missionLink?: { label: string; href: string };
}

/** One giveaway in a provision set. `goodsId` links it to its card in the clue dossier. */
export interface CafeSetGift {
  name: string;
  qty?: number;
  goodsId?: string;
}

export interface CafePromoSetItem {
  id: string;
  name: string;
  priceLabel?: string;
  /** Set promo art (or a photo of the set). Empty = "Evidence pending" frame. */
  image?: string;
  imageAlt?: string;
  menu?: string[];
  gifts?: CafeSetGift[];
  /** @deprecated Plain-text giveaways; used only when `gifts` is empty. */
  giveaways?: string[];
  highlight?: boolean;
}

export interface CafePromoSetsSection extends CafeSectionHead {
  note?: string;
  items: CafePromoSetItem[];
}

export interface CafePreorder {
  label: string;
  startsAt?: string;
  endsAt?: string;
  tentative?: boolean;
  detail?: string;
  promo?: string;
  url?: string;
}

export interface CafeVenueMenuSection extends CafeSectionHead {
  note?: string;
  items: CafeVenueMenuItem[];
}

/** @deprecated Use CafeVenueMenuSection */
export type CafeOtherMenu = CafeVenueMenuSection;

export interface CafeGoodsSection extends CafeSectionHead {
  /**
   * Items for sale are announced later. While this is off they are removed on
   * the server (`cafeForVisibility`) and only giveaways are listed.
   */
  saleListed?: boolean;
  items: CafeGoodsItem[];
}

export interface CafeClosingSection extends CafeSectionHead {
  body: string[];
  ctas?: ProjectCta[];
  disclaimer?: string;
}

/** Webtoon / manhwa-style scrollytelling under `/cafe/event` */
export type CafeEventPanelKind = "cover" | "scene" | "closing";

export interface CafeEventPanel {
  id: string;
  kind?: CafeEventPanelKind;
  /** Panel art under /public — TBA frame if missing */
  image?: string;
  imageAlt?: string;
  caption?: string;
  captionLocal?: string;
  /** Optional short blurb under the panel (legacy / secondary) */
  body?: string;
  /** Narration lines overlaid on the art — float up on scroll (≈5–6) */
  lines?: string[];
}

export interface CafeEventPage {
  title: string;
  titleLocal?: string;
  tagline?: string;
  status?: ProjectStatus;
  /** Dark-screen cold open — mysterious lines before any panel art */
  prologue?: {
    lines: string[];
  };
  panels: CafeEventPanel[];
  ctaBack?: ProjectCta;
}

/** Broadsheet / dossier chrome for `/cafe` */
export interface CafeEdition {
  /** Name in the header and footer; falls back to the cafe title. */
  masthead?: string;
  /** e.g. "SPECIAL EDITION" */
  kicker?: string;
  kickerLocal?: string;
  /** e.g. "CASE · MR-UMC-001" */
  caseNo?: string;
  /** e.g. "Vol. I · No. 1 · Mild-R Fanclub" */
  dateline?: string;
}

/**
 * Dedicated cafe promo page (`/cafe`).
 * Content sections mirror Supabase visibility keys:
 * dispatch · daySchedule · operations · signatureMenu · preorder · venueMenu · goods · caseFile · closing
 */
/** Where the heart pin sits on the cafe cutout: `top` / `left` as CSS percentages. */
export type CafeHeroPin = { top: string; left: string };

/**
 * Live2D Key Visual (half body, transparent), shown in the KV mode "motion".
 * `poster` (its first frame) paints first and stays for reduced motion / no video.
 */
export type CafeHeroMotion = {
  /** First frame of the video, as a still (same frame, so the swap does not jump). */
  poster: string;
  /** VP9 + alpha: Chrome · Edge · Firefox. */
  webm: string;
  /** Smaller VP9 for phones (< 640px wide). */
  webmSmall?: string;
  /** HEVC + alpha: Safari and every iOS browser. Without it they keep the still KV. */
  mov?: string;
  movSmall?: string;
};

export interface CafePage {
  title: string;
  titleLocal?: string;
  tagline: string;
  /** One line under the wordmark on the overview board. `|` = where a line may wrap (see `ThaiPhrases`). */
  lede?: string;
  status: ProjectStatus;
  statusLabel?: string;
  statusLabelLocal?: string;
  /** Stamp on the case file while the dispatch (date / place) is hidden. */
  statusLabelSealed?: string;
  /** Newspaper / Sherlock editorial frame */
  edition?: CafeEdition;
  heroImage: string;
  heroAlt?: string;
  /** Transparent character cutout on the cork board. Splash keeps `heroImage`. */
  heroCutout?: string;
  /** Blacked-out `heroCutout`, shown while the Key Visual mode is "hidden". */
  heroCutoutSilhouette?: string;
  /** Partly revealed `heroCutout`, shown while the Key Visual mode is "spoil". */
  heroCutoutSpoil?: string;
  /** Heart pin on the spoil cutout (it is wider than the KV), as CSS percentages. */
  heroCutoutSpoilPin?: CafeHeroPin;
  /** Heart pin on the cutout being shown; set by `cafeForVisibility`. Default 15% / 80%. */
  heroCutoutPin?: CafeHeroPin;
  /**
   * The KV cut to half body (2:3), shown in the KV modes "full" and "motion" instead of
   * `heroCutout`, so the full-body KV is never sent once the KV is out.
   */
  heroHalf?: string;
  /** Heart pin on the half-body frame (`heroHalf` and the Live2D video), as CSS percentages. */
  heroHalfPin?: CafeHeroPin;
  /** Live2D KV; sent to the page only in the KV mode "motion" (`cafeForVisibility`). */
  heroMotion?: CafeHeroMotion;
  dispatch: CafeDispatchSection;
  daySchedule?: CafeDayScheduleSection;
  /** HQ briefing (doc §8) — replaces plates + highlights */
  operations?: CafeOperationsSection;
  signatureMenu: CafeSignatureMenuSection;
  promoSets?: CafePromoSetsSection;
  preorder?: CafePreorder;
  venueMenu?: CafeVenueMenuSection;
  goods?: CafeGoodsSection;
  closing: CafeClosingSection;
}

export interface VtuberProfile {
  id: string;
  basic: VtuberBasic;
  lore: LoreBlock;
  characterDesign: CharacterDesign;
  socials: SocialLink[];
  hashtags: HashtagGroup[];
  fan: FanIdentity;
  membership: MembershipInfo;
  gallery: GalleryItem[];
  fanArt: FanArtItem[];
  media: MediaClip[];
  parallax_layers: ParallaxLayer[];
  projects: ProjectItem[];
  events: EventsBoard;
  hbd: HbdPage;
  cafe: CafePage;
  /** Comic / webtoon scrollytelling for cafe event */
  cafeEvent: CafeEventPage;
}
