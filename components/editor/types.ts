import type { Proposal, Version, Work } from "@/lib/types";

export interface LlmInfo {
  configured: boolean;
  provider: string;
  model: string;
  baseUrl?: string;
}

export interface EditorData {
  work: Work;
  versions: Version[];
  proposals: Proposal[];
  llm: LlmInfo;
}

export type Selection =
  | { kind: "element"; pageId: string; elementId: string }
  | { kind: "entry"; entryId: string }
  | { kind: "action"; actionId: string }
  | { kind: "character" }
  | null;
