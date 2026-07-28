import {
  ArrowRight,
  Check,
  Heart,
  Link2,
  Package,
  Shield,
  Sparkles,
  Timer,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { PricingWall } from "@/components/billing/pricing-wall";
import { Button } from "@/components/ui/button";
import { PhotoFrame } from "@/components/photo/photo-frame";
import { FilmStrip } from "@/components/photo/film-strip";
import { PhotoImage } from "@/components/photo/photo-image";
import { appHref } from "@/lib/env";
import { studioPhotos } from "@/lib/photos";

const productPillars = [
  {
    icon: Upload,
    title: "Upload once",
    description:
      "Batch JPEG & RAW after your offline edit. Pair files by name — clients never see a messy folder dump.",
  },
  {
    icon: Shield,
    title: "Private by default",
    description:
      "Unguessable share links, optional password, expiry, and revoke. Your delivery — not a public Drive.",
  },
  {
    icon: Heart,
    title: "Proof without chat chaos",
    description:
      "Clients heart favorites under your selection limit. You export a ZIP or filename list for Lightroom.",
  },
  {
    icon: Timer,
    title: "Timed originals",
    description:
      "Open a download window for JPEG/RAW when you’re ready — then close it. No forever-open links.",
  },
];

const steps: {
  n: string;
  title: string;
  body: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  {
    n: "01",
    title: "Upload",
    body: "Create a project, drop the set.",
    detail: "JPEG-first with RAW pairing. Progress, retry, and previews built for real wedding volumes.",
    icon: Upload,
  },
  {
    n: "02",
    title: "Share",
    body: "Send one private gallery link.",
    detail: "Password, expiry, and optional note in the email. Studio name (and logo) on the client view.",
    icon: Link2,
  },
  {
    n: "03",
    title: "Proof",
    body: "They mark favorites on phone.",
    detail: "Hearts, bulk select, selection limit, and “I’m done selecting” so you know when to retouch.",
    icon: Heart,
  },
  {
    n: "04",
    title: "Deliver",
    body: "Export picks · publish finals.",
    detail: "Proof ZIP, filename list, original window, portfolio publish — job closed without Drive threads.",
    icon: Package,
  },
];

const vsDrive = [
  "Purpose-built proofing — not folders and filenames",
  "Client opens one beautiful link on mobile",
  "You control password, expiry, and original downloads",
  "Selection limit + export ready for retouch",
  "Optional public studio page for your brand",
];

const testimonials = [
  {
    quote:
      "以前用 Drive 交相，客人永遠問「邊個 folder」。而家一個 private link，proof 完就得。",
    name: "阿儀",
    role: "Wedding photographer",
    place: "Hong Kong",
    flag: "🇭🇰",
    avatar:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=640&h=640&q=80",
  },
  {
    quote:
      "Clients heart their favorites themselves — no more counting photos in WhatsApp. Delivery feels clean again.",
    name: "Jason",
    role: "Pre-wedding",
    place: "Taipei",
    flag: "🇹🇼",
    avatar:
      "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=640&h=640&q=80",
  },
  {
    quote:
      "介面乾淨，像作品集多過像軟件。客戶打開 link 會覺得你很專業。",
    name: "Mei",
    role: "Portrait & wedding",
    place: "Singapore",
    flag: "🇸🇬",
    avatar:
      "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=640&h=640&q=80",
  },
];

export default function HomePage() {
  const signup = appHref("/signup");
  const login = appHref("/login");
  const demoGallery = appHref("/g/demo-gal_1");

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="hero-glow pointer-events-none absolute -left-24 top-8 h-72 w-72 rounded-full bg-[radial-gradient(circle,oklch(0.92_0.04_75/0.55),transparent_70%)] blur-2xl"
        />
        <div
          aria-hidden
          className="hero-glow-delay pointer-events-none absolute -right-16 top-1/3 h-80 w-80 rounded-full bg-[radial-gradient(circle,oklch(0.9_0.03_40/0.4),transparent_70%)] blur-3xl"
        />

        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:pb-24 lg:pt-16">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="hero-enter text-xs font-medium uppercase tracking-[0.22em] text-stone-500">
              Client delivery for photographers
            </p>
            <h1 className="hero-enter hero-enter-delay-1 mt-4 font-heading text-5xl font-medium leading-[1.05] tracking-tight text-stone-900 sm:text-6xl lg:text-[3.5rem]">
              Deliver photos
              <br />
              <span className="text-stone-500">like they deserve.</span>
            </h1>
            <p className="hero-enter hero-enter-delay-2 mt-6 max-w-md text-base leading-relaxed text-stone-600 sm:text-lg">
              Pofo is the simplest private gallery + proofing tool for wedding
              and portrait photographers. Finish the edit offline — hand off
              online without Google Drive chaos.
            </p>
            <div className="hero-enter hero-enter-delay-3 mt-8 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                className="hero-cta-pulse rounded-full bg-stone-900 px-7 text-stone-50 hover:bg-stone-800"
                asChild
              >
                <a href={signup}>
                  Start free
                  <ArrowRight className="ml-1 h-4 w-4" />
                </a>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="rounded-full border-stone-300 bg-transparent"
                asChild
              >
                <a href="#how-it-works">How it works</a>
              </Button>
            </div>
            <p className="hero-enter hero-enter-delay-4 mt-5 text-sm text-stone-400">
              Free during early access · No credit card ·{" "}
              <a href={login} className="underline-offset-2 hover:underline">
                Log in to studio
              </a>
            </p>
          </div>

          <div className="relative lg:col-span-7">
            <div className="grid grid-cols-12 gap-3 sm:gap-4">
              <div className="hero-breathe col-span-7 row-span-2">
                <PhotoFrame
                  src={studioPhotos.heroMain}
                  alt="Wedding couple portrait"
                  priority
                  aspect="aspect-[4/5]"
                  sizes="(max-width:1024px) 60vw, 40vw"
                  className="h-full shadow-[0_20px_50px_-18px_rgba(28,25,23,0.22)]"
                  imageClassName="hero-image-ken"
                />
              </div>
              <div className="hero-breathe-delay col-span-5">
                <PhotoFrame
                  src={studioPhotos.rings}
                  alt="Ring detail"
                  aspect="aspect-square"
                  sizes="25vw"
                  className="shadow-[0_16px_40px_-16px_rgba(28,25,23,0.18)]"
                />
              </div>
              <div className="hero-breathe-delay-2 col-span-5">
                <PhotoFrame
                  src={studioPhotos.ceremony}
                  alt="Ceremony moment"
                  aspect="aspect-[4/5]"
                  sizes="25vw"
                  className="shadow-[0_16px_40px_-16px_rgba(28,25,23,0.18)]"
                />
              </div>
            </div>
            <div className="hero-float-chip pointer-events-none absolute -bottom-4 -left-2 hidden sm:block lg:-left-6">
              <div className="paper rounded-[5px] px-3 py-2 text-xs text-stone-500 shadow-[0_12px_28px_-12px_rgba(28,25,23,0.2)]">
                <span className="font-heading text-base text-stone-800">
                  286
                </span>{" "}
                photos · shared privately
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Film strip */}
      <section className="border-y border-stone-900/5 bg-white/50 py-8 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <FilmStrip
            photos={[
              studioPhotos.heroSideA,
              studioPhotos.golden,
              studioPhotos.kiss,
              studioPhotos.outdoor,
            ]}
          />
          <p className="mt-4 text-center text-xs tracking-[0.2em] text-stone-400 uppercase">
            Your work, presented with care
          </p>
        </div>
      </section>

      {/* Product — what Pofo is */}
      <section id="product" className="scroll-mt-20 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-stone-500">
                The product
              </p>
              <h2 className="mt-3 font-heading text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
                Job done → deliver.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-stone-600">
                Pofo is not a full studio OS, CRM, or print store. It does one
                job extremely well:{" "}
                <strong className="font-medium text-stone-800">
                  get edited photos to the client, collect favorites, and close
                  the delivery
                </strong>{" "}
                — with a premium feel and almost no setup.
              </p>
              <p className="mt-4 text-base leading-relaxed text-stone-600">
                Built for wedding and pre-wedding photographers who still edit
                offline, then need a fast, professional handoff.
              </p>
              <ul className="mt-8 space-y-3">
                {vsDrive.map((line) => (
                  <li
                    key={line}
                    className="flex gap-2.5 text-sm leading-snug text-stone-700"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                      strokeWidth={2}
                    />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {productPillars.map(({ icon: Icon, title, description }) => (
                <div
                  key={title}
                  className="paper rounded-[5px] p-6 transition hover:shadow-[0_16px_40px_-20px_rgba(28,25,23,0.2)]"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-700">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <h3 className="font-heading text-xl font-medium text-stone-900">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-500">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Client look */}
      <section id="look" className="relative w-full">
        <div className="relative w-full overflow-hidden film-grain">
          <div className="relative h-[70vh] min-h-[360px] w-full sm:h-[80vh] sm:min-h-[480px]">
            <PhotoImage
              src={studioPhotos.golden}
              alt="Golden hour couple"
              sizes="100vw"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-stone-950/70 via-stone-950/30 to-transparent" />
            <div className="absolute inset-0 flex items-end p-6 sm:p-10 md:p-14">
              <div className="mx-auto w-full max-w-6xl">
                <div className="max-w-md text-white">
                  <p className="text-xs uppercase tracking-[0.22em] text-white/60">
                    Client view
                  </p>
                  <h2 className="mt-2 font-heading text-3xl font-medium sm:text-4xl md:text-5xl">
                    They open a link.
                    <br />
                    They fall in love with the set.
                  </h2>
                  <Button
                    className="mt-6 rounded-full bg-white text-stone-900 hover:bg-stone-100"
                    asChild
                  >
                    <a href={demoGallery}>Preview client gallery</a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-t border-stone-900/5 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-stone-500">
              How it works
            </p>
            <h2 className="mt-3 font-heading text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
              Four steps. Job closed.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-stone-500 sm:text-base">
              Same flow you already use — without WhatsApp screenshot proofing
              or “which folder is the final?” emails.
            </p>
          </div>

          <ol
            className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0"
            aria-label="Delivery workflow steps"
          >
            {steps.map((step, i) => {
              const Icon = step.icon;
              const last = i === steps.length - 1;
              return (
                <li
                  key={step.n}
                  className="relative flex flex-col items-center px-4 text-center lg:px-6"
                >
                  {!last ? (
                    <span
                      className="pointer-events-none absolute left-[calc(50%+1.25rem)] right-0 top-4 hidden h-px bg-stone-200 lg:block"
                      aria-hidden
                    />
                  ) : null}

                  <div className="relative z-[1] flex h-9 w-9 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold tabular-nums text-white">
                    {i + 1}
                  </div>

                  <div className="mt-4 flex items-center justify-center gap-1.5">
                    <Icon
                      className="h-3.5 w-3.5 text-stone-400"
                      strokeWidth={1.5}
                      aria-hidden
                    />
                    <h3 className="font-heading text-xl font-medium text-stone-900 sm:text-2xl">
                      {step.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-sm font-medium text-stone-700">
                    {step.body}
                  </p>
                  <p className="mt-2 max-w-[15rem] text-xs leading-relaxed text-stone-500">
                    {step.detail}
                  </p>
                </li>
              );
            })}
          </ol>

          <div className="mt-14 flex justify-center">
            <Button
              size="lg"
              className="rounded-full bg-stone-900 px-7 text-stone-50 hover:bg-stone-800"
              asChild
            >
              <a href={signup}>
                Open your studio
                <ArrowRight className="ml-1 h-4 w-4" />
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* Voices */}
      <section
        id="voices"
        className="border-t border-stone-900/5 bg-[oklch(0.97_0.008_80)] py-20 sm:py-28"
        aria-labelledby="testimonials-heading"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-stone-500">
              Voices
            </p>
            <h2
              id="testimonials-heading"
              className="mt-3 font-heading text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl"
            >
              From photographers
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-500">
              Early access voices on real delivery — not a feature checklist.
            </p>
          </div>

          <ul className="mt-14 flex flex-wrap items-start justify-center gap-8 sm:gap-10 lg:gap-12">
            {testimonials.map((t, i) => {
              const tilt =
                i === 0
                  ? "-rotate-[2.5deg]"
                  : i === 1
                    ? "rotate-[1.5deg]"
                    : "-rotate-[1deg]";
              return (
                <li
                  key={t.name + t.place}
                  className={`w-[min(100%,17.5rem)] transition duration-300 hover:z-10 hover:scale-[1.03] hover:rotate-0 ${tilt}`}
                >
                  <figure className="bg-[#f7f4ef] p-3 pb-0 shadow-[0_18px_40px_-16px_rgba(28,25,23,0.35),0_2px_0_0_rgba(255,255,255,0.8)_inset] ring-1 ring-stone-900/5">
                    <div className="relative aspect-square overflow-hidden bg-stone-200 shadow-[inset_0_0_0_1px_rgba(28,25,23,0.06)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={t.avatar}
                        alt=""
                        className="h-full w-full object-cover object-center contrast-[1.02] saturate-[0.92]"
                      />
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-white/10 mix-blend-multiply"
                      />
                    </div>
                    <figcaption className="flex min-h-[9.5rem] flex-col px-1.5 pb-4 pt-3.5">
                      <blockquote className="font-quote flex-1 text-[12.5px] text-stone-700 sm:text-[13.5px]">
                        “{t.quote}”
                      </blockquote>
                      <div className="mt-3 border-t border-dashed border-stone-300/80 pt-2.5">
                        <p className="text-sm font-medium tracking-tight text-stone-900">
                          {t.name}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-stone-500">
                          <span>{t.role}</span>
                          <span className="text-stone-300" aria-hidden>
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="text-sm leading-none" aria-hidden>
                              {t.flag}
                            </span>
                            <span>{t.place}</span>
                          </span>
                        </p>
                      </div>
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section className="border-t border-stone-100 py-20 sm:py-28">
        <PricingWall loggedIn={false} />
      </section>

      {/* Early access / promo */}
      <section
        id="early-access"
        className="scroll-mt-20 pb-24"
        aria-labelledby="promo-heading"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="paper relative overflow-hidden rounded-[5px] px-6 py-12 sm:px-12 sm:py-16">
            <div className="absolute -right-8 top-0 hidden h-full w-1/2 opacity-90 md:block">
              <div className="relative h-full w-full">
                <PhotoImage
                  src={studioPhotos.portrait}
                  alt=""
                  sizes="40vw"
                  className="object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[oklch(0.99_0.005_80)] via-[oklch(0.99_0.005_80_/_0.7)] to-transparent" />
              </div>
            </div>
            <div className="relative max-w-lg">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-amber-800/80">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                Early access promo
              </p>
              <h2
                id="promo-heading"
                className="mt-3 font-heading text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl"
              >
                Design partners welcome.
              </h2>
              <p className="mt-4 text-stone-600">
                Join free while we refine the wedding delivery loop. Bring one
                real client job — galleries, proofing, and export — and tell us
                what still hurts.
              </p>
              <ul className="mt-5 space-y-2 text-sm text-stone-600">
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  Free plan capacity for trial jobs
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  Direct feedback path — we fix top frictions first
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  Product at{" "}
                  <span className="font-mono text-xs text-stone-800">
                    app.pofo.work
                  </span>
                </li>
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  size="lg"
                  className="rounded-full bg-stone-900 px-7 text-stone-50 hover:bg-stone-800"
                  asChild
                >
                  <a href={signup}>
                    Claim free access
                    <Link2 className="ml-1 h-4 w-4" />
                  </a>
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="rounded-full border-stone-300 bg-transparent"
                  asChild
                >
                  <a href={login}>I already have an account</a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
