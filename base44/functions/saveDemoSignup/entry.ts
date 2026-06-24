import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const EMAIL_TEMPLATES = {
  plumber: {
    subject: 'Your Vynro plumber demo is ready 🛠️',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

That 11pm burst pipe call — the one where the homeowner's already called the next plumber on the list by the time you listen to the voicemail. That's the one Vynro answers.

Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your pricing. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need a quote" and "my basement is flooding." That's not a $15/month robocall bot. That's the difference between a booked job and a lost customer.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real plumbing call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss tonight goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
  dentist: {
    subject: 'Your Vynro dentist demo is ready 🦷',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

That patient with the toothache who needs to be seen today — the one who calls the next dentist on the list when they hit your voicemail. That's the call Vynro answers.

Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your insurance networks. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need to reschedule" and "I'm in a lot of pain and need to come in today." That's not a $15/month robocall bot. That's the difference between a booked patient and a lost one.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real patient call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss today goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
  hvac: {
    subject: 'Your Vynro HVAC demo is ready ❄️',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

That AC-that-died-during-a-heatwave call — the one where the homeowner's already called three other companies by the time you call back. That's the call Vynro answers.

Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your service area. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need a tune-up" and "my AC is out and I have a newborn." That's not a $15/month robocall bot. That's the difference between a booked job and a lost customer.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real HVAC call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss during the next heatwave goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
  garage_doors: {
    subject: 'Your Vynro garage door demo is ready 🚪',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

That 6am snapped-spring call — the homeowner stuck in their garage, already Googling the next company while your voicemail plays. That's the call Vynro answers.

Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your service area. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need a quote on a new door" and "my door is stuck and my car is trapped inside." That's not a $15/month robocall bot. That's the difference between a booked job and a lost customer.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real garage door call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss today goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
  roofing: {
    subject: 'Your Vynro roofing demo is ready 🏠',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

That storm-damage panic call — the homeowner with a leaking roof, already on the phone with the next roofer while your voicemail sits there. That's the call Vynro answers.

Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your service area. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need an estimate" and "my roof is leaking and water is coming in." That's not a $15/month robocall bot. That's the difference between a booked job and a lost customer.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real roofing call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss after the next storm goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
  other: {
    subject: 'Your Vynro demo is ready',
    body: `4.9★ on G2. 12,000+ service businesses. 2.8M calls answered. Here's why they're not missing any.

Every missed call is a customer who calls your competitor next. Vynro picks up in under 2 seconds, 24/7. It knows your services, your hours, and your pricing. It books appointments directly into your calendar and texts you a summary after every call.

It runs on Deepgram's speech engine and Claude — so it actually understands the difference between "I need a quote" and "I need someone here now." That's not a $15/month robocall bot. That's the difference between a booked job and a lost customer.

Here's what to do next:
1. Reply with a good time for a 15-minute live demo
2. We'll show you Vynro answering a real call in real time
3. You'll get a local number set up in under 5 minutes

Every call you miss today goes to your competitor. Let's fix that this week.

— Daniel, founder of Vynro`,
  },
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { email, businessType, source } = body;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Valid email is required' }, { status: 400 });
    }

    if (!businessType) {
      return Response.json({ error: 'Business type is required' }, { status: 400 });
    }

    // Save signup to database
    let emailSent = false;
    try {
      await base44.asServiceRole.entities.DemoSignup.create({
        email,
        businessType,
        source: source || 'landing_page',
        emailSent: false,
      });
    } catch (dbError) {
      console.error('Database save failed:', dbError.message);
    }

    // Send personalized email via Resend
    const template = EMAIL_TEMPLATES[businessType] || EMAIL_TEMPLATES.other;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    console.log('Resend config check — API key present:', !!resendApiKey, 'From email present:', !!fromEmail, 'From email value:', fromEmail);

    if (resendApiKey && fromEmail) {
      try {
        const resendResponse = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: email,
            subject: template.subject,
            text: template.body,
          }),
        });

        if (!resendResponse.ok) {
          const errText = await resendResponse.text();
          console.error('Resend API error:', errText);
        } else {
          emailSent = true;
        }
      } catch (emailError) {
        console.error('Email send failed:', emailError.message);
      }
    } else {
      console.log('Resend not configured — signup saved to database only');
    }

    return Response.json({ success: true, emailSent, debug: { hasApiKey: !!resendApiKey, hasFromEmail: !!fromEmail, fromEmail } });
  } catch (error) {
    console.error('saveDemoSignup error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});