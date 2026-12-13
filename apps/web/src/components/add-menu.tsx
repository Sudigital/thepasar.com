import { Coins, ListChecks, Plus, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AddMenu({
  onToken,
  onStrategy,
  onPrediction,
}: {
  onToken: () => void;
  onStrategy: () => void;
  onPrediction: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Add"
          className="bg-background/90 backdrop-blur"
        >
          <Plus />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onSelect={onToken} className="items-start gap-2 py-2">
          <Coins className="mt-0.5 size-4" />
          <span className="flex flex-col">
            <span className="text-sm font-medium">Token</span>
            <span className="text-xs text-muted-foreground">
              Add to the watchlist
            </span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onStrategy} className="items-start gap-2 py-2">
          <ListChecks className="mt-0.5 size-4" />
          <span className="flex flex-col">
            <span className="text-sm font-medium">Strategy</span>
            <span className="text-xs text-muted-foreground">
              Create a monitoring rule
            </span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onPrediction} className="items-start gap-2 py-2">
          <TrendingUp className="mt-0.5 size-4" />
          <span className="flex flex-col">
            <span className="text-sm font-medium">Prediction</span>
            <span className="text-xs text-muted-foreground">
              Save a call
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
