import { Gauge } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SIGNAL_MODES,
  SIGNAL_MODE_LABELS,
  type SignalMode,
} from "@/lib/token-signal";

const MODE_HINTS: Record<SignalMode, string> = {
  conservative: "Buy needs 70+ with two aligned drivers.",
  balanced: "Buy needs 60+ with two aligned drivers.",
  aggressive: "Buy needs 50+ with one aligned driver.",
};

export function SignalModeSelect({
  mode,
  onChange,
}: {
  mode: SignalMode;
  onChange: (mode: SignalMode) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label="Signal mode"
          title={MODE_HINTS[mode]}
          style={{ height: 22 }}
          className="rounded-full px-2 py-0 text-[11px] font-medium [&_svg]:size-3"
        >
          <Gauge className="size-3" />
          {SIGNAL_MODE_LABELS[mode]}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Signal mode</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={mode}
          onValueChange={(value) => onChange(value as SignalMode)}
        >
          {SIGNAL_MODES.map((item) => (
            <DropdownMenuRadioItem
              key={item}
              value={item}
              title={MODE_HINTS[item]}
            >
              {SIGNAL_MODE_LABELS[item]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
