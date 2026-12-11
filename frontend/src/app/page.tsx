import { ThemeToggle } from "@/components/theme-toggle";
import { PLANS } from "@/content/plans";
import Link from "next/link";

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link href="/" className="font-semibold tracking-tight">Pledora</Link>
        <nav aria-label="Main" className="flex items-center gap-3">
          <ThemeToggle />
          <Link href="/login" className="text-sm text-muted hover:text-fg">Sign in</Link>
          <Link href="/register" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-contrast">Get started</Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-16">
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Every promise delivered. Every result documented.</h1>
          <p className="mt-5 text-lg text-muted">Prove that your organization delivered what it promised.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/register" className="rounded-lg bg-accent px-5 py-3 text-sm font-medium text-accent-contrast">Create an account</Link>
            <a href="#pricing" className="rounded-lg border border-line px-5 py-3 text-sm font-medium hover:bg-bg2">View pricing</a>
          </div>
        </section>
        <section id="pricing" aria-label="Plans" className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(PLANS).map(([id, plan]) => (
            <article key={id} className="rounded-xl border border-line bg-surface p-5">
              <h2 className="font-semibold">{plan.label}</h2>
              <p className="mt-2 text-muted">{plan.monthlyPriceEur === 0 ? "Free" : `EUR ${plan.monthlyPriceEur}/month`}</p>
            </article>
          ))}
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <span>Pledora. Every promise delivered. Every result documented.</span>
          <nav aria-label="Legal" className="flex gap-4">
            <Link href="/privacy" className="hover:text-fg hover:underline">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-fg hover:underline">Terms of Service</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
