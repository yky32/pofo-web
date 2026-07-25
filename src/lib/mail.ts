/**
 * Outbound email via Resend (optional).
 * If RESEND_API_KEY is unset, callers should fall back to mailto:.
 */

export function isResendConfigured() {
  const key = process.env.RESEND_API_KEY;
  return Boolean(key && key !== "your-resend-api-key" && key.length > 10);
}

export function mailFromAddress() {
  return (
    process.env.RESEND_FROM_EMAIL ||
    process.env.MAIL_FROM ||
    "Pofo <onboarding@resend.dev>"
  );
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isResendConfigured()) {
    return { ok: false, error: "email_not_configured" };
  }

  const key = process.env.RESEND_API_KEY!;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFromAddress(),
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error("Resend error", res.status, body);
      return { ok: false, error: "send_failed" };
    }
    return { ok: true };
  } catch (e) {
    console.error("Resend exception", e);
    return { ok: false, error: "send_failed" };
  }
}

// ---------------------------------------------------------------------------
// Shared branded layout
// ---------------------------------------------------------------------------

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s: string) {
  return escapeHtml(s).replace(/'/g, "&#39;");
}

function emailLayout(input: {
  preheader?: string;
  studioName?: string | null;
  eyebrow?: string;
  title: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
}): { html: string; text: string } {
  const studio = input.studioName?.trim() || "Pofo";
  const pre = input.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.preheader)}</div>`
    : "";

  const cta =
    input.ctaLabel && input.ctaUrl
      ? `<p style="margin:24px 0 8px">
          <a href="${escapeAttr(input.ctaUrl)}"
             style="display:inline-block;background:#1c1917;color:#fafaf9;padding:12px 22px;border-radius:999px;text-decoration:none;font-size:14px;font-weight:500">
            ${escapeHtml(input.ctaLabel)}
          </a>
        </p>`
      : "";

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f5f5f4">
  ${pre}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f4;padding:32px 16px">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;border:1px solid #e7e5e4;overflow:hidden">
          <tr>
            <td style="padding:28px 28px 8px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#292524">
              <p style="margin:0 0 4px;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#a8a29e">${escapeHtml(studio)}</p>
              ${
                input.eyebrow
                  ? `<p style="margin:0 0 8px;font-size:12px;color:#78716c">${escapeHtml(input.eyebrow)}</p>`
                  : ""
              }
              <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;font-weight:600;color:#1c1917">${escapeHtml(input.title)}</h1>
              <div style="font-size:15px;line-height:1.55;color:#44403c">
                ${input.bodyHtml}
              </div>
              ${cta}
              ${
                input.footerNote
                  ? `<p style="margin:20px 0 0;font-size:12px;color:#a8a29e">${escapeHtml(input.footerNote)}</p>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;font-family:system-ui,sans-serif;font-size:11px;color:#a8a29e;border-top:1px solid #f5f5f4">
              Sent with Pofo · client delivery for photographers
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  return { html, text: "" };
}

