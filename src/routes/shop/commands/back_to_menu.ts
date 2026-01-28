import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { handleStart } from "./handle_start.ts";

export async function handleBackToMenu(ctx: CallbackQueryContext) {
  try {
    log.info("User requested back to menu");
    
    // Answer the callback query first
    await safeAnswerCallback(ctx, "🏠 Returning to main menu...");
    
    // Call the start command handler to show the main menu
    await handleStart(ctx);
    
  } catch (err) {
    log.error("Error in handleBackToMenu:", err);
    await ctx.reply("⚠️ Error returning to menu. Please try /start");
  }
} 
