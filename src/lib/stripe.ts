import "server-only";
import Stripe from "stripe";
import type { BillingInterval, PlanId } from "@/lib/plans";

let _stripe: Stripe | null = null;

export function isStripeConfigured() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return Boolean(key && key.length > 10 && !key.includes("your-stripe"));
}

export function getStripe(): Stripe {
  if (!isStripeConfigured()) {
    throw new Error("Stripe is not configured (STRIPE_SECRET_KEY).");
  }
  if (!_stripe) {
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: "2026-06-24.dahlia",
      typescript: true,
      appInfo: {
        name: "Pofo",
        url: "https://www.pofo.work",
      },
    });
  }
  return _stripe;
}

/** Checkout automatic tax — only enable after active Tax registrations. */
export function stripeAutomaticTaxEnabled() {
  return process.env.STRIPE_AUTOMATIC_TAX === "1";
}

export type PaidPlanId = Exclude<PlanId, "free">;

export function stripePriceId(
  plan: PaidPlanId,
  interval: BillingInterval
): string | null {
  const map: Record<string, string | undefined> = {
    "solo:monthly": process.env.STRIPE_PRICE_SOLO_MONTHLY,
    "solo:annual": process.env.STRIPE_PRICE_SOLO_ANNUAL,
    "pro:monthly": process.env.STRIPE_PRICE_PRO_MONTHLY,
    "pro:annual": process.env.STRIPE_PRICE_PRO_ANNUAL,
  };
  const id = map[`${plan}:${interval}`]?.trim();
  return id || null;
}

export function planFromStripePriceId(
  priceId: string | null | undefined
): { plan: PlanId; interval: BillingInterval } | null {
  if (!priceId) return null;
  const entries: {
    plan: PaidPlanId;
    interval: BillingInterval;
    env: string | undefined;
  }[] = [
    {
      plan: "solo",
      interval: "monthly",
      env: process.env.STRIPE_PRICE_SOLO_MONTHLY,
    },
    {
      plan: "solo",
      interval: "annual",
      env: process.env.STRIPE_PRICE_SOLO_ANNUAL,
    },
    {
      plan: "pro",
      interval: "monthly",
      env: process.env.STRIPE_PRICE_PRO_MONTHLY,
    },
    {
      plan: "pro",
      interval: "annual",
      env: process.env.STRIPE_PRICE_PRO_ANNUAL,
    },
  ];
  for (const e of entries) {
    if (e.env?.trim() === priceId) {
      return { plan: e.plan, interval: e.interval };
    }
  }
  return null;
}

export function randomIntegrationSuffix(len = 8) {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let s = "";
  for (let i = 0; i < len; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}
