import { redirect } from "next/navigation";

/**
 * The sent list is closed (8 Dec): names would show how many cards came in.
 * Old links go to the send form. The list itself is still in HbdSentPage /
 * lib/hbd-sent.ts if it should come back.
 */
export default function Hbd2026SentPage() {
  redirect("/hbd/2026/upload");
}
