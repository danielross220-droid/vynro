import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { subscriptionId, email } = body;

    if (!email) {
      return Response.json({ error: 'Email is required' }, { status: 400 });
    }

    // Find the client
    const clients = await base44.asServiceRole.entities.Client.filter({ email });
    if (clients.length === 0) {
      return Response.json({ error: 'Client not found' }, { status: 404 });
    }

    const client = clients[0];
    
    if (!client.subscriptionId) {
      return Response.json({ error: 'This client does not have an active subscription' }, { status: 400 });
    }
    
    const actualSubscriptionId = client.subscriptionId;

    // Cancel subscription with Base44 Payments API
    const apiKey = Deno.env.get('WIX_PAYMENTS_API_KEY');
    const siteId = Deno.env.get('WIX_PAYMENTS_SITE_ID');

    if (!apiKey || !siteId) {
      console.error('Missing WIX_PAYMENTS credentials');
      return Response.json({ error: 'Payment service not configured' }, { status: 500 });
    }

    const cancelUrl = `https://www.wixapis.com/payments/base44/v1/subscriptions/${actualSubscriptionId}/cancel`;
    
    console.log(`Cancelling subscription ${actualSubscriptionId} for ${email}`);
    
    const cancelResponse = await fetch(cancelUrl, {
      method: 'POST',
      headers: {
        'Authorization': apiKey,
        'wix-site-id': siteId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subscription_id: actualSubscriptionId,
        immediate: false,
        reason: 'Cancelled by user',
      }),
    });

    if (!cancelResponse.ok) {
      const errText = await cancelResponse.text();
      console.error('Base44 Payments cancel failed:', cancelResponse.status, errText);
      console.error('Request details - URL:', cancelUrl);
      console.error('Request details - subscriptionId:', subscriptionId);
      return Response.json({ 
        error: 'Failed to cancel subscription with payment provider',
        details: errText.substring(0, 200)
      }, { status: 500 });
    }

    // Update client status to cancelled
    await base44.asServiceRole.entities.Client.update(client.id, {
      status: 'cancelled',
    });

    console.log(`Subscription ${subscriptionId} cancelled for ${email}`);

    return Response.json({ success: true, message: 'Subscription cancelled' });
  } catch (error) {
    console.error('cancel-subscription error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});