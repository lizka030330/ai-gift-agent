/**
 * Інструменти агентного циклу: тип AgentTool і defineTool.
 * Перенесено з Лаб. 1 (src/agent/tools.ts) без файлових інструментів —
 * у курсовій агентові потрібен лише пошук (src/gift/search-tool.ts).
 */
import { z } from 'zod';

export type ToolOutcome = 'ok' | 'error' | 'denied';

export interface AgentTool {
  readonly name: string;
  readonly description: string;
  /** JSON Schema аргументів для API. */
  readonly jsonSchema: Record<string, unknown>;
  /** Перевіряє аргументи строгою схемою zod і виконує інструмент. Не кидає винятків. */
  run(input: unknown): Promise<{ readonly outcome: ToolOutcome; readonly content: string }>;
}

/** Рядок журналу дій агента. */
export interface LogEntry {
  readonly ts: string;
  readonly tool: string;
  readonly input: unknown;
  readonly result: ToolOutcome;
  readonly session: string;
  readonly source: 'agent-loop';
}

/** Помилка інструмента не валить цикл: вона повертається моделі як результат. */
export function defineTool<S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  execute: (args: z.output<S>) => Promise<string>,
): AgentTool {
  const jsonSchema: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete jsonSchema.$schema;
  return {
    name,
    description,
    jsonSchema,
    async run(input) {
      const parsed = schema.safeParse(input);
      if (!parsed.success) {
        return { outcome: 'error', content: `Невалідні аргументи ${name}:\n${z.prettifyError(parsed.error)}` };
      }
      try {
        return { outcome: 'ok', content: await execute(parsed.data) };
      } catch (error) {
        return { outcome: 'error', content: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}
