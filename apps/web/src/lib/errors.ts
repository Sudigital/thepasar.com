export function errorMessage(value: unknown): string {
  if (value instanceof Error && value.message.length > 0) {
    return value.message;
  }
  return "Something went wrong. Try again.";
}
