import { readFile } from "node:fs/promises";

export async function readPlan(path: string): Promise<unknown> {
  const text = await readFile(path, "utf8");

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      `${path} is not JSON, create it with "tofu show -json" or "terraform show -json"`,
    );
  }
}
