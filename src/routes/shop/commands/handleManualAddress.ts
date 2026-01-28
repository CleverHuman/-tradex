// routes/shop/checkout/handle_manual_address_request.ts
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setAwaitingAddressInput } from "../state/address_input_state.ts"
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}


export async function handleManualAddressRequest(ctx: CallbackQueryContext) {
  const userId = ctx.from?.id;
  if (!userId) {
    return await safeAnswerCallback(ctx, "⚠️ failed to identify user info");
  }

  await setAwaitingAddressInput(userId);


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
}


// routes/shop/checkout/handle_manual_address_input.ts
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

import { isAwaitingAddressInput, clearAwaitingAddressInput } from "../state/address_input_state.ts";
import { handleInputConfirmAddress } from "./checkout_click.ts";
import { Address } from "./handleChangeAddress.ts";

  export async function handleManualAddressInput(ctx: Context) {
    const userId = ctx.from?.id;
    const text = ctx.message?.text;
  
    if (!userId || !text) return;
  
    const awaiting = await isAwaitingAddressInput(userId);
    if (!awaiting) return;
  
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

   
  
    // save as JSON string, for uniform processing
    await redisInstance.set(`user:${userId}:address`, JSON.stringify(addressObj), {
      ex: 600,
    });
  
    await clearAwaitingAddressInput(userId);
  
    await ctx.reply(
      "✅ Your address has been received and recorded temporarily.\nThank you!"
    );
  
    await handleInputConfirmAddress(ctx); // optional next logic
  }