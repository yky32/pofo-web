import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import { appHref } from "@/lib/env";

export function SiteHeader() {
  return (
    <header className="glass-light sticky top-0 z-40 border-b border-stone-900/5">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="text-foreground">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-semibold text-stone-700 md:flex">
          <a href="#product" className="transition-colors hover:text-stone-900">
            Product
          </a>
          <a
            href="#how-it-works"
            className="transition-colors hover:text-stone-900"
          >
            How it works
          </a>
          <a href="#pricing" className="transition-colors hover:text-stone-900">
            Pricing
          </a>
          <a
            href="#early-access"
            className="transition-colors hover:text-stone-900"
          >
            Early access
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Button variant="ghost" className="text-stone-600" asChild>
            <a href={appHref("/login")}>Log in</a>
          </Button>
          <Button
            className="rounded-full bg-stone-900 px-5 text-stone-50 hover:bg-stone-800"
            asChild
          >
            <a href={appHref("/signup")}>Open studio</a>
          </Button>
        </div>
      </div>
    </header>
  );
}
