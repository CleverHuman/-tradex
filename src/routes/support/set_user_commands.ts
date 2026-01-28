import { log } from "../../utils/logger.ts";
import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function setupStartCommand(bot: Bot) {
  const commands = [
    { command: "start", description: "Start the bot" },
  ];

  const maxRetries = 3;
  let retryCount = 0;

  while (retryCount < maxRetries) {
    try {
      await bot.api.setMyCommands(commands, {
        scope: { type: "all_private_chats" }, // ✅ 只对私聊生效
      });
      log.info("✅ /start command registered for private chats only!");
      return;
    } catch (error) {
      retryCount++;
      log.error(`Failed to set commands (attempt ${retryCount}/${maxRetries}):`, error);
      
      if (retryCount === maxRetries) {
        log.error("❌ Failed to set commands after all retries");
        // Don't throw the error, just log it and continue
        return;
      }
      
      // Wait for 2 seconds before retrying
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}
