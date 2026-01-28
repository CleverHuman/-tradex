import { log } from "../../../utils/logger.ts";
// handle_change_address.ts
import { CallbackQueryContext, Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setAwaitingAddress, clearAwaitingAddress, isAwaitingAddress } from "./address_state.ts";
import { handleCheckoutClick, handleInputConfirmAddress } from "./checkout_click.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

export interface Address {
  name: string;
  address1: string;
  address2?: string;
  address3?: string;
  city: string;
  state: string;
  postcode: string;
}

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleChangeAddress(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ failed to identify user info");
    }

    setAwaitingAddress(userId);
    await safeAnswerCallback(ctx);
    await ctx.reply(
`📮 <b>Address Template</b>

Please DIVIDE address details with COMMAS (,)

<b>Basic Format (5 fields):</b>
Full name, Address1, City, State, Postcode
Example: John Lennon, 67 Penny Lane, Liverpool, NSW, 2170

<b>Extended Format (6 fields):</b>
Full name, Address1, Address2, City, State, Postcode
Example: John Lennon, Parcel Locker 12345, 67 Penny Lane, Liverpool, NSW, 2170

<b>Full Format (7 fields):</b>
Full name, Address1, Address2, Address3, City, State, Postcode
Example: John Lennon, 59 Pitt St, Shopping Centre, Parcel Locker 12345, Sydney, NSW, 2000

Be advised, if the address form isn't correct, the ordering process will be delayed`,
      { parse_mode: "HTML" }
    );
  } catch (err) {
    log.error("Error in handleChangeAddress:", err);
    await ctx.reply("⚠️ failed to start address change process, please try again later.");
  }
}

export async function handleClientAddressInput(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId || !isAwaitingAddress(userId)) return;

  const text = ctx.message?.text?.trim();
  if (!text) {
    return await ctx.reply("⚠️ invalid address input, please try again.");
  }

  const parts = text.split(",").map((p) => p.trim());
  
  // 检查地址字段数量（5个、6个或7个字段）
  if (parts.length !== 5 && parts.length !== 6 && parts.length !== 7) {
    return await ctx.reply(
      `📮 <b>Address Template</b>
      
      Please DIVIDE address details with COMMAS (,)
      
      <b>Basic Format (5 fields):</b>
      Full name, Address1, City, State, Postcode
      Example: John Lennon, 67 Penny Lane, Liverpool, NSW, 2170
      
      <b>Extended Format (6 fields):</b>
      Full name, Address1, Address2, City, State, Postcode
      Example: John Lennon, Parcel Locker 12345, 67 Penny Lane, Liverpool, NSW, 2170
      
      <b>Full Format (7 fields):</b>
      Full name, Address1, Address2, Address3, City, State, Postcode
      Example: John Lennon, 59 Pitt St, Shopping Centre, Parcel Locker 12345, Sydney, NSW, 2000
      
      Be advised, if the address form isn't correct, the ordering process will be delayed`,
      { parse_mode: "HTML" }
    );
  }

  // 根据字段数量构建地址对象
  let addressObj: Address;
  if (parts.length === 7) {
    addressObj = {
      name: parts[0],
      address1: parts[1],
      address2: parts[2],
      address3: parts[3],
      city: parts[4],
      state: parts[5],
      postcode: parts[6],
    };
  } else if (parts.length === 6) {
    addressObj = {
      name: parts[0],
      address1: parts[1],
      address2: parts[2],
      city: parts[3],
      state: parts[4],
      postcode: parts[5],
    };
  } else {
    addressObj = {
      name: parts[0],
      address1: parts[1],
      city: parts[2],
      state: parts[3],
      postcode: parts[4],
    };
  }

  // 存储为 JSON 字符串 - 使用统一的key格式
  await redisInstance.set(`user:${userId}:address`, JSON.stringify(addressObj), {
    ex: 600, // 10分钟有效期
  });

  await clearAwaitingAddress(userId);
  await ctx.reply("✅ Your address has been updated successfully!");

  // 继续下一步（显示确认页面）
  await handleInputConfirmAddress(ctx);
}
