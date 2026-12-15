import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TelegramCard } from "@/components/telegram-card";

describe("TelegramCard", () => {
  it("sends a test alert and shows feedback", () => {
    const onTest = vi.fn();
    render(
      <TelegramCard
        onLink={vi.fn()}
        onTest={onTest}
        url={null}
        pending={false}
        testStatus="Test alert sent. Check Telegram."
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send test alert" }));
    expect(onTest).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Test alert sent. Check Telegram.",
    );
  });

  it("disables the test alert in read-only mode", () => {
    render(
      <TelegramCard
        onLink={vi.fn()}
        onTest={vi.fn()}
        url={null}
        pending={false}
        readOnly
      />,
    );

    expect(screen.getByRole("button", { name: "Send test alert" })).toBeDisabled();
  });
});
