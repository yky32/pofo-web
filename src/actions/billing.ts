"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import {
  computeUsage,
  parsePlanId,
  type BillingInterval,
  type PlanId,
  type PlanUsage,
} from "@/lib/plans";
import {
  getStripe,
  isStripeConfigured,
  planFromStripePriceId,
  randomIntegrationSuffix,
  stripeAutomaticTaxEnabled,
  stripePriceId,
  type PaidPlanId,
} from "@/lib/stripe";

export type BillingActionState = {
  error?: string;
  success?: string;
  url?: string;
};

export async function getMyPlanUsage(): Promise<PlanUsage | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();

  const plan = parsePlanId(profile?.plan as string | undefined);

  const { count: activeCount } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id)
    .neq("status", "archived");

  const { data: sizeRows } = await supabase
    .from("shots")
    .select("size_bytes")
    .eq("owner_id", user.id);

  let storageUsedBytes = 0;
  for (const row of sizeRows ?? []) {
    storageUsedBytes += Number(row.size_bytes) || 0;
  }

  return computeUsage({
    plan,
    storageUsedBytes,
    activeProjects: activeCount ?? 0,
  });
}

/**
 * Stub upgrade — only when Stripe is not configured (local demo).
 * Production with Stripe must use Checkout / webhooks.
 */
export async function setPlanStub(input: {
  plan: PlanId;
  interval?: BillingInterval;
}): Promise<BillingActionState> {
  if (isStripeConfigured() && process.env.NODE_ENV === "production") {
    return {
      error: "Live billing is enabled. Use Upgrade to open Stripe Checkout.",
    };
  }

  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }

  const plan = parsePlanId(input.plan);
  const interval: BillingInterval =
    input.interval === "annual" ? "annual" : "monthly";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to upgrade." };

  const patch: Record<string, string> = { plan };
  patch.billing_interval = interval;

  let { error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", user.id);

  if (error && error.message.includes("billing_interval")) {
    const retry = await supabase
      .from("profiles")
      .update({ plan })
      .eq("id", user.id);
    error = retry.error;
  }

  if (error) {
    if (error.message.includes("plan") || error.code === "42703") {
      return {
        error:
          "Plan columns missing. Run supabase/features-plans.sql in the SQL Editor.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/settings/billing");
  return {
    success:
      plan === "free"
        ? "Plan set to Free."
        : `Upgraded to ${plan === "solo" ? "Solo" : "Pro"} (billing stub — no charge yet).`,
  };
}

/** Start Stripe Checkout for Solo/Pro. Redirects the browser to Stripe. */
export async function startCheckout(input: {
  plan: PaidPlanId;
  interval?: BillingInterval;
}): Promise<BillingActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }
  if (!isStripeConfigured()) {
    return {
      error:
        "Stripe is not configured. Add STRIPE_SECRET_KEY and price IDs, or use the stub in non-production.",
    };
  }

  const plan = input.plan === "pro" ? "pro" : "solo";
  const interval: BillingInterval =
    input.interval === "annual" ? "annual" : "monthly";
  const priceId = stripePriceId(plan, interval);
  if (!priceId) {
    return {
      error: `Missing Stripe price for ${plan} ${interval}. Set STRIPE_PRICE_${plan.toUpperCase()}_${interval === "annual" ? "ANNUAL" : "MONTHLY"}.`,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to upgrade." };

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "stripe_customer_id, display_name, studio_name, plan, billing_interval"
    )
    .eq("id", user.id)
    .maybeSingle();

  const stripe = getStripe();
  let customerId = (profile as { stripe_customer_id?: string | null } | null)
    ?.stripe_customer_id;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email ?? undefined,
      name:
        (profile as { studio_name?: string | null } | null)?.studio_name ||
        (profile as { display_name?: string | null } | null)?.display_name ||
        undefined,
      metadata: {
        supabase_user_id: user.id,
      },
    });
    customerId = customer.id;
    const { error: upErr } = await supabase
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", user.id);
    if (upErr) {
      // Column missing until features-stripe.sql
      if (
        upErr.message.includes("stripe_customer_id") ||
        upErr.code === "42703"
      ) {
        return {
          error:
            "Run supabase/features-stripe.sql, then try upgrade again.",
        };
      }
      console.error("save stripe_customer_id", upErr.message);
    }
  }

  const app = getAppUrl();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: user.id,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${app}/dashboard/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${app}/dashboard/settings/billing?checkout=cancel`,
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    // Omit payment_method_types — dynamic payment methods from Dashboard
    ...(stripeAutomaticTaxEnabled()
      ? {
          automatic_tax: { enabled: true },
          customer_update: { address: "auto" as const },
        }
      : {}),
    metadata: {
      supabase_user_id: user.id,
      plan,
      interval,
    },
    subscription_data: {
      metadata: {
        supabase_user_id: user.id,
        plan,
        interval,
      },
    },
    integration_identifier: `pofo_sub_${randomIntegrationSuffix()}`,
  });

  if (!session.url) {
    return { error: "Could not create Checkout session." };
  }

  redirect(session.url);
}

/** Open Stripe Customer Portal for invoices / cancel / payment method. */
export async function startBillingPortal(): Promise<BillingActionState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured." };
  }
  if (!isStripeConfigured()) {
    return { error: "Stripe is not configured." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to manage billing." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", user.id)
    .maybeSingle();

  const customerId = (profile as { stripe_customer_id?: string | null } | null)
    ?.stripe_customer_id;
  if (!customerId) {
    return {
      error: "No billing customer yet. Upgrade to Solo or Pro first.",
    };
  }

  const stripe = getStripe();
  const portal = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${getAppUrl()}/dashboard/settings/billing`,
  });

  if (!portal.url) {
    return { error: "Could not open billing portal." };
  }

  redirect(portal.url);
}

