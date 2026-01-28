import { log } from "../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleGreeting } from "./commands/greeting.ts";
import { handleTracking } from "./commands/tracking.ts";
import { handleGroupMessage as handleGroupMessIn} from "./group_message.ts"; // 你的原有转发逻辑

export async function handleGroupMessage(ctx: Context) {
    log.info("handleGroupMessage");

  const text = ctx.message?.text || "";

  if (text.startsWith("/greeting")) {
    return await handleGreeting(ctx);
  } else if (text.startsWith("/tracking")) {
    return await handleTracking(ctx);
  } else {
    // 其他非命令型文字 ➔ 继续作为客服消息转发
    log.info("handleGroupMessage 2");
    return await handleGroupMessIn(ctx);
  }
}
