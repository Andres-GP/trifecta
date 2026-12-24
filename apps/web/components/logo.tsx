/** Three stripes, one per market. */
export function Logo({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <span
      className={`grid place-items-center rounded-md bg-panel-2 ring-1 ring-line-2 ${className}`}
      aria-hidden
    >
      <span className="flex items-end gap-[2px]">
        <span className="h-[9px] w-[3px] rounded-[1px] bg-co" />
        <span className="h-[13px] w-[3px] rounded-[1px] bg-cl" />
        <span className="h-[11px] w-[3px] rounded-[1px] bg-pe" />
      </span>
    </span>
  );
}
