import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const PLANS = {
  starter: { name: 'Vynro Starter', price: '79' },
  pro: { name: 'Vynro Pro', price: '149' },
  agency: { name: 'Vynro Agency', price: '349' },
};

Deno.serve(async (req) => {
  try {
    const body = await req.json();
    const { plan } = body;

    if (!PLANS[plan]) {
      return Response.json({ error: 'Invalid plan' }, { status: 400 });
    }

    let origin = req.headers.get('Origin');
    if (!origin) {
      const referer = req.headers.get('Referer');
      if (referer) {
        try {
          const url = new URL(referer);
          origin = `${url.protocol}//${url.host}`;
        } catch (_) {}
      }
    }
    if (!origin) {
      return Response.json({ error: 'Unable to determine app URL' }, { status: 400 });
    }

    const apiKey = Deno.env.get('WIX_PAYMENTS_API_KEY');
    const siteId = Deno.env.get('WIX_PAYMENTS_SITE_ID');

    if (!apiKey || !siteId) {
      return Response.json({ error: 'Payment credentials not configured' }, { status: 500 });
    }

    const planData = PLANS[plan];

    const response = await fetch('https://www.wixapis.com/payments/platform/v1/checkout-sessions/construct', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
        'wix-site-id': siteId,
      },
      body: JSON.stringify({
        cart: {
          items: [{
            name: planData.name,
            quantity: 1,
            price: planData.price,
            subscriptionInfo: {
              subscriptionSettings: {
                frequency: 'MONTH',
                freeTrialPeriod: {
                  frequency: 'DAY',
                  interval: 14,
                },
              },
              title: planData.name,
              description: 'Vynro AI receptionist — 14-day free trial, then billed monthly. Cancel anytime.',
            },
          }],
        },
        callbackUrls: {
          postFlowUrl: origin,
          thankYouPageUrl: `${origin}/thank-you`,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Wix checkout error:', JSON.stringify(data));
      return Response.json({ error: data.message || 'Failed to create checkout session' }, { status: response.status });
    }

    return Response.json({ redirectUrl: data.checkoutSession.redirectUrl });
  } catch (error) {
    console.error('Checkout error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});