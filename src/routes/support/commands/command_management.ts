import { log } from "../../../utils/logger.ts";
import { Context, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";

// Command state management
const COMMAND_STATES = new Map<number, {
  state: 'selecting' | 'editing' | 'adding' | 'confirming_remove',
  command?: string,
  tempData?: any
}>();

// Redis keys for command management state
const COMMAND_MANAGEMENT_KEY = "command_management:";

const botCommands = [
  { command: "help", description: "Show all available commands and usage" },
  { command: "greeting", description: "Send greeting to client" },
  { command: "tracking", description: "Request tracking info" },
  { command: "order_issue", description: "Report order issue" },
  { command: "delivery_issue", description: "Report delivery problem" },
  { command: "it_issue", description: "Report technical issue" },
  { command: "membership_level", description: "Check membership level" },
  { command: "add_points", description: "Add loyalty points" },
  { command: "payment", description: "Confirm payment" },
  { command: "complete_conversation", description: "Close support session" },
  { command: "manage_reply", description: "Manage support commands (Admin only)" },
];

// Function to update bot commands
async function updateBotCommands(ctx: Context) {
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  const redis = getRedis();
  const commands = await redis.keys("command:*");
  //const botCommands = [];

  for (const cmd of commands) {
    const commandName = cmd.replace("command:", "");
    const description = await redis.get(cmd) || "default description";
    log.debug("commandName", commandName);
    log.debug("description", description);
    botCommands.push({
      command: commandName, // Don't add / here, Telegram bot API expects command without /
      description: description
    });
  }

  try {
    await ctx.api.setMyCommands(botCommands, {
      //scope: { type: "chat", chat_id: ctx.chat.id }
      scope: { type: "chat", chat_id: SUPPORT_GROUP_ID }
    });
  } catch (err) {
    log.error("Error setting bot commands:", err);
  }
}

// Function to get the actual Redis key for a command
// This handles case sensitivity issues with existing commands
async function getActualCommandKey(redis: any, commandName: string): Promise<string | null> {
  // First try exact match
  if (await redis.exists(`command:${commandName}`)) {
    return `command:${commandName}`;
  }
  
  // If not found, get all command keys and find case-insensitive match
  const allCommandKeys = await redis.keys("command:*");
  for (const key of allCommandKeys) {
    if (key.toLowerCase() === `command:${commandName.toLowerCase()}`) {
      return key;
    }
  }
  
  return null;
}

export async function handleCommandManagement(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId) return;

  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  
  try {
    const member = await ctx.api.getChatMember(SUPPORT_GROUP_ID, userId);
    const isAdmin = ["administrator", "creator"].includes(member.status);

    if (!isAdmin) {
      return await ctx.reply("🚫 You don't have permission to manage replies.", {
        reply_to_message_id: ctx.message?.message_id,
      });
    }

    const keyboard = new InlineKeyboard()
      .text("➕ Add New Title", "cmd_add").row()
      .text("📝 Edit Existing Reply", "cmd_edit").row()
      .text("❌ Remove Title", "cmd_remove");

    await ctx.reply("🔧 Reply Management Menu:", {
      reply_markup: keyboard,
      reply_to_message_id: ctx.message?.message_id,
    });

  } catch (err) {
    log.error("❌ Error checking admin status:", err);
    return await ctx.reply("⚠️ Failed to verify your permissions.");
  }
}

export async function handleCommandCallback(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith("cmd_")) return;

  const userId = ctx.from?.id;
  log.debug("userId", userId);
  log.debug("callbackQuery message_id", ctx.callbackQuery?.message?.message_id);
  if (!userId) return;

  const action = data.replace("cmd_", "");
  const redis = getRedis();

  // Get the topic ID from the callback message
  const topicId = ctx.callbackQuery?.message?.message_thread_id;

  // Handle cancel action
  if (action === "cancel") {
    // Delete the message
    if (ctx.callbackQuery?.message) {
      try {
        await ctx.api.deleteMessage(ctx.callbackQuery.message.chat.id, ctx.callbackQuery.message.message_id);
      } catch (err) {
        log.error("Failed to delete message:", err);
      }
    }
    // Clear command state
    COMMAND_STATES.delete(userId);
    await redis.del(`${COMMAND_MANAGEMENT_KEY}${userId}`);
    await ctx.answerCallbackQuery();
    return;
  }

  switch (action) {
    case "add":
      COMMAND_STATES.set(userId, { state: 'adding' });
      // Set command management state in Redis
      await redis.set(`${COMMAND_MANAGEMENT_KEY}${userId}`, "adding");
      await ctx.reply("What is a new title?", {
        reply_to_message_id: ctx.callbackQuery?.message?.message_id,
        message_thread_id: topicId
      });
      break;

    case "edit":
      const commands = await redis.keys("command:*");
      if (commands.length === 0) {
        await ctx.reply("No commands available to edit.", {
          message_thread_id: topicId
        });
        return;
      }

      const keyboard = new InlineKeyboard();
      for (const cmd of commands) {
        // Display the command name as is with / prefix
        const commandName = cmd.replace("command:", "");
        // Store the original key to ensure we can find it later
        keyboard.text(`/${commandName}`, `edit_${cmd}`).row();
      }

      await ctx.reply("Where would you like to set your reply?", {
        reply_markup: keyboard,
        message_thread_id: topicId
      });
      break;

    case "remove":
      const removeCommands = await redis.keys("command:*");
      if (removeCommands.length === 0) {
        await ctx.reply("No commands available to remove.", {
          message_thread_id: topicId
        });
        return;
      }

      const removeKeyboard = new InlineKeyboard();
      for (const cmd of removeCommands) {
        // Display the command name as is with / prefix
        const commandName = cmd.replace("command:", "");
        // Store the original key to ensure we can find it later
        removeKeyboard.text(`❌ /${commandName}`, `remove_${cmd}`).row();
      }

      await ctx.reply("Select a title to remove:", {
        reply_markup: removeKeyboard,
        message_thread_id: topicId
      });
      break;
  }

  await ctx.answerCallbackQuery();
}

