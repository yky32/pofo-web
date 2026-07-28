import Link from "next/link";
import {
  getMyPlanUsage,
  isStripeConfigured,
  setPlanStub,
  startBillingPortal,
  startCheckout,
} from "@/actions/billing";
import { PricingWall } from "@/components/billing/pricing-wall";
import { PlanUsageCard } from "@/components/billing/plan-usage-card";
import { Button } from "@/components/ui/button";
import { parsePlanId, type BillingInterval, type PlanId } from "@/lib/plans";
import { isSupabaseConfigured } from "@/lib/env";

export default async function BillingSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    interval?: string;
    upgraded?: string;
    error?: string;
    checkout?: string;
  }>;
}) {
  const sp = await searchParams;
  const configured = isSupabaseConfigured();
  const stripeOn = isStripeConfigured();
  const usage = configured ? await getMyPlanUsage() : null;
  const highlight = parsePlanId(sp.plan);
  const interval: BillingInterval =
    sp.interval === "annual" ? "annual" : "monthly";

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-stone-400">
          Account
        </p>
        <h1 className="mt-1 font-heading text-3xl font-medium text-stone-900">
          Plan & billing
        </h1>
        <p className="mt-1 max-w-lg text-stone-500">
          You pay for space to deliver jobs — not a studio OS.
          {stripeOn
            ? " Upgrades go through Stripe Checkout; invoices and payment methods open in the customer portal."
            : " Stripe is not configured yet — upgrades use a local stub (no charge)."}
        </p>
        <p className="mt-2">
          <Link
            href="/dashboard/settings"
            className="text-xs text-stone-500 underline-offset-2 hover:underline"
          >
            ← Settings
          </Link>
        </p>
      </div>

      {sp.checkout === "success" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Payment received. Your plan updates when Stripe confirms the
          subscription (usually a few seconds). Refresh if limits haven’t
          changed yet.
        </p>
      ) : null}
      {sp.checkout === "cancel" ? (
        <p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700">
          Checkout canceled — no charge. Choose a plan when you’re ready.
        </p>
      ) : null}
      {sp.upgraded === "1" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Plan updated. Enjoy the extra room.
        </p>
      ) : null}
      {sp.error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {sp.error}
        </p>
      ) : null}

      {usage ? <PlanUsageCard usage={usage} /> : null}

      {stripeOn && usage && usage.plan !== "free" ? (
        <form
          action={openPortal}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3.5"
        >
          <div>
            <p className="text-sm font-medium text-stone-900">
              Manage billing
            </p>
            <p className="text-xs text-stone-500">
              Invoices, payment method, cancel, or switch plans in Stripe.
            </p>
          </div>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="rounded-full"
          >
            Open customer portal
          </Button>
        </form>
      ) : null}

      {usage &&
      (highlight === "solo" || highlight === "pro") &&
      highlight !== usage.plan ? (
        <form
          action={confirmUpgrade.bind(null, highlight, interval, stripeOn)}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-900/10 bg-stone-900 px-4 py-3.5 text-stone-50"
        >
          <p className="text-sm">
            {stripeOn ? "Upgrade to " : "Switch to "}
            <strong className="font-semibold capitalize">{highlight}</strong>
            {interval === "annual" ? " (annual)" : " (monthly)"}
            {stripeOn ? (
              <span className="ml-1 text-stone-400">
                — secure Stripe Checkout
              </span>
            ) : (
              <span className="ml-1 text-stone-400">
                (stub — no charge)
              </span>
            )}
          </p>
          <Button
            type="submit"
            size="sm"
            className="rounded-full bg-white text-stone-900 hover:bg-stone-100"
          >
            {stripeOn ? "Continue to Checkout" : "Confirm upgrade"}
          </Button>
        </form>
      ) : null}

      <PricingWall
        loggedIn
        currentPlan={usage?.plan ?? "free"}
        className="border-t border-stone-100 pt-10"
      />
    </div>
  );
}

async function openPortal() {
  "use server";
  const res = await startBillingPortal();
  if (res.error) {
    const { redirect } = await import("next/navigation");
    redirect(
      `/dashboard/settings/billing?error=${encodeURIComponent(res.error)}`
    );
  }
}

async function confirmUpgrade(
  plan: PlanId,
  interval: BillingInterval,
  stripeOn: boolean
) {
  "use server";
  const { redirect } = await import("next/navigation");

  if (plan === "free") {
    redirect("/dashboard/settings/billing");
  }

  if (stripeOn) {
    const res = await startCheckout({
      plan: plan === "pro" ? "pro" : "solo",
      interval,
    });
    // redirect() throws on success; only errors return
    if (res?.error) {
      redirect(
        `/dashboard/settings/billing?plan=${plan}&error=${encodeURIComponent(res.error)}`
      );
    }
    return;
  }

  const res = await setPlanStub({ plan, interval });
  if (res.error) {
    redirect(
      `/dashboard/settings/billing?plan=${plan}&error=${encodeURIComponent(res.error)}`
    );
  }
  redirect("/dashboard/settings/billing?upgraded=1");
}
