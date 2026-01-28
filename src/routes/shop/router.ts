import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleEnterShop } from "./enter_shop.ts";
import { handleProductSelection } from "./handle_product_selection.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
// 下面几个处理器将在后续继续实现
import { handleVariantSelection } from "./handle_variant_selection.ts";
import { setRedis as setHandleQuantitySelect, handleQuantitySelect } from "./handle_quantity_select.ts";
//import { setRedis as setHandleCustomQuantityRequest, handleCustomQuantityRequest } from "./handle_custom_quantity.ts";
//import { handleCustomQuantityRequest } from "./handle_custom_quantity.ts";
import {setRedis as setHandleQuantitySelectRedis} from "./handle_quantity_select.ts";
import {setRedis as setHandleCustomQuantityRequestRedis} from "./handle_custom_quantity.ts";
import {setRedis as setHandleCheckoutClickRedis} from "./commands/checkout_click.ts";
import {setRedis as setHandleConfirmAddressRedis} from "./commands/confirm_address.ts";
import {setRedis as setHandleShippingSelectRedis} from "./commands/shipping_select.ts";
import {setRedis as setHandleConfirmOrderRedis} from "./commands/handleConfirmOrder.ts"; 

import {setRedis as setCartClickUiRedis} from "./cart_click_ui.ts";
import {setRedis as setPaymentSelectRedis} from "./commands/payment_select.ts";
import {setRedis as setPaymentDoneRedis} from "./commands/payment_done.ts";

import { handleCheckoutClick } from "./commands/checkout_click.ts";
import { handleConfirmAddress } from "./commands/confirm_address.ts";
import { handleShippingSelect } from "./commands/shipping_select.ts";
//this file is not exist
import { handleConfirmOrder } from "./commands/handleConfirmOrder.ts";

import { handlePaymentSelect } from "./commands/payment_select.ts";
import { handlePaymentDone } from "./commands/payment_done.ts";
import { handleCopyAddress } from "./commands/copy_address.ts";
import { handleBackToMenu } from "./commands/back_to_menu.ts";

import { handleContinueShopping } from "./commands/handle_continue_shopping.ts";

import { setRedis as setRegisterOrdersClickRedis, registerOrdersClick } from "./callback/orders_click_callback.ts";

//import { setRedis as setRegisterCartClickRedis, registerCartClick } from "./callback/cart_click_callback.ts";

import { setRedis as setHandleCartClickRedis, handleCartClick } from "./cart_click_ui.ts";

import { setRedis as setGenerateOrdersMessageRedis } from "./utils/generate_orders_message.ts";

import { setRedis as setGenerateOrderDetailsRedis } from "./utils/generate_order_details.ts";

import { setRedis as setAddressStateRedis } from "./commands/address_state.ts";
import { setRedis as setHandleChangeAddressRedis } from "./commands/handleChangeAddress.ts";
import { handleChangeAddress } from "./commands/handleChangeAddress.ts";
import { handleViewProfile } from "./commands/handle_profile.ts";
import { handleViewPolicy } from "./commands/handle_policy.ts";
import { handleClosePolicy } from "./commands/handle_policy.ts";
import { setRedis as setAuthRedis } from "../../middleware/apiauth.ts";

import { handleCustomQuantityRequest } from "./handle_custom_quantity.ts";
import { setRedis as setCustomQuantityStateRedis } from "./handle_custom_quantity.ts";

import { setRedis as setAwaitingAddressInputRedis } from "./state/address_input_state.ts";
import { setRedis as setHandleManualAddressInputRedis } from "./commands/handleManualAddress.ts";

import { setRedis as setHandleQuickReplyRedis } from "../support/context/redis_context.ts";

import { handleRemoveProduct, setRedis as setHandleRemoveProductRedis } from "./handle_remove_product.ts";

import { setRedis as setMessageCleanerRedis } from "../../utils/message_cleaner.ts";

let redisInstance: any = null;



export function setRedis(redis: any) {
  redisInstance = redis;

  //set redis for all handlers
  setAuthRedis(redis);

  setHandleQuantitySelectRedis(redis);
  setHandleCustomQuantityRequestRedis(redis);
  setHandleQuantitySelect(redis);
  setCartClickUiRedis(redis);
  setHandleCheckoutClickRedis(redis);
  setHandleConfirmAddressRedis(redis);
  setHandleShippingSelectRedis(redis);
  setHandleConfirmOrderRedis(redis);

  setPaymentSelectRedis(redis);
  setPaymentDoneRedis(redis);

  setHandleCartClickRedis(redis);
  setRegisterOrdersClickRedis(redis);

  setGenerateOrdersMessageRedis(redis);
  setGenerateOrderDetailsRedis(redis);

  setAddressStateRedis(redis);

  setHandleCustomQuantityRequestRedis(redis);
  setAwaitingAddressInputRedis(redis);
  setHandleManualAddressInputRedis(redis);

  setHandleQuickReplyRedis(redis);

  setHandleRemoveProductRedis(redis);
  
  setMessageCleanerRedis(redis);

  setHandleChangeAddressRedis(redis);

}


export function registerShopRoutes(bot: Bot) {

  //registerCartClick(bot);

  registerOrdersClick(bot);


  bot.callbackQuery("view_cart", handleCartClick); 
  bot.callbackQuery("view_profile", handleViewProfile);
  bot.callbackQuery("view_policy", handleViewPolicy);
  bot.callbackQuery("close_policy", handleClosePolicy);
  bot.callbackQuery("enter_shop", handleEnterShop);
  bot.callbackQuery(/^product_.+$/, handleProductSelection);
  bot.callbackQuery(/^variant_.+$/, handleVariantSelection);

  bot.callbackQuery(/^quantity_.+$/, handleQuantitySelect);

  bot.callbackQuery(/^custom_.+$/, handleCustomQuantityRequest);

    // 新增部分 👇
    bot.callbackQuery("change_address", handleChangeAddress);

    bot.callbackQuery("add_discount", async (ctx) => {
      await redisInstance.set(`state:${ctx.from.id}`, "awaiting_discount_code");
      await safeAnswerCallback(ctx);
      await ctx.reply("💬 Please enter your discount code or type 'skip' to continue.");
  });
  

    bot.callbackQuery("checkout_click", handleCheckoutClick);
    bot.callbackQuery("confirm_address", handleConfirmAddress);
    bot.callbackQuery(/^select_shipping_.+$/, handleShippingSelect);
  
     // ✅ 新增：确认下单按钮
    bot.callbackQuery("confirm_order_now", handleConfirmOrder);
    // 支付流程
    bot.callbackQuery(/^pay_(btc|usdt|xmr)$/, handlePaymentSelect);
    bot.callbackQuery(/^payment_done_.+$/, handlePaymentDone);

    bot.callbackQuery("continue_shopping", handleContinueShopping);

    bot.callbackQuery(/^remove_product:.+$/, handleRemoveProduct);

    // 注册复制地址回调
    bot.callbackQuery(/^copy_address_.+$/, handleCopyAddress);

    // 注册返回主菜单回调
    bot.callbackQuery("back_to_menu", handleBackToMenu);

}