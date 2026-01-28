import { log } from "../../utils/logger.ts";
import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
//import { handleGreeting } from "./commands/greeting.ts";
import { handleTracking } from "./commands/tracking.ts";
import { handleOrderIssue } from "./commands/order_issue.ts";
import { handleDeliveryIssue } from "./commands/delivery_issue.ts";
import { handleItIssue } from "./commands/it_issue.ts";
import { handleMembershipLevel } from "./commands/membership_level.ts";
//import { handleAddPoints } from "./commands/add_points.ts";
import { handlePayment } from "./commands/payment.ts";
import { handleCompleteConversation } from "./commands/complete_conversation.ts";
import { handleDebugCache } from "./commands/debug_cache.ts";


//unused for above commands
//working on status
import { handleGreetingCommand } from "./commands/greeting_command.ts";

import { setRedis as setSupportRedis } from "./context/redis_context.ts";
let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
  setSupportRedis(redis);
}


export function registerSupportCommands(bot: Bot) {
    //log.debug("registerSupportCommands");
    //bot.command("greeting", handleGreetingCommand);
    /*
  bot.command("greeting", handleGreeting);
  bot.command("tracking", handleTracking);
  bot.command("order_issue", handleOrderIssue);
  bot.command("delivery_issue", handleDeliveryIssue);
  bot.command("it_issue", handleItIssue);
  bot.command("membership_level", handleMembershipLevel);
  bot.command("add_points", handleAddPoints);
  bot.command("payment", handlePayment);
  bot.command("complete_conversation", handleCompleteConversation);
  */
  //bot.command("payment", handlePayment);
  //bot.command("debug_cache", handleDebugCache);
}

