import {
  ChevronsUpDown,
  Coins,
  ListChecks,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import logo from "@/assets/thepasar-logo.svg";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const ADD_ITEMS: Array<{
  label: string;
  icon: LucideIcon;
  prop: "onAddToken" | "onAddStrategy" | "onAddPrediction";
}> = [
  { label: "Token", icon: Coins, prop: "onAddToken" },
  { label: "Strategy", icon: ListChecks, prop: "onAddStrategy" },
  { label: "Prediction", icon: TrendingUp, prop: "onAddPrediction" },
];

export function WorkspaceSwitcher({
  onOverview,
  onAddToken,
  onAddStrategy,
  onAddPrediction,
  readOnly = false,
}: {
  onOverview: () => void;
  onAddToken: () => void;
  onAddStrategy: () => void;
  onAddPrediction: () => void;
  readOnly?: boolean;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const actions = { onAddToken, onAddStrategy, onAddPrediction };

  function choose(action: () => void) {
    if (isMobile) {
      setOpenMobile(false);
    }
    action();
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg border border-sidebar-border bg-sidebar-accent">
                <img src={logo} alt="" className="size-5" />
              </div>
              <div className="grid flex-1 text-start text-sm leading-tight">
                <span className="truncate font-semibold">Pasar Watch</span>
                <span className="truncate text-xs">Solana long-tail</span>
              </div>
              <ChevronsUpDown className="ms-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            align="start"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              Workspace
            </DropdownMenuLabel>
            <DropdownMenuItem
              className="gap-2 p-2"
              onSelect={() => choose(onOverview)}
            >
              <div className="flex size-6 items-center justify-center rounded-sm border">
                <img src={logo} alt="" className="size-4" />
              </div>
              Pasar Watch
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              Add
            </DropdownMenuLabel>
            {ADD_ITEMS.map(({ label, icon: Icon, prop }) => (
              <DropdownMenuItem
                key={label}
                className="gap-2 p-2"
                disabled={readOnly}
                onSelect={() => choose(actions[prop])}
              >
                <div className="flex size-6 items-center justify-center rounded-md border bg-background">
                  <Icon className="size-4" />
                </div>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
