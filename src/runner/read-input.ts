export function readInput(name: string): string {
  const value = process.env[`INPUT_${name.toUpperCase()}`]?.trim();

  if (!value) {
    throw new Error(`The "${name}" input is missing`);
  }

  return value;
}
