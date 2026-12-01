export function SourceLink({ href }: { href?: string }) {
  if (!href) return null;
  let label = href;
  try {
    const url = new URL(href);
    label = `${url.hostname}${url.pathname.replace('/en-us', '')}`;
  } catch {
    /* noop */
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex max-w-full items-center gap-1 truncate text-xs text-azure-600 underline-offset-2 hover:underline dark:text-night-accent"
    >
      <span aria-hidden>📘</span>
      <span className="truncate">出典: {label}</span>
    </a>
  );
}
