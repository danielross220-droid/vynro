import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    // Auto-create or update test client
    const email = body.email || 'test-provision@example.com';
    const clients = await base44.asServiceRole.entities.Client.filter({ email });
    
    let client;
    if (clients.length === 0) {
      client = await base44.asServiceRole.entities.Client.create({
        email,
        status: 'pending_onboarding',
        plan: body.plan || 'starter',
      });
    } else {
      client = clients[0];
    }

    // Call provisionClient with the test data
    const provisionRes = await base44.functions.invoke('provisionClient', {
      email,
      businessName: body.businessName || 'Test Business',
      industry: body.industry || 'plumber',
      services: body.services || 'General services',
      businessHours: body.businessHours || '9am-5pm',
      forwardingNumber: body.forwardingNumber || '',
    });

    return Response.json(provisionRes);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});