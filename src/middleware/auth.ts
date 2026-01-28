import { MiddlewareFn } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export const authMiddleware: MiddlewareFn = async (ctx, next) => {
  const isAuthorized = ctx.session?.userId !== undefined;
  if (!isAuthorized && ctx.message?.text !== "/start") {
    await ctx.reply("Please login to continue. Use /start.");
    return;
  }
  await next();
};