import {
  PredictionForm,
  type CreatePredictionInput,
} from "@/components/prediction-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { JevDecision, TokenMeta, WatchAddress } from "@/lib/types";

export function PredictionDialog({
  open,
  onOpenChange,
  addresses,
  onCreate,
  onPreview,
  pending,
  initialAddress,
  prices = {},
  meta = {},
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addresses: WatchAddress[];
  onCreate: (input: CreatePredictionInput) => Promise<void>;
  onPreview?: (input: CreatePredictionInput) => Promise<JevDecision>;
  pending: boolean;
  initialAddress?: string | null;
  prices?: Record<string, number | null>;
  meta?: Record<string, TokenMeta>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add prediction</DialogTitle>
          <DialogDescription>
            Save a price call to your account with a target and horizon. JEV
            (ThePasar&apos;s pre-save review) scores the probability the call
            lands when you save.
          </DialogDescription>
        </DialogHeader>
        <PredictionForm
          addresses={addresses}
          onCreate={onCreate}
          onPreview={onPreview}
          pending={pending}
          initialAddress={initialAddress}
          prices={prices}
          meta={meta}
        />
      </DialogContent>
    </Dialog>
  );
}
