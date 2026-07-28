import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Logo } from "@/components/brand/logo";
import { appHref } from "@/lib/env";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      {children}
      <footer className="glass-light border-t border-stone-900/5 text-stone-600">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-14 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div>
            <Link href="/" className="text-stone-900">
              <Logo />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone-500">
              The simplest client delivery tool for wedding &amp; portrait
              photographers — private galleries, proofing, clean handoff.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-stone-500">
            <a href="#product" className="hover:text-stone-900">
              Product
            </a>
            <a href="#how-it-works" className="hover:text-stone-900">
              How it works
            </a>
            <a href={appHref("/login")} className="hover:text-stone-900">
              Log in
            </a>
            <a href={appHref("/signup")} className="hover:text-stone-900">
              Open studio
            </a>
          </div>
          <p className="text-xs text-stone-400">
            © {new Date().getFullYear()} Pofo · www.pofo.work
          </p>
        </div>
      </footer>
    </div>
  );
}
