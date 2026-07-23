export type ShellOrganization = {
  id: string;
  name: string;
  initials: string;
};

export type ShellBrain = {
  id: string;
  name: string;
};

export type ShellUser = {
  id: string;
  name: string;
  roleLabel: string;
  initials: string;
};

export type BrainFeatureKey =
  | "overview"
  | "sources"
  | "processing"
  | "proposals"
  | "memory";

export type BrainFeatureNavItem = {
  key: BrainFeatureKey;
  label: string;
  pathSegment: BrainFeatureKey;
};

export type SecondaryNavItem = {
  key: "settings" | "help";
  label: string;
  href: string;
  external?: boolean;
};
