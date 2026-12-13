import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { truncateText } from "@/lib/chart";
import { shortAddress } from "@/lib/format";
import type { TokenMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TokenDisplay({
  address,
  meta,
  fallbackLabel,
  nameLimit = 18,
  showIcon = false,
  compact = false,
  className,
}: {
  address: string;
  meta?: TokenMeta | null;
  fallbackLabel?: string | null;
  nameLimit?: number;
  showIcon?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const rawSymbol = meta?.symbol?.trim().replace(/^\$/, "") ?? "";
  const symbol = rawSymbol ? `$${rawSymbol}` : null;
  const rawName = meta?.name?.trim() ?? "";
  const name = rawName ? truncateText(rawName, nameLimit) : null;
  const primary = symbol ?? name ?? fallbackLabel?.trim() ?? shortAddress(address, 5);

  if (compact) {
    return (
      <span
        className={cn("flex min-w-0 items-center gap-1.5", className)}
        title={`${primary}${name && symbol ? ` - ${name}` : ""} · ${shortAddress(address, 5)}`}
      >
        {showIcon ? (
          <Avatar className="size-4 shrink-0">
            <AvatarImage src={meta?.image ?? undefined} alt="" />
            <AvatarFallback className="text-[8px] font-semibold">
              {rawSymbol.slice(0, 2).toUpperCase() || "?"}
            </AvatarFallback>
          </Avatar>
        ) : null}
        <span className="max-w-28 truncate font-medium text-foreground">
          {primary}
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn("flex min-w-0 items-center gap-2", className)}
      title={`${primary}${name && symbol ? ` - ${name}` : ""} · ${shortAddress(address, 5)}`}
    >
      {showIcon ? (
        <Avatar className="size-5 shrink-0">
          <AvatarImage src={meta?.image ?? undefined} alt="" />
          <AvatarFallback className="text-[9px] font-semibold">
            {rawSymbol.slice(0, 2).toUpperCase() || "?"}
          </AvatarFallback>
        </Avatar>
      ) : null}
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1 leading-tight">
          <span className="truncate font-medium text-foreground">{primary}</span>
          {symbol && name ? (
            <>
              <span className="shrink-0 text-muted-foreground">-</span>
              <span className="truncate text-muted-foreground">{name}</span>
            </>
          ) : null}
        </span>
        <span className="w-full truncate font-mono text-[10px] leading-tight text-muted-foreground">
          {shortAddress(address, 5)}
        </span>
      </span>
    </span>
  );
}
