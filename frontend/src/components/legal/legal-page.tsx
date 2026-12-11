import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { missingLegalFields, type LegalConfig } from "@/content/legal";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** Inline value from the operator config, or a clearly marked gap (never an invented value). */
export function Fill({ value, label }: { value: string | null; label: string }) {
  return value && value.trim() ? <>{value}</> : <mark className="rounded bg-warning/20 px-1 text-fg">[{label}: to be completed]</mark>;
}

export function LegalPage({ title, legal, sections, other }: { title: string; legal: LegalConfig; sections: LegalSection[]; other: { href: string; label: string } }) {
  const missing = missingLegalFields(legal);
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" className="font-semibold tracking-tight">Pledora</Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          Last updated: <time dateTime={legal.lastUpdated}>{legal.lastUpdated}</time>
        </p>

        {missing.length > 0 && (
          <div role="note" className="mt-6 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
            <p className="font-medium text-warning">Draft: not yet final</p>
            <p className="mt-1 text-muted">
              This document has not been reviewed by a lawyer, and some operator details are still to be completed
              (highlighted below). It describes how Pledora works today, but it must not be relied on as final.
            </p>
          </div>
        )}

        <nav aria-label="Contents" className="mt-8 rounded-xl border border-line bg-surface p-5 text-sm">
          <p className="mb-2 font-medium">Contents</p>
          <ol className="list-decimal space-y-1 pl-5">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-accent hover:underline">{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-20">
              <h2 id={`${s.id}-h`} className="mb-3 text-xl font-semibold tracking-tight">{s.title}</h2>
              <div className="space-y-3 text-sm leading-relaxed [&_a]:text-accent [&_a:hover]:underline [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{s.body}</div>
            </section>
          ))}
        </div>

        <p className="mt-12 border-t border-line pt-6 text-sm text-muted">
          See also: <Link href={other.href} className="text-accent hover:underline">{other.label}</Link>
        </p>
      </main>
    </>
  );
}

export function Table({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line bg-bg2 text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line bg-surface align-top">
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
