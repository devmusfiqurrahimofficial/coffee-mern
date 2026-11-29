import Link from "next/link";

/**
 * Shared layout for the 404 and error screens, in the site's own look:
 * serif headline, muted body, pill buttons from globals.css.
 */
export default function StatusPage({ title, message, children }) {
  return (
    <section className="flex min-h-[70vh] items-center justify-center bg-[var(--color-bg)] px-5 py-20">
      <div className="max-w-xl text-center">
        <h1 className="font-serif text-4xl font-black leading-tight text-[var(--color-text)] text-balance sm:text-5xl">
          {title}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base text-[var(--color-muted)]">{message}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">{children}</div>
      </div>
    </section>
  );
}

export function StatusLink({ href, children, primary = false }) {
  return (
    <Link href={href} className={primary ? "btn-primary" : "btn-secondary"}>
      {children}
    </Link>
  );
}
