import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SignIn } from "@/components/sign-in";

describe("SignIn", () => {
  it("renders the workflow canvas and starts Privy login", () => {
    const onLogin = vi.fn();
    render(<SignIn onLogin={onLogin} />);

    expect(
      screen.getByRole("heading", { name: /know what you're buying/i }),
    ).toBeInTheDocument();
    for (const label of ["Scan", "Verdict", "Watch rule", "Signal"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    fireEvent.click(
      screen.getByRole("button", { name: /continue with privy/i }),
    );
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(/Data by Coingecko API/i)).toHaveLength(1);
  });
});
