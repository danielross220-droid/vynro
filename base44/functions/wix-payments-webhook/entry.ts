import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import jwt from 'npm:jsonwebtoken@9.0.2';

Deno.serve(async (req) => {
  try {
    const requestBody = await req.text();
    const publicKey = Deno.env.get('WIX_PAYMENTS_WEBHOOK_PUBLIC_KEY');

    if (!publicKey) {
      console.error('Missing WIX_PAYMENTS_WEBHOOK_PUBLIC_KEY');
      return Response.json({ error: 'Webhook not configured' }, { status: 500 });
    }

    // Step 1: Verify JWT signature — fail closed if verification fails
    let rawPayload;
    try {
      rawPayload = jwt.verify(requestBody, publicKey, { algorithms: ['RS256'] });
    } catch (verifyError) {
      console.error('JWT verification failed:', verifyError.message);
      return Response.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Step 2: Parse double-nested JSON
    const event = JSON.parse(rawPayload.data);
    const eventData = JSON.parse(event.data);

    const base44 = createClientFromRequest(req);

    if (event.eventType === 'wix.ecom.v1.order_approved') {
      const order = eventData.actionEvent.body.order;
      const buyerEmail = order.buyerInfo?.email;
      const orderId = order.id;

      if (!buyerEmail) {
        console.error('No buyer email in order');
        return Response.json({ success: true });
      }

      // Extract subscription ID and plan name from line items
      let subscriptionId = null;
      let planName = null;
      for (const lineItem of order.lineItems) {
        if (lineItem.subscriptionInfo) {
          subscriptionId = lineItem.subscriptionInfo.id;
        }
        planName = lineItem.productName?.original || planName;
      }

      // Determine plan from product name
      const nameLower = (planName || '').toLowerCase();
      const plan = nameLower.includes('agency') ? 'agency'
        : nameLower.includes('pro') ? 'pro'
        : 'starter';

      // Check if client already exists (idempotency — webhooks can be retried)
      const existing = await base44.asServiceRole.entities.Client.filter({ email: buyerEmail });
      if (existing.length > 0) {
        const existingClient = existing[0];
        // Don't downgrade an already-active client back to pending
        const newStatus = existingClient.status === 'active' ? 'active' : 'pending_onboarding';
        await base44.asServiceRole.entities.Client.update(existingClient.id, {
          subscriptionId: subscriptionId || existingClient.subscriptionId,
          orderId: orderId || existingClient.orderId,
          plan,
          status: newStatus,
        });
        console.log(`Updated existing client ${existingClient.id} for ${buyerEmail}`);
      } else {
        const newClient = await base44.asServiceRole.entities.Client.create({
          email: buyerEmail,
          subscriptionId,
          orderId,
          plan,
          status: 'pending_onboarding',
        });
        console.log(`Created new client ${newClient.id} for ${buyerEmail}, plan: ${plan}`);
      }

    } else if (
      event.eventType === 'wix.ecom.subscription_contracts.v1.subscription_contract_canceled' ||
      event.eventType === 'wix.ecom.subscription_contracts.v1.subscription_contract_expired'
    ) {
      const subscriptionContract = eventData.actionEvent.body.subscriptionContract;
      const subscriptionId = subscriptionContract.id;

      // Find client by subscription ID and mark as cancelled
      const clients = await base44.asServiceRole.entities.Client.filter({ subscriptionId });
      if (clients.length > 0) {
        await base44.asServiceRole.entities.Client.update(clients[0].id, { status: 'cancelled' });
        console.log(`Cancelled client ${clients[0].id} (subscription ${subscriptionId})`);
      } else {
        console.log(`No client found for subscription ${subscriptionId}`);
      }
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});