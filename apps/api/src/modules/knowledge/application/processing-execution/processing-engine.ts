import type { ProcessSourceInput } from "./process-source.input";
import type { ProcessSourceResult } from "./process-source.result";

export interface ProcessingEngine {
  process(input: ProcessSourceInput): Promise<ProcessSourceResult>;
}
