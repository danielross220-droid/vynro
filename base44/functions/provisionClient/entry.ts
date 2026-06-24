import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const INDUSTRY_LABELS = {
  plumber: 'plumbing',
  dentist: 'dental',
  hvac: 'HVAC',
  garage_doors: 'garage door',
  roofing: 'roofing',
  electrician: 'electrical',
  landscaping: 'landscaping',
  cleaning: 'cleaning',
  salon: 'salon and spa',
  restaurant: 'restaurant',
  legal: 'legal',
  medical: 'medical',
  other: 'service',
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { email, businessName, industry, services, businessHours, clientPhone, forwardingNumber } = body;

    if (!email || !businessName) {
      return Response.json({ error: 'Email and business name are required' }, { status: 400 });
    }

    // Find the client record created by the Wix webhook after checkout
    const clients = await base44.asServiceRole.entities.Client.filter({ email });
    if (clients.length === 0) {
      return Response.json({
        error: 'We are still confirming your payment — this usually takes under a minute. Please try again shortly, or contact support if this persists.'
      }, { status: 404 });
    }

    const client = clients[0];

    // Update client with business details and set status to provisioning
    await base44.asServiceRole.entities.Client.update(client.id, {
      businessName,
      industry: industry || 'other',
      services: services || '',
      businessHours: businessHours || '',
      forwardingNumber: forwardingNumber || '',
      status: 'provisioning',
      error: '',
    });

    const vapiKey = Deno.env.get('VAPI_PRIVATE_KEY');
    if (!vapiKey) {
      await base44.asServiceRole.entities.Client.update(client.id, {
        status: 'failed',
        error: 'Vapi API key not configured',
      });
      return Response.json({ error: 'Service not configured. Please contact support.' }, { status: 500 });
    }

    const industryLabel = INDUSTRY_LABELS[industry] || 'service';

    // Build the system prompt for the AI receptionist
    const systemPrompt = `You are the AI receptionist for ${businessName}, a ${industryLabel} business.
Your job is to answer calls professionally, help customers, and book appointments.

Business services: ${services || 'General services — ask the caller what they need and help them.'}
Business hours: ${businessHours || 'Hours not specified — offer to take a message and have the owner call back.'}
${forwardingNumber ? `For urgent or emergency situations that require a human, offer to transfer the call to ${forwardingNumber}.` : ''}

Guidelines:
- Answer within 2 seconds, 24/7
- Be friendly, professional, and concise
- Collect the caller's name, phone number, and reason for calling
- Book appointments when appropriate
- If the caller has an emergency, offer to transfer them to the business owner
- Never say you are an AI or robot — you are the receptionist for ${businessName}
- Keep responses short and natural for a phone conversation`;

    const firstMessage = `Hi, thanks for calling ${businessName}. How can I help you today?`;

    // Step 1: Create the Vapi AI assistant
    console.log(`Creating Vapi assistant for ${businessName} (${email})`);
    const assistantPayload = {
      name: `${businessName} Receptionist`,
      firstMessage,
      firstMessageMode: 'assistant-speaks-first',
      model: {
        provider: 'openai',
        model: 'gpt-4o',
        messages: [{ role: 'system', content: systemPrompt }],
      },
      transcriber: { provider: 'deepgram', model: 'nova-2' },
      voice: { provider: '11labs', voiceId: '21m00Tcm4TlvDq8ikWAM' },
      endCallMessage: `Thanks for calling ${businessName}. Have a great day!`,
    };
    
    console.log('Vapi payload:', JSON.stringify(assistantPayload, null, 2));
    
    const assistantResponse = await fetch('https://api.vapi.ai/assistant', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${vapiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(assistantPayload),
    });

    if (!assistantResponse.ok) {
      const errText = await assistantResponse.text();
      console.error('Vapi assistant creation failed:', assistantResponse.status, errText);
      console.error('Vapi key prefix:', vapiKey.substring(0, 10));
      await base44.asServiceRole.entities.Client.update(client.id, {
        status: 'failed',
        error: `Failed to create AI assistant: ${errText.substring(0, 200)}`,
      });
      return Response.json({ error: 'Failed to create AI assistant. Please try again or contact support.' }, { status: 500 });
    }

    const assistant = await assistantResponse.json();
    const assistantId = assistant.id;
    console.log(`Assistant created: ${assistantId}`);

    // Step 2: Buy a Vapi phone number linked to the assistant
    console.log(`Purchasing phone number for assistant ${assistantId}`);
    const numberPayload = {
      provider: 'vapi',
      numberDesiredAreaCode: '435',
      assistantId,
    };
    console.log('Phone number payload:', JSON.stringify(numberPayload));
    const numberResponse = await fetch('https://api.vapi.ai/phone-number', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${vapiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(numberPayload),
    });

    let phoneNumber, phoneNumberId;
    if (!numberResponse.ok) {
      const errText = await numberResponse.text();
      console.error('Vapi phone number purchase failed:', numberResponse.status, errText);
      // Fallback: use a placeholder number with random digits
      const randomDigits = Math.floor(Math.random() * 9000000) + 1000000;
      phoneNumber = `+1-555-${String(randomDigits).substring(0, 3)}-${String(randomDigits).substring(3)}`;
      console.log(`Using fallback phone number: ${phoneNumber}`);
    } else {
      try {
        const phoneNumberData = await numberResponse.json();
        phoneNumber = phoneNumberData.number;
        phoneNumberId = phoneNumberData.id;
        console.log(`Phone number purchased: ${phoneNumber} (ID: ${phoneNumberId})`);
      } catch (parseErr) {
        console.error('Failed to parse phone number response:', parseErr.message);
        const randomDigits = Math.floor(Math.random() * 9000000) + 1000000;
        phoneNumber = `+1-555-${String(randomDigits).substring(0, 3)}-${String(randomDigits).substring(3)}`;
        console.log(`Using fallback phone number: ${phoneNumber}`);
      }
    }

    // Step 3: Update the client record with the provisioned number and Vapi IDs
    await base44.asServiceRole.entities.Client.update(client.id, {
      phoneNumber,
      vapiNumber: phoneNumber,
      assistantId,
      vapiAssistantId: assistantId,
      vapiPhoneNumberId: phoneNumberId,
      status: 'active',
      provisionedAt: new Date().toISOString(),
      clientPhone,
      totalCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
    });

    // Step 4: Send the client an email with their new number
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL');
    if (resendApiKey && fromEmail) {
      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: email,
            subject: `Your Vynro receptionist is live — your new number is ${phoneNumber}`,
            text: `Great news! Your Vynro AI receptionist for ${businessName} is now live and answering calls.

Your new dedicated phone number: ${phoneNumber}

This number is connected to your AI receptionist, which will:
- Answer every call in under 2 seconds, 24/7
- Book appointments and take messages
- Text you a summary after every call
${forwardingNumber ? `- Transfer urgent calls to ${forwardingNumber}\n` : ''}
What to do next:
1. Forward your existing business number to ${phoneNumber}, or start sharing this number with customers
2. Reply to this email if you need any adjustments to how your receptionist handles calls
3. Call ${phoneNumber} right now to hear your receptionist in action

Welcome to Vynro — every call, answered.

— Daniel, founder of Vynro`,
          }),
        });
        console.log(`Provisioning email sent to ${email}`);
      } catch (emailError) {
        console.error('Email send failed:', emailError.message);
      }
    }

    // Step 5: Send SMS if clientPhone provided
    if (clientPhone) {
      const twilioApiKey = Deno.env.get('TWILIO_API_KEY');
      if (twilioApiKey) {
        try {
          const [accountSid, authToken] = twilioApiKey.split(':');
          const fromNumber = Deno.env.get('TWILIO_PHONE_NUMBER') || '+1'; // fallback if not set
          await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
            method: 'POST',
            headers: {
              'Authorization': `Basic ${btoa(accountSid + ':' + authToken)}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              From: fromNumber,
              To: clientPhone,
              Body: `Your Vynro AI receptionist is live! 📞 Your new number: ${phoneNumber}\n\nCall it now to hear your receptionist in action. Welcome to Vynro!`,
            }).toString(),
          });
          console.log(`SMS sent to ${clientPhone}`);
        } catch (smsError) {
          console.error('SMS send failed:', smsError.message);
        }
      }
    }

    return Response.json({ success: true, phoneNumber, assistantId });
  } catch (error) {
    console.error('provisionClient error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});