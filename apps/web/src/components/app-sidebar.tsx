import {
  Bell,
  Compass,
  LayoutList,
  LineChart,
  ListChecks,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { NavUser } from "@/components/nav-user";
import type { ManageTab } from "@/components/manage-sheet";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const NAV: Array<{ tab: ManageTab; label: string; icon: LucideIcon }> = [
  { tab: "watchlist", label: "Watchlist", icon: LayoutList },
  { tab: "strategies", label: "Strategies", icon: ListChecks },
  { tab: "predictions", label: "Predictions", icon: TrendingUp },
  { tab: "signals", label: "Signals", icon: Bell },
];

export function AppSidebar({
  identity,
  activeTab,
  explorerOpen = false,
  signalCount,
  onOverview,
  onExplorer,
  onNavigate,
  onAddToken,
  onAddStrategy,
  onAddPrediction,
  onTelegram,
  onLogout,
  readOnly = false,
}: {
  identity: string;
  activeTab: ManageTab | null;
  explorerOpen?: boolean;
  signalCount: number;
  onOverview: () => void;
  onExplorer?: () => void;
  onNavigate: (tab: ManageTab) => void;
  onAddToken: () => void;
  onAddStrategy: () => void;
  onAddPrediction: () => void;
  onTelegram: () => void;
  onLogout: () => void;
  readOnly?: boolean;
}) {
  const { setOpenMobile } = useSidebar();

  function visit(action: () => void) {
    setOpenMobile(false);
    action();
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <WorkspaceSwitcher
          onOverview={() => visit(onOverview)}
          onAddToken={() => visit(onAddToken)}
          onAddStrategy={() => visit(onAddStrategy)}
          onAddPrediction={() => visit(onAddPrediction)}
          readOnly={readOnly}
        />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>General</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Chart"
                  isActive={activeTab === null && !explorerOpen}
                  onClick={() => visit(onOverview)}
                >
                  <LineChart />
                  <span>Chart</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {onExplorer && !readOnly ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Explorer"
                    isActive={explorerOpen}
                    onClick={() => visit(onExplorer)}
                  >
                    <Compass />
                    <span>Explorer</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              {NAV.map(({ tab, label, icon: Icon }) => (
                <SidebarMenuItem key={tab}>
                  <SidebarMenuButton
                    tooltip={label}
                    isActive={activeTab === tab}
                    onClick={() => visit(() => onNavigate(tab))}
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                  {tab === "signals" && signalCount > 0 ? (
                    <SidebarMenuBadge>{signalCount}</SidebarMenuBadge>
                  ) : null}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          identity={identity}
          onTelegram={() => visit(onTelegram)}
          onLogout={onLogout}
          readOnly={readOnly}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