function joinText(lines: string[]) {
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export function clientShareEmailContent(input: {
  studioName: string;
  projectTitle: string;
  galleryUrl: string;
  password?: string | null;
  expiresLabel?: string | null;
  /** Photographer note to the client */
  customMessage?: string | null;
}) {
  const studio = input.studioName || "Your photographer";
  const note = input.customMessage?.trim() || null;

  const bodyParts: string[] = [
    `<p style="margin:0 0 12px"><strong>${escapeHtml(studio)}</strong> shared a private gallery with you.</p>`,
    `<p style="margin:0 0 8px;font-size:17px;font-weight:500;color:#1c1917">${escapeHtml(input.projectTitle)}</p>`,
  ];
  if (note) {
    bodyParts.push(
      `<p style="margin:16px 0;padding:12px 14px;background:#fafaf9;border-radius:8px;border:1px solid #e7e5e4;color:#44403c;white-space:pre-wrap">${escapeHtml(note)}</p>`
    );
  }
  if (input.password) {
    bodyParts.push(
      `<p style="margin:12px 0 0">Password: <code style="background:#f5f5f4;padding:2px 6px;border-radius:4px;font-size:13px">${escapeHtml(input.password)}</code></p>`
    );
  }
  if (input.expiresLabel) {
    bodyParts.push(
      `<p style="margin:8px 0 0;font-size:13px;color:#78716c">Link expires: ${escapeHtml(input.expiresLabel)}</p>`
    );
  }
  bodyParts.push(
    `<p style="margin:16px 0 0;font-size:12px;color:#a8a29e;word-break:break-all">${escapeHtml(input.galleryUrl)}</p>`
  );

  const layout = emailLayout({
    preheader: `${studio} shared “${input.projectTitle}”`,
    studioName: studio,
    eyebrow: "Private gallery",
    title: input.projectTitle,
    bodyHtml: bodyParts.join("\n"),
    ctaLabel: "Open gallery",
    ctaUrl: input.galleryUrl,
  });

  const textLines = [
    `Hi,`,
    ``,
    `${studio} shared a private gallery with you on Pofo:`,
    ``,
    input.projectTitle,
    input.galleryUrl,
  ];
  if (note) textLines.push(``, note);
  if (input.password) textLines.push(``, `Password: ${input.password}`);
  if (input.expiresLabel)
    textLines.push(``, `Link expires: ${input.expiresLabel}`);
  textLines.push(``, `— Pofo`);

  return {
    subject: `${studio} shared “${input.projectTitle}” with you`,
    text: joinText(textLines),
    html: layout.html,
  };
}

/** Notify photographer that client finished (or hit limit) proofing. */
export function photographerProofingCompleteEmail(input: {
  photographerName?: string | null;
  studioName?: string | null;
  projectTitle: string;
  clientName?: string | null;
  selectedCount: number;
  selectionLimit: number;
  via: "client" | "limit";
  dashboardUrl: string;
}) {
  const who = input.clientName?.trim() || "Your client";
  const viaLine =
    input.via === "limit"
      ? `${who} reached the selection limit (${input.selectedCount}/${input.selectionLimit}).`
      : `${who} marked proofing complete (${input.selectedCount} selected).`;
  const studio = input.studioName || "Pofo";
  const hi = input.photographerName
    ? `Hi ${input.photographerName},`
    : "Hi,";

  const layout = emailLayout({
    preheader: viaLine,
    studioName: studio,
    eyebrow: "Proofing",
    title: "Proofing complete",
    bodyHtml: `
      <p style="margin:0 0 12px">${escapeHtml(viaLine)}</p>
      <p style="margin:0;font-size:16px;font-weight:500;color:#1c1917">${escapeHtml(input.projectTitle)}</p>
      <p style="margin:12px 0 0;font-size:13px;color:#78716c">Open the Proofing tab to export their picks.</p>
    `,
    ctaLabel: "Open project",
    ctaUrl: input.dashboardUrl,
  });

  const text = joinText([
    hi,
    ``,
    viaLine,
    ``,
    `Project: ${input.projectTitle}`,
    input.dashboardUrl,
    ``,
    `Open the Proofing tab to export their picks.`,
    ``,
    `— Pofo`,
  ]);

  return {
    subject: `Proofing complete · ${input.projectTitle}`,
    text,
    html: layout.html,
  };
}

/** Photographer: client opened the share link (throttled 1/day/link). */
export function photographerGalleryOpenedEmail(input: {
  photographerName?: string | null;
  studioName?: string | null;
  projectTitle: string;
  clientName?: string | null;
  viewCount?: number | null;
  dashboardUrl: string;
}) {
  const studio = input.studioName || "Pofo";
  const who = input.clientName?.trim() || "Someone";
  const views =
    typeof input.viewCount === "number" && input.viewCount > 0
      ? ` (${input.viewCount} total view${input.viewCount === 1 ? "" : "s"})`
      : "";
  const line = `${who} opened your private gallery${views}.`;
  const hi = input.photographerName
    ? `Hi ${input.photographerName},`
    : "Hi,";

  const layout = emailLayout({
    preheader: line,
    studioName: studio,
    eyebrow: "Gallery activity",
    title: "Client opened the gallery",
    bodyHtml: `
      <p style="margin:0 0 12px">${escapeHtml(line)}</p>
      <p style="margin:0;font-size:16px;font-weight:500;color:#1c1917">${escapeHtml(input.projectTitle)}</p>
      <p style="margin:12px 0 0;font-size:13px;color:#78716c">You’ll get at most one open notice per link per day.</p>
    `,
    ctaLabel: "Open project",
    ctaUrl: input.dashboardUrl,
    footerNote: "Rate-limited · max 1 email / day / link",
  });

  return {
    subject: `Gallery opened · ${input.projectTitle}`,
    text: joinText([
      hi,
      ``,
      line,
      ``,
      `Project: ${input.projectTitle}`,
      input.dashboardUrl,
      ``,
      `You’ll get at most one open notice per link per day.`,
      ``,
      `— Pofo`,
    ]),
    html: layout.html,
  };
}

/** Photographer: selections changed after quiet period. */
export function photographerSelectionsChangedEmail(input: {
  photographerName?: string | null;
  studioName?: string | null;
  projectTitle: string;
  clientName?: string | null;
  selectedCount: number;
  selectionLimit: number;
  dashboardUrl: string;
}) {
  const studio = input.studioName || "Pofo";
  const who = input.clientName?.trim() || "Your client";
  const line = `${who} updated selections (${input.selectedCount}/${input.selectionLimit}).`;
  const hi = input.photographerName
    ? `Hi ${input.photographerName},`
    : "Hi,";

  const layout = emailLayout({
    preheader: line,
    studioName: studio,
    eyebrow: "Proofing",
    title: "Selections updated",
    bodyHtml: `
      <p style="margin:0 0 12px">${escapeHtml(line)}</p>
      <p style="margin:0;font-size:16px;font-weight:500;color:#1c1917">${escapeHtml(input.projectTitle)}</p>
      <p style="margin:12px 0 0;font-size:13px;color:#78716c">Debounced so you don’t get an email on every heart.</p>
    `,
    ctaLabel: "View selections",
    ctaUrl: input.dashboardUrl,
  });

  return {
    subject: `Selections updated · ${input.projectTitle}`,
    text: joinText([
      hi,
      ``,
      line,
      ``,
      `Project: ${input.projectTitle}`,
      input.dashboardUrl,
      ``,
      `— Pofo`,
    ]),
    html: layout.html,
  };
}
