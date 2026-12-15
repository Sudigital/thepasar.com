import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AddressForm } from "@/components/address-form";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

describe("AddressForm", () => {
  it("adds several mints at once", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<AddressForm onAdd={onAdd} pending={false} />);

    fireEvent.change(screen.getByLabelText("Solana mint addresses"), {
      target: { value: `${BONK}\n${WIF}` },
    });
    fireEvent.click(screen.getByRole("button", { name: /add to watchlist/i }));

    await waitFor(() => expect(onAdd).toHaveBeenCalledWith([BONK, WIF]));
  });

  it("rejects input with no valid mint", async () => {
    const onAdd = vi.fn();
    render(<AddressForm onAdd={onAdd} pending={false} />);

    fireEvent.change(screen.getByLabelText("Solana mint addresses"), {
      target: { value: "not-a-mint" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add to watchlist/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /full solana mint/i,
    );
    expect(onAdd).not.toHaveBeenCalled();
  });
});
