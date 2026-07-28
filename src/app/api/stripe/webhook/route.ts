import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  applySubscriptionToProfile,
} from "@/actions/billing";
import {
  getStripe,
  isStripeConfigured,
  planFromStripePriceId,
} from "@/lib/stripe";

export const runtime = "nodejs";

/**
 * Stripe webhooks — source of truth for profiles.plan.
 * Configure: https://app.pofo.work/api/stripe/webhook
 */
export async function POST(req: Request) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "stripe_not_configured" }, { status: 503 });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("STRIPE_WEBHOOK_SECRET missing");
    return NextResponse.json({ error: "webhook_secret_missing" }, { status: 503 });
  }

  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "no_signature" }, { status: 400 });
  }

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret);
  } catch (err) {
    console.error(
      "Webhook signature verification failed",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        await handleCheckoutCompleted(session);
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        await handleSubscriptionChange(sub);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        await handleSubscriptionDeleted(sub);
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        console.warn(
          "invoice.payment_failed",
          invoice.id,
          invoice.customer
        );
        break;
      }
      default:
        break;
    }
  } catch (e) {
    console.error("webhook handler", event.type, e);
    return NextResponse.json({ error: "handler_failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

async function resolveUserId(input: {
  clientReferenceId?: string | null;
  metadataUserId?: string | null;
  customerId?: string | null;
}): Promise<string | null> {
  if (input.clientReferenceId) return input.clientReferenceId;
  if (input.metadataUserId) return input.metadataUserId;

  if (input.customerId) {
    const admin = createAdminClient();
    if (!admin) return null;
    const { data } = await admin
      .from("profiles")
      .select("id")
      .eq("stripe_customer_id", input.customerId)
      .maybeSingle();
    return (data?.id as string | undefined) ?? null;
  }
  return null;
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (session.mode !== "subscription") return;

  const userId = await resolveUserId({
    clientReferenceId: session.client_reference_id,
    metadataUserId: session.metadata?.supabase_user_id,
    customerId:
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id,
  });
  if (!userId) {
    console.error("checkout.session.completed: no user id", session.id);
    return;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id;

  const subId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;

  let priceId: string | null = null;
  let status: string | null = "active";

  if (subId) {
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(subId);
    status = sub.status;
    priceId = sub.items.data[0]?.price?.id ?? null;
  }

  // Prefer price from metadata if mapped
  if (!priceId && session.metadata?.plan && session.metadata?.interval) {
    const { stripePriceId } = await import("@/lib/stripe");
    const plan = session.metadata.plan === "pro" ? "pro" : "solo";
    const interval =
      session.metadata.interval === "annual" ? "annual" : "monthly";
    priceId = stripePriceId(plan, interval);
  }

  await applySubscriptionToProfile({
    userId,
    customerId,
    subscriptionId: subId,
    priceId,
    status,
  });
}

async function handleSubscriptionChange(sub: Stripe.Subscription) {
  const userId = await resolveUserId({
    metadataUserId: sub.metadata?.supabase_user_id,
    customerId:
      typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
  });
  if (!userId) {
    console.error("subscription change: no user", sub.id);
    return;
  }

  const priceId = sub.items.data[0]?.price?.id ?? null;
  // Validate mapping exists (unknown price → free only if not active)
  if (priceId && !planFromStripePriceId(priceId)) {
    console.warn("unknown stripe price", priceId, sub.id);
  }

  await applySubscriptionToProfile({
    userId,
    customerId:
      typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
    subscriptionId: sub.id,
    priceId,
    status: sub.status,
  });
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription) {
  const userId = await resolveUserId({
    metadataUserId: sub.metadata?.supabase_user_id,
    customerId:
      typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
  });
  if (!userId) return;

  await applySubscriptionToProfile({
    userId,
    customerId:
      typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
    subscriptionId: sub.id,
    priceId: null,
    status: "canceled",
  });
}
