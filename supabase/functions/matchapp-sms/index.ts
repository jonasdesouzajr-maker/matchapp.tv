import { Webhook } from "npm:standardwebhooks@1.0.0";
import { parsePhoneNumberFromString } from "npm:libphonenumber-js@1.12.25/max";

// Supabase Auth Send SMS hook. Gateway JWT is replaced by signed webhook verification.
// Never log hook bodies, authentication headers, phone numbers or provider responses.
function failure(status: number) {
  return Response.json({error:{http_code:status, message:"SMS unavailable. Try another sign-in method."}},
    {status,headers:{"cache-control":"no-store"}});
}

type Hook = {sms?:{otp?:string, phone?:string}};
export async function deliver(req: Request, env: (name:string)=>string|undefined, send: typeof fetch) {
  if (req.method !== "POST") return failure(405);
  const secret = env("MATCHAPP_SMS_HOOK_SECRET");
  const deviceId = env("MATCHAPP_SMS_DEVICE_ID");
  const key = env("MATCHAPP_SMS_API_KEY");
  if (env("MATCHAPP_SIM2_ENABLED") !== "true" || !key || !secret?.startsWith("v1,whsec_") ||
      !deviceId || !/^[a-f0-9]{24}$/i.test(deviceId)) return failure(503);

  const id = req.headers.get("webhook-id") || "";
  const seconds = Number(req.headers.get("webhook-timestamp"));
  if (!/^[a-zA-Z0-9_.:-]{1,128}$/.test(id) || !Number.isSafeInteger(seconds) ||
      Math.abs(Math.floor(Date.now()/1000) - seconds) > 60) return failure(401);
  if (Number(req.headers.get("content-length")) > 65536) return failure(413);
  let data: Hook;
  try {
    const body = await req.text();
    if (body.length > 65536) return failure(413);
    data = new Webhook(secret.slice(3)).verify(body, Object.fromEntries(req.headers)) as Hook;
  } catch { return failure(401); }

  const otp = data?.sms?.otp;
  // Auth sets sms.phone to the intended target, including during a number change.
  // The saved profile can still contain a previous number. Never fall back to it.
  const phone = data?.sms?.phone;
  if (typeof otp !== "string" || !/^\d{8}$/.test(otp) || typeof phone !== "string" ||
      !/^\+?[1-9]\d{6,14}$/.test(phone)) return failure(400);
  const e164 = phone.startsWith("+") ? phone : "+"+phone;
  const number = parsePhoneNumberFromString(e164);
  if (!number || !number.isValid() || number.number !== e164 ||
      !["MOBILE","FIXED_LINE_OR_MOBILE"].includes(number.getType() || "")) return failure(400);

  const message = number.country === "BR"
    ? "MatchApp Ai: " + otp + ". Use apenas no MatchApp. Nunca pedimos seu codigo ou pagamento. Se nao solicitou, ignore."
    : "MatchApp Ai: " + otp + ". Enter only in MatchApp. We never ask for your code or payment. If you did not request it, ignore this SMS.";
  try {
    const result = await send("https://api.textbee.dev/api/v1/gateway/send-sms", {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(3500),
      headers:{"content-type":"application/json","x-api-key":key,"Idempotency-Key":"matchapp-"+id},
      body:JSON.stringify({deviceId,sim:2,recipients:[e164],message})
    });
    if (result.status === 429) return failure(429);
    if (result.status !== 200) return failure(502);
    const ack = (await result.json())?.data;
    if (ack?.success !== true || ack.recipientCount !== 1 || !ack.smsBatchId) return failure(502);
    // Provider queue acceptance only. Supabase verifies the OTP with the user.
    return Response.json({}, {headers:{"cache-control":"no-store"}});
  } catch { return failure(502); }
}

Deno.serve((req:Request) => deliver(req, name=>Deno.env.get(name), fetch));
