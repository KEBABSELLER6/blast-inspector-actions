function escapeForCommand(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

export function reportFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);

  console.log(`::error title=Blast Inspector::${escapeForCommand(message)}`);
  process.exitCode = 1;
}
