import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";
import { menuButton } from "../../buttons.ts";
import { medusaFunctions } from "../medusaFunctions.ts";
import { config } from "../../config.ts";
import { createQRCode } from "../../utils/qrcode.ts";
import axios from "https://deno.land/x/axios@v1.6.2/mod.ts";

interface PaymentParams {
  amount: number;
  currency: string;
  username: string;
  orderId: string;
}

interface InvoiceData {
  id: string;
  paymentMethod: string;
  rate: number;
  due: string;
  destination: string;
  amount: string;
}

interface InvoiceResponse {
  data: InvoiceData[];
}

interface PaymentResponse {
  data: {
    id: string;
  };
}

const createPayment = async (params: PaymentParams): Promise<PaymentResponse> => {
  const { btcPayServer: { url, apiKey, storeId } } = config;
  
  try {
    const response = await axios({
      url: `${url}/api/v1/stores/${storeId}/invoices`,
      method: 'POST',
      headers: {
        'Authorization': `token ${apiKey}`,
        'Content-Type': 'application/json',
      },
      data: {
        amount: params.amount,
        currency: params.currency,
        metadata: {
          buyerName: params.username,
          orderId: params.orderId,
        },
      },
    });

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Payment creation failed: ${error.response?.statusText || error.message}`);
    }
    throw error;
  }
};

const getInvoiceDetails = async (invoiceId: string): Promise<InvoiceResponse> => {
  const { btcPayServer: { url, apiKey, storeId } } = config;

  try {
    const response = await axios({
      url: `${url}/api/v1/stores/${storeId}/invoices/${invoiceId}/payment-methods`,
      method: 'GET',
      headers: {
        'Authorization': `token ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Invoice details fetch failed: ${error.response?.statusText || error.message}`);
    }
    throw error;
  }
};

const processPaymentAndFetchInvoice = async (params: PaymentParams): Promise<InvoiceResponse | null> => {
  try {
    const paymentData = await createPayment(params);
    const invoiceDetails = await getInvoiceDetails(paymentData.data.id);
    return invoiceDetails;
  } catch (error) {
    log.error('Error:', error instanceof Error ? error.message : 'Unknown error');
    return null;
  }
};

export async function handleBTC(ctx: Context) {
  const userId = ctx.from?.id;
  const messageId = ctx.message?.message_id;
  const username = ctx.from?.username || 'Unknown User';

  if (!userId || !messageId) {
    await ctx.reply("⚠️ Invalid user or message ID");
    return;
  }

  try {
    const redis = getRedis();
    const cartId = await redis.get(`cart:${userId}`);

    if (!cartId) {
      await ctx.reply("⚠️ No active cart found");
      return;
    }

    // Create payment session
    const { status: createPaymentSessionStatus } = await medusaFunctions.createPaymentSession(cartId);
    if (createPaymentSessionStatus !== 200) {
      await ctx.reply("⚠️ Failed to create payment session");
      return;
    }

    // Select payment session
    const { status: paymentSessionStatus } = await medusaFunctions.selectPaymentSession(cartId, 'manual');
    if (paymentSessionStatus !== 200) {
      throw new Error('Error Selecting Payment Session');
    }

    // Confirm order
    const { data: { data }, status } = await medusaFunctions.confirmOrder(cartId);
    if (status !== 200) {
      throw new Error('Error confirming the Order');
    }

    // Clear cart data
    await redis.del(`cart:${userId}`);
    await redis.del(`cartStatus:${userId}`);

    // Process BTC payment
    const params: PaymentParams = {
      amount: data.total / 100,
      currency: data.currency_code,
      username,
      orderId: data.id,
    };

    const invoice = await processPaymentAndFetchInvoice(params);
    if (!invoice) {
      throw new Error('Error fetching Invoice');
    }

    // Prepare messages
    const orderMessage = `Order #: ${data.display_id}\n
Payment Method: ${invoice.data[0].paymentMethod}
Rate: $ ${invoice.data[0].rate} AUD/BTC 
Due: ${invoice.data[0].due}\n`;

    const destinationMessage = `Destination: ${invoice.data[0].destination}`;
    const amountMessage = `Amount: ${invoice.data[0].amount}`;

    // Generate QR code
    const qrCodeText = `bitcoin:${invoice.data[0].destination}?amount=${invoice.data[0].amount}`;
    const qrCodeBuffer = await createQRCode(qrCodeText);

    // Send messages
    await ctx.reply(orderMessage);
    await ctx.reply(destinationMessage);
    await ctx.reply(amountMessage);
    await ctx.replyWithPhoto(qrCodeBuffer, {
      caption: 'Scan this QR code to pay with Bitcoin'
    });

    // Delete original message
    await ctx.api.deleteMessage(ctx.chat.id, messageId);

  } catch (error) {
    log.error('BTC Payment Error:', error);
    await ctx.reply("⚠️ Something went wrong with the payment process", {
      reply_markup: menuButton
    });
    
    if (messageId) {
      await ctx.api.deleteMessage(ctx.chat.id, messageId);
    }
  }
} 