import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ChartBriefChat } from "@/components/chart-brief-chat";
import type { ChartBriefMessage } from "@/lib/types";

const MESSAGES: ChartBriefMessage[] = [
  {
    id: "m1",
    role: "assistant",
    stance: "watch",
    tokenAddress: "mint-a",
    title: "BONK · watch",
    body: "$0.10 · forecast +0.80%",
    actions: [{ kind: "add_rule", label: "Add rule", address: "mint-a" }],
  },
  {
    id: "m2",
    role: "system",
    stance: "no-action",
    tokenAddress: null,
    title: "Live tick",
    body: "BONK $0.10 +0.40%",
    actions: [],
  },
];

describe("ChartBriefChat", () => {
  it("renders messages and fires safe actions", () => {
    const onAction = vi.fn();
    render(
      <ChartBriefChat
        messages={MESSAGES}
        loading={false}
        error={null}
        source="ai"
        onRefresh={vi.fn()}
        onAction={onAction}
        mode="conservative"
        onModeChange={vi.fn()}
        tokenColorVars={{ "mint-a": "var(--chart-1)" }}
      />,
    );

    expect(screen.getByText("BONK · watch")).toBeInTheDocument();
    expect(screen.getByText("Live tick")).toBeInTheDocument();
    const assistant = screen.getByText("BONK · watch").closest("article");
    const system = screen.getByText("Live tick").closest("article");
    expect(assistant).toHaveClass("token-tint");
    expect(assistant?.style.getPropertyValue("--token-color")).toBe(
      "var(--chart-1)",
    );
    expect(system).not.toHaveClass("token-tint");
    expect(system?.style.getPropertyValue("--token-color")).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Add rule" }));
    expect(onAction).toHaveBeenCalledWith(
      { kind: "add_rule", label: "Add rule", address: "mint-a" },
      "mint-a",
    );
  });

  it("shows retry on error", () => {
    const onRefresh = vi.fn();
    render(
      <ChartBriefChat
        messages={[]}
        loading={false}
        error="brief failed"
        source={null}
        onRefresh={onRefresh}
        onAction={vi.fn()}
        mode="conservative"
        onModeChange={vi.fn()}
      />,
    );

    expect(screen.getByText("brief failed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRefresh).toHaveBeenCalled();
  });
});
