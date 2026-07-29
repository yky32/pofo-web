"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Check,
  CheckCircle2,
  Download,
  Heart,
  Loader2,
  Lock,
  Square,
  SquaresSubtract,
} from "lucide-react";
import {
  getClientDownloadFiles,
  setClientSelections,
  submitClientProofing,
} from "@/actions/share";
import { Logo } from "@/components/brand/logo";
import { MosaicGrid } from "@/components/photo/mosaic-grid";
import { PhotoImage } from "@/components/photo/photo-image";
import { Button } from "@/components/ui/button";
import { downloadPhotosZip } from "@/lib/zip-download";
import { cn } from "@/lib/utils";
import type { ClientGalleryPayload } from "@/types/database";

export function ClientGallery({
  initial,
}: {
  initial: ClientGalleryPayload;
}) {
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initial.selected_shot_ids ?? [])
  );
  const [limit] = useState(initial.project.selection_limit);
  const [message, setMessage] = useState<string | null>(null);
  /** True only while “I’m done” is syncing picks to the server */
  const [syncing, startSync] = useTransition();
  const [bulkMode, setBulkMode] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [completeBusy, setCompleteBusy] = useState(false);
  const [completedAt, setCompletedAt] = useState<string | null>(
    initial.project.proofing_completed_at ?? null
  );

  const canDownloadOriginals = Boolean(initial.allow_original_download);
  const originalExpiresLabel = initial.original_expires_at
    ? new Date(initial.original_expires_at).toLocaleDateString()
    : null;

  /** Grid: prefer thumb (faster). Full display as fallback. */
  const gridSrc = (s: (typeof initial.shots)[number]) =>
    s.thumb_url ?? s.display_url ?? s.preview_url ?? null;

  /** Hero cover: prefer higher-res display over thumb. */
  const coverSrc = (s: (typeof initial.shots)[number]) =>
    s.display_url ?? s.thumb_url ?? s.preview_url ?? null;

  // Include pending/raw-only shots (empty src → placeholder tile)
  const gridItems = useMemo(
    () =>
      initial.shots.map((s) => ({
        id: s.id,
        src: gridSrc(s) || "",
        alt: s.filename ?? "Photo",
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initial.shots]
  );

  const visibleIds = useMemo(
    () => initial.shots.map((s) => s.id),
    [initial.shots]
  );

  const studioLabel =
    initial.studio?.studio_name ||
    initial.studio?.display_name ||
    "Pofo";

  const cover =
    initial.shots.map(coverSrc).find(Boolean) ?? null;

  const count = selected.size;
  const remaining = Math.max(0, limit - count);
  const allMaxed =
    count >= limit ||
    (visibleIds.length > 0 &&
      visibleIds.every((id) => selected.has(id)) &&
      count === Math.min(limit, visibleIds.length));

  const proofLocked =
    initial.project.status === "final" ||
    initial.project.status === "archived";

  const subtitle = useMemo(() => {
    const parts = [initial.project.client_name, initial.project.description]
      .filter(Boolean)
      .join(" · ");
    return (
      parts ||
      "Tap hearts to pick favorites, then I’m done selecting"
    );
  }, [initial.project]);

  const picksLocked = proofLocked || Boolean(completedAt);

  function proofErrorMessage(code: string | undefined): string {
    switch (code) {
      case "password_required":
        return "Refresh the page and re-enter the gallery password, then try again.";
      case "locked":
        return "Selections are locked — your photographer finalized this gallery.";
      case "limit_reached":
        return `You can proof up to ${limit} photos.`;
      case "schema_missing":
        return "Almost there — ask your photographer to finish setup.";
      case "empty":
        return "Select at least one photo before finishing.";
      case "not_found":
      case "expired":
      case "revoked":
        return "This share link is no longer available.";
      case "invalid":
      case "invalid_shot":
        return "That photo isn’t available for proofing.";
      case "failed":
      case "not_configured":
        return "Could not submit your picks. Try again in a moment.";
      default:
        return code
          ? `Could not submit (${code}). Try again.`
          : "Could not submit your picks. Try again.";
    }
  }

  /** Hearts / bulk: local only — no server until “I’m done selecting”. */
  function onToggle(shotId: string) {
    setMessage(null);
    if (proofLocked) {
      setMessage(proofErrorMessage("locked"));
      return;
    }
    if (completedAt) {
      setMessage(
        "You’ve submitted your selection. Contact your photographer to change picks."
      );
      return;
    }
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(shotId)) {
        next.delete(shotId);
        return next;
      }
      if (next.size >= limit) {
        // Defer message so setState stays pure
        queuePromise(() =>
          setMessage(`You can proof up to ${limit} photos.`)
        );
        return prev;
      }
      next.add(shotId);
      return next;
    });
  }

  function selectUpToLimit() {
    setMessage(null);
    if (picksLocked) {
      if (completedAt) {
        setMessage(
          "You’ve submitted your selection. Contact your photographer to change picks."
        );
      }
      return;
    }
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of visibleIds) {
        if (next.size >= limit) break;
        next.add(id);
      }
      if (next.size === prev.size) {
        queuePromise(() =>
          setMessage(
            prev.size >= limit
              ? `Already at your limit of ${limit}.`
              : "All visible photos are already selected."
          )
        );
        return prev;
      }
      return next;
    });
  }

  function clearAll() {
    if (!selected.size || picksLocked) return;
    setMessage(null);
    setSelected(new Set());
  }

  function queuePromise(fn: () => void) {
    queueMicrotask(fn);
  }

  async function downloadMyProof() {
    if (!canDownloadOriginals || !selected.size) return;
    setMessage(null);
    setZipBusy(true);
    try {
      const res = await getClientDownloadFiles({
        token: initial.token,
        shotIds: [...selected],
        kind: "jpeg_and_raw",
      });
      if (res.error === "originals_closed") {
        setMessage("Original download window is closed or not enabled.");
        return;
      }
      if (res.error === "expired") {
        setMessage("This link has expired.");
        return;
      }
      if (res.error || !res.files.length) {
        setMessage(
          res.error === "no_selection"
            ? "Select photos first, then download."
            : "No downloadable originals for your selection."
        );
        return;
      }
      await downloadPhotosZip(initial.project.title, res.files, {
        kind: "proofing",
      });
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Download failed. Try again."
      );
    } finally {
      setZipBusy(false);
    }
  }

  /**
   * Single server sync: replace proofing set with local picks, then mark complete.
   */
  async function onMarkComplete() {
    if (!count || proofLocked || completeBusy || completedAt || syncing) return;
    const ids = [...selected];
    setCompleteBusy(true);
    setMessage(null);
    startSync(async () => {
      try {
        const save = await setClientSelections(initial.token, ids);
        if (save.error) {
          setMessage(proofErrorMessage(save.error));
          return;
        }
        if (save.selected_shot_ids) {
          setSelected(new Set(save.selected_shot_ids));
        }

        const via =
          (save.selected_count ?? ids.length) >= limit ? "limit" : "client";
        const res = await submitClientProofing({
          token: initial.token,
          via,
        });
        if (res.error) {
          setMessage(
            res.error === "empty"
              ? "Could not save picks — try I’m done selecting again."
              : proofErrorMessage(res.error)
          );
          return;
        }
        setCompletedAt(new Date().toISOString());
        setMessage(
          res.already
            ? "Already submitted — your photographer has your picks."
            : `Done — ${res.selected_count ?? ids.length} photos sent to your photographer.`
        );
      } catch {
        setMessage("Could not submit. Try again.");
      } finally {
        setCompleteBusy(false);
      }
    });
  }

  return (
    <div className="min-h-screen bg-[oklch(0.12_0.01_50)] text-stone-100">
      <header className="relative">
        <div className="relative h-[42vh] min-h-[280px] max-h-[420px]">
          {cover ? (
            <div className="absolute inset-0 client-preview-watermark">
              <PhotoImage
                src={cover}
                alt="Gallery cover"
                priority
                sizes="100vw"
                className="object-cover object-center"
              />
            </div>
          ) : (
            <div className="absolute inset-0 bg-stone-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[oklch(0.12_0.01_50)] via-[oklch(0.12_0.01_50_/_0.4)] to-black/20" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-4 sm:px-8">
            {initial.studio?.avatar_url ? (
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={initial.studio.avatar_url}
                  alt=""
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-white/25 shadow-md"
                />
                <span className="hidden text-sm font-medium text-white/90 sm:inline">
                  {studioLabel}
                </span>
              </div>
            ) : (
              <Logo className="text-white" markClassName="text-white" />
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80 backdrop-blur">
              <Lock className="h-3 w-3" />
              Private preview
            </span>
          </div>
          <div className="absolute inset-x-0 bottom-0 px-4 pb-8 sm:px-8">
            <p className="text-xs uppercase tracking-[0.22em] text-white/50">
              Shared with you
            </p>
            <h1 className="mt-2 font-heading text-4xl font-medium tracking-tight sm:text-5xl">
              {initial.project.title}
            </h1>
            <p className="mt-1 text-sm text-white/60">{subtitle}</p>
            {completedAt ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-100">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Selection submitted
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b border-white/5 bg-[oklch(0.12_0.01_50)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-8">
          <p className="text-sm text-stone-400">
            Proof up to <span className="text-stone-200">{limit}</span> photos
            {syncing || completeBusy ? (
              <span className="ml-2 text-stone-500">· sending…</span>
            ) : completedAt ? (
              <span className="ml-2 text-emerald-400/90">· submitted</span>
            ) : count > 0 ? (
              <span className="ml-2 text-stone-500">· not sent yet</span>
            ) : null}
            {bulkMode && remaining > 0 && !completedAt ? (
              <span className="ml-2 text-stone-500">· {remaining} left</span>
            ) : null}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {bulkMode ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-stone-300 hover:bg-white/10 hover:text-white"
                  disabled={allMaxed || picksLocked || syncing}
                  onClick={selectUpToLimit}
                  title={`Select up to ${limit} photos`}
                >
                  <Square className="mr-1.5 h-3.5 w-3.5" />
                  Select all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-stone-300 hover:bg-white/10 hover:text-white"
                  disabled={count === 0 || picksLocked || syncing}
                  onClick={clearAll}
                >
                  <SquaresSubtract className="mr-1.5 h-3.5 w-3.5" />
                  Clear
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-white/20 bg-transparent text-stone-200 hover:bg-white/10"
                  disabled={syncing}
                  onClick={() => setBulkMode(false)}
                >
                  Done
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full border-white/20 bg-transparent text-stone-200 hover:bg-white/10"
                disabled={
                  visibleIds.length === 0 || picksLocked || syncing
                }
                onClick={() => {
                  setBulkMode(true);
                  setMessage(null);
                }}
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Bulk select
              </Button>
            )}
            {canDownloadOriginals ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full border-white/20 bg-transparent text-stone-200 hover:bg-white/10"
                disabled={zipBusy || count === 0 || syncing}
                onClick={() => void downloadMyProof()}
                title={
                  originalExpiresLabel
                    ? `Download originals / RAW (until ${originalExpiresLabel})`
                    : "Download JPEG + RAW for your picks"
                }
              >
                {zipBusy ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                )}
                Download
              </Button>
            ) : null}
            {!proofLocked ? (
              <Button
                type="button"
                size="sm"
                className={cn(
                  "rounded-full",
                  completedAt
                    ? "bg-emerald-600 text-white hover:bg-emerald-500"
                    : "bg-white text-stone-900 hover:bg-stone-200"
                )}
                disabled={
                  completeBusy ||
                  syncing ||
                  count === 0 ||
                  Boolean(completedAt)
                }
                title={
                  completedAt
                    ? "Already submitted"
                    : count === 0
                      ? "Select at least one photo first"
                      : "Send your picks to the photographer"
                }
                onClick={() => void onMarkComplete()}
              >
                {completeBusy || syncing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                {completedAt ? "Submitted" : "I’m done selecting"}
              </Button>
            ) : null}
            <Button
              size="sm"
              className="rounded-full bg-white/10 text-white hover:bg-white/15"
            >
              <Heart
                className={cn(
                  "mr-1.5 h-3.5 w-3.5",
                  count > 0 && "fill-white"
                )}
              />
              {count} / {limit}
            </Button>
          </div>
        </div>
        {message ? (
          <p className="border-t border-white/5 px-4 py-2 text-center text-xs text-amber-200/90 sm:px-8">
            {message}
          </p>
        ) : null}
      </div>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        {gridItems.length === 0 ? (
          <p className="py-16 text-center text-sm text-stone-500">
            No photos in this gallery yet.
          </p>
        ) : (
          <MosaicGrid
            items={gridItems}
            density="client"
            onItemClick={(item) => onToggle(item.id)}
            renderTile={({ item, image }) => {
              const isOn = selected.has(item.id);
              const hasSrc = Boolean(item.src);
              return (
                <button
                  type="button"
                  onClick={() => onToggle(item.id)}
                  className={cn(
                    "group relative h-full w-full overflow-hidden rounded-md bg-stone-900 text-left",
                    isOn && "ring-2 ring-white ring-offset-2 ring-offset-[oklch(0.12_0.01_50)]"
                  )}
                >
                  {hasSrc ? (
                    <div className="client-preview-watermark h-full w-full">
                      {image}
                    </div>
                  ) : (
                    <div className="flex h-full min-h-[8rem] items-center justify-center bg-stone-800/80 px-2 text-center text-[11px] text-stone-400">
                      Preview pending
                    </div>
                  )}
                  <span
                    className={cn(
                      "absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow transition",
                      isOn
                        ? "bg-white text-rose-600"
                        : "bg-black/40 text-white/90 opacity-0 group-hover:opacity-100"
                    )}
                  >
                    <Heart
                      className={cn("h-3.5 w-3.5", isOn && "fill-rose-600")}
                    />
                  </span>
                </button>
              );
            }}
          />
        )}
        <p className="mt-10 text-center text-xs text-stone-600">
          Shared by {studioLabel} · Pofo
        </p>
      </main>
    </div>
  );
}
