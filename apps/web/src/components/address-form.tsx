import { useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/errors";
import { parseMints } from "@/lib/mints";

export function AddressForm({
  onAdd,
  pending,
  readOnly = false,
}: {
  onAdd: (addresses: string[]) => void | Promise<void>;
  pending: boolean;
  readOnly?: boolean;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { valid, invalid } = parseMints(value);

    if (valid.length === 0) {
      setError("Paste at least one full Solana mint address.");
      return;
    }

    setError(null);
    try {
      await onAdd(valid);
      setValue("");
      if (invalid.length > 0) {
        setError(
          `Skipped ${invalid.length} invalid entr${invalid.length === 1 ? "y" : "ies"}.`,
        );
      }
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor="watch-addresses">Solana mint addresses</Label>
        <Textarea
          id="watch-addresses"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={2}
          spellCheck={false}
          autoComplete="off"
          placeholder={"One mint per line\nDezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"}
          className="resize-y font-mono"
          disabled={readOnly}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Paste any Solana mint — one or several, separated by new lines or
        commas.
      </p>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" disabled={pending || readOnly}>
        {pending ? (
          <>
            <Spinner data-icon="inline-start" />
            Adding…
          </>
        ) : (
          "Add to watchlist"
        )}
      </Button>
    </form>
  );
}