export async function handleCommandEdit(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith("edit_")) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  // Use the full Redis key directly
  const commandKey = data.replace("edit_", "");
  const commandName = commandKey.replace("command:", "");
  
  COMMAND_STATES.set(userId, { 
    state: 'editing',
    command: commandKey  // Store the full Redis key
  });

  const topicId = ctx.callbackQuery?.message?.message_thread_id;
  const redis = getRedis();

  // Set command management state in Redis
  await redis.set(`${COMMAND_MANAGEMENT_KEY}${userId}`, "editing");

  await ctx.reply(` /${commandName}\n What would you like to say?`, {
    //reply_markup: new InlineKeyboard().text("Cancel", "cmd_cancel"),
    message_thread_id: topicId
  });

  await ctx.answerCallbackQuery();
}

export async function handleCommandRemove(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith("remove_")) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  // Use the full Redis key directly
  const commandKey = data.replace("remove_", "");
  const commandName = commandKey.replace("command:", "");
  
  COMMAND_STATES.set(userId, {
    state: 'confirming_remove',
    command: commandKey  // Store the full Redis key
  });

  const topicId = ctx.callbackQuery?.message?.message_thread_id;

  const confirmKeyboard = new InlineKeyboard()
    .text("✅ Yes, remove it", `confirm_remove_${commandKey}`).row()
    .text("❌ No, cancel", "cmd_cancel");

  await ctx.reply(`Are You sure you want to remove /${commandName}?`, {
    reply_markup: confirmKeyboard,
    message_thread_id: topicId
  });

  await ctx.answerCallbackQuery();
}

export async function handleCommandConfirmRemove(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith("confirm_remove_")) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  // Use the full Redis key directly
  const commandKey = data.replace("confirm_remove_", "");
  const redis = getRedis();
  const topicId = ctx.callbackQuery?.message?.message_thread_id;

  // Delete the command using the exact key
  await redis.del(commandKey);
  await ctx.reply("The title is removed successfully!", {
    message_thread_id: topicId
  });

  COMMAND_STATES.delete(userId);
  await redis.del(`${COMMAND_MANAGEMENT_KEY}${userId}`);
  // Update bot commands after removing command
  await updateBotCommands(ctx);
  await ctx.answerCallbackQuery();
}

export async function handleCommandInput(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const state = COMMAND_STATES.get(userId);
  if (!state) return false;

  const text = ctx.message?.text;
  if (!text) return false;

  const redis = getRedis();
  const topicId = ctx.message?.message_thread_id;

  switch (state.state) {
    case 'adding':
      // Convert command name to lowercase when adding new commands
      // Remove slash if user entered it
      let commandName = text.trim().toLowerCase();
      if (commandName.startsWith("/")) {
        commandName = commandName.substring(1);
      }
      
      if (!commandName) {
        await ctx.reply("❌ Title cannot be empty", {
          message_thread_id: topicId
        });
        return true;
      }
      await redis.set(`command:${commandName}`, "");
      await ctx.reply(`The title /${commandName} is added successfully!`, {
        message_thread_id: topicId
      });
      COMMAND_STATES.delete(userId);
      await redis.del(`${COMMAND_MANAGEMENT_KEY}${userId}`);
      // Update bot commands after adding new command
      await updateBotCommands(ctx);
      return true;

    case 'editing':
      if (!state.command) return false;
      
      // Use the stored full Redis key directly
      const commandKey = state.command;
      await redis.set(commandKey, text);
      
      await ctx.reply(`✅ Reply has been updated.`, {
        message_thread_id: topicId
      });
      COMMAND_STATES.delete(userId);
      await redis.del(`${COMMAND_MANAGEMENT_KEY}${userId}`);
      // Update bot commands after editing command
      await updateBotCommands(ctx);
      return true;
  }

  return false;
}

// Function to check if a user is in command management mode
export async function isInCommandManagement(userId: number): Promise<boolean> {
  const redis = getRedis();
  const state = await redis.get(`${COMMAND_MANAGEMENT_KEY}${userId}`);
  return state !== null;
} 