import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function TelegramCard({
  onLink,
  url,
  pending,
  readOnly = false,
}: {
  onLink: () => void;
  url: string | null;
  pending: boolean;
  readOnly?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          One link, then every fired rule lands in the chat with its evidence.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={onLink} disabled={pending || readOnly}>
            {pending ? (
              <>
                <Spinner data-icon="inline-start" />
                Preparing…
              </>
            ) : url ? (
              "New link"
            ) : (
              "Link Telegram"
            )}
          </Button>
          {url ? (
            <Button asChild variant="outline">
              <a href={url} target="_blank" rel="noreferrer">
                Open Telegram
              </a>
            </Button>
          ) : null}
        </div>
    </div>
  );
}
