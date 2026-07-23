import type { LucideIcon } from "lucide-react";
import {
  Activity,
  CircleHelp,
  Database,
  FileStack,
  GitPullRequest,
  LayoutDashboard,
  Settings,
} from "lucide-react";
import type { BrainFeatureKey } from "@/shared/types/shell-navigation";

export const BRAIN_FEATURE_ICONS: Record<BrainFeatureKey, LucideIcon> = {
  overview: LayoutDashboard,
  sources: FileStack,
  processing: Activity,
  proposals: GitPullRequest,
  memory: Database,
};

export const SECONDARY_NAV_ICONS = {
  settings: Settings,
  help: CircleHelp,
} as const;
