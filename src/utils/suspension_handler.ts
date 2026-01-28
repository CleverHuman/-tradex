/**
 * Utility functions for handling account suspension errors
 */

/**
 * Checks if an error is related to account suspension
 * @param error The error object to check
 * @returns true if the error indicates account suspension
 */
export function isAccountSuspendedError(error: any): boolean {
  return error && error.message && error.message.includes("Alert! Your account has been suspended");
}

/**
 * Gets the standard suspension message
 * @returns The suspension message to display to users
 */
export function getSuspensionMessage(): string {
  return "Alert! Your account has been suspended. Please contact customer support to resolve this issue.";
}

/**
 * Handles account suspension error by sending the suspension message to the user
 * @param ctx The Telegram context
 * @param error The error object
 * @returns true if the error was a suspension error and was handled, false otherwise
 */
export async function handleSuspensionError(ctx: any, error: any): Promise<boolean> {
  if (isAccountSuspendedError(error)) {
    await ctx.reply(getSuspensionMessage(), {
      parse_mode: "Markdown",
    });
    return true;
  }
  return false;
}

/**
 * Wraps a function that might throw suspension errors and handles them appropriately
 * @param ctx The Telegram context
 * @param fn The function to execute
 * @returns The result of the function, or undefined if suspension error was handled
 */
export async function withSuspensionHandling<T>(
  ctx: any, 
  fn: () => Promise<T>
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    if (await handleSuspensionError(ctx, error)) {
      return undefined;
    }
    throw error; // Re-throw other errors
  }
} 