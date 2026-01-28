// routes/utils/qrcode.ts
import { qrcode } from "https://deno.land/x/qrcode@v2.0.0/mod.ts";

export async function createQRCode(text: string): Promise<Uint8Array> {
  const pngBuffer = await qrcode(text, {
    scale: 10,
    type: "png", // 注意这里是 "png"，不是 "image/png"
  });

  // qrcode() 返回的是 ArrayBuffer，需转成 Uint8Array 才能写入文件
  return new Uint8Array(pngBuffer);
}
