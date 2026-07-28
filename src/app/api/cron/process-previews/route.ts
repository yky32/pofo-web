import { NextResponse } from "next/server";

/**
 * Preview cron disabled for MVP go-live (no sharp).
 * Kept so vercel.json / old bookmarks do not 404.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    disabled: true,
    message:
      "Server preview worker off for go-live. Client thumbs on upload are enough.",
  });
}

export async function POST() {
  return GET();
}
