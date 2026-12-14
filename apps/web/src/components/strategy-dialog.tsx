import { RuleForm, type CreateRuleInput } from "@/components/rule-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SavedJsonStrategy, SaveJsonStrategyInput } from "@/lib/saved-strategies";
import type {
  HistoryPoint,
  JevDecision,
  TokenMeta,
  WatchAddress,
  WatchRule,
} from "@/lib/types";

export function StrategyDialog({
  open,
  onOpenChange,
  addresses,
  rules,
  meta = {},
  onCreate,
  onUpdate,
  onDelete,
  onPreview,
  loadHistory,
  loadBacktestHistory,
  savedJsonStrategies = [],
  onSaveJsonStrategy,
  onDeleteJsonStrategy,
  pending,
  initialAddress,
  editingRule,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addresses: WatchAddress[];
  rules: WatchRule[];
  meta?: Record<string, TokenMeta>;
  onCreate: (input: CreateRuleInput) => Promise<void>;
  onUpdate?: (id: string, input: CreateRuleInput) => Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  onPreview?: (input: CreateRuleInput) => Promise<JevDecision>;
  loadHistory?: (address: string) => Promise<HistoryPoint[]>;
  loadBacktestHistory?: (address: string) => Promise<{
    points: HistoryPoint[];
    reserveUsd: number | null;
    poolAgeHours: number | null;
    recentBuyRatio: number | null;
  }>;
  savedJsonStrategies?: SavedJsonStrategy[];
  onSaveJsonStrategy?: (input: SaveJsonStrategyInput) => Promise<void>;
  onDeleteJsonStrategy?: (id: string) => void;
  pending: boolean;
  initialAddress?: string | null;
  editingRule?: WatchRule | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingRule ? "Edit strategy" : "Add strategy"}
          </DialogTitle>
          <DialogDescription>
            Set a threshold. The monitor runs on the edge while your browser is
            closed, and JEV reviews the token and rule when you save.
          </DialogDescription>
        </DialogHeader>
        <RuleForm
          addresses={addresses}
          rules={rules}
          meta={meta}
          onCreate={onCreate}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onPreview={onPreview}
          loadHistory={loadHistory}
          loadBacktestHistory={loadBacktestHistory}
          savedJsonStrategies={savedJsonStrategies}
          onSaveJsonStrategy={onSaveJsonStrategy}
          onDeleteJsonStrategy={onDeleteJsonStrategy}
          pending={pending}
          initialAddress={initialAddress}
          editingRule={editingRule}
        />
      </DialogContent>
    </Dialog>
  );
}
