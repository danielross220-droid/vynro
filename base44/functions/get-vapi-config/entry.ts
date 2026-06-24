import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const publicKey = Deno.env.get("VAPI_PUBLIC_KEY");
    if (!publicKey) {
      console.error("VAPI_PUBLIC_KEY not set");
      return Response.json({ error: "Vapi public key not configured" }, { status: 500 });
    }
    return Response.json({ publicKey });
  } catch (error) {
    console.error("get-vapi-config error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});