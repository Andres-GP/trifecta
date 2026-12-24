import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 pt-28 text-center">
      <p className="text-sm text-ink-3">404</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Esa empresa no está en la tabla</h1>
      <p className="mt-3 text-ink-2">
        Puede que el enlace esté mal o que no esté entre las que cubrimos. Búscala desde el inicio.
      </p>
      <Link
        href="/#tabla"
        className="mt-8 inline-flex h-11 items-center rounded-xl bg-ink px-5 font-medium text-paper hover:bg-ink/85"
      >
        Ir a la tabla
      </Link>
    </main>
  );
}