/** Apply plan from a known subscription price (webhook / post-checkout). */
export async function applySubscriptionToProfile(input: {
  userId: string;
  customerId?: string | null;
  subscriptionId?: string | null;
  priceId?: string | null;
  status?: string | null;
}): Promise<void> {
  const admin = createAdminClient();
  if (!admin) {
    console.error("applySubscriptionToProfile: no service role");
    return;
  }

  const status = input.status ?? "";
  const active =
    status === "active" ||
    status === "trialing" ||
    status === "past_due";

  let plan: PlanId = "free";
  let interval: BillingInterval = "monthly";
  if (active && input.priceId) {
    const mapped = planFromStripePriceId(input.priceId);
    if (mapped) {
      plan = mapped.plan;
      interval = mapped.interval;
    }
  }

  const patch: Record<string, string | null> = {
    plan,
    billing_interval: interval,
  };
  if (input.customerId) patch.stripe_customer_id = input.customerId;
  if (!active) {
    patch.stripe_subscription_id = null;
    patch.stripe_price_id = null;
  } else {
    if (input.subscriptionId)
      patch.stripe_subscription_id = input.subscriptionId;
    if (input.priceId) patch.stripe_price_id = input.priceId;
  }

  const { error } = await admin
    .from("profiles")
    .update(patch)
    .eq("id", input.userId);

  if (error) {
    console.error("applySubscriptionToProfile", error.message);
  }
}

export async function canCreateProject(): Promise<{
  ok: boolean;
  reason?: "projects_limit";
  usage?: PlanUsage;
}> {
  const usage = await getMyPlanUsage();
  if (!usage) return { ok: true };
  if (usage.projectsBlocked) {
    return { ok: false, reason: "projects_limit", usage };
  }
  return { ok: true, usage };
}

export async function canUploadBytes(additionalBytes: number): Promise<{
  ok: boolean;
  reason?: "storage_limit";
  usage?: PlanUsage;
}> {
  const usage = await getMyPlanUsage();
  if (!usage) return { ok: true };
  if (usage.storageUsedBytes + additionalBytes > usage.storageLimitBytes) {
    return { ok: false, reason: "storage_limit", usage };
  }
  return { ok: true, usage };
}

export { isStripeConfigured };
