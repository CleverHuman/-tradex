export async function handleAddPointsCallback(ctx: any) {
    const callbackData = ctx.callbackQuery?.data;
    if (!callbackData) return;
  
    const userId = parseInt(callbackData.split("_").pop());
  
    let message = "";
  
    if (callbackData.startsWith("addpoints_web")) {
      message = "Thank you so much for referring our website to your friend. 10 points have been awarded to your account. You can check your points on your profile.";
    } else if (callbackData.startsWith("addpoints_tgshop")) {
      message = "Thank you so much for referring our shop to your friend. 10 points have been awarded to your account. You can check your points on your profile.";
    } else if (callbackData.startsWith("addpoints_channel")) {
      message = "Thank you so much for referring our channel to your friend. 10 points have been awarded to your account. You can check your points on your profile.";
    } else if (callbackData.startsWith("addpoints_ads")) {
      message = "Thank you for advertising Fruit Market. 10 points have been awarded to your account. You can check your points on your profile.";
    }
  
    await ctx.api.sendMessage(userId, message);
    await ctx.answerCallbackQuery();
  }
  