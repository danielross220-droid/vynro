import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const body = await req.json();

    // --- Detect platform & extract fields ---
    let platform, callId, callerNumber, callerName, businessName;
    let duration, transcript, summary, intent;
    let bookingMade = false, bookingDetails;
    let status = 'completed', recordingUrl, startedAt, endedAt;

    // Vapi — end-of-call-report
    if (body.message?.type === 'end-of-call-report' || body.message?.call) {
      platform = 'vapi';
      const call = body.message.call || {};
      callId = call.id;
      callerNumber = call.customer?.number;
      callerName = call.customer?.name;
      duration = call.durationSeconds;
      startedAt = call.startedAt;
      endedAt = call.endedAt;
      transcript = body.message.transcript || '';
      summary = body.message.analysis?.summary || body.message.summary || '';
      recordingUrl = body.message.recordingUrl;
      const structured = body.message.analysis?.structuredData || {};
      intent = structured.intent || '';
      bookingMade = !!structured.bookingMade;
      bookingDetails = structured.bookingDetails || '';
      businessName = structured.businessName || '';
    }
    // Retell — call_ended
    else if (body.event === 'call_ended' || body.call) {
      platform = 'retell';
      const call = body.call || {};
      callId = call.call_id;
      callerNumber = call.from_number;
      callerName = call.caller_name;
      duration = call.duration;
      transcript = call.transcript || '';
      summary = call.summary || '';
      startedAt = call.start_time;
      endedAt = call.end_time;
      recordingUrl = call.recording_url;
      const metadata = call.metadata || {};
      intent = metadata.intent || '';
      bookingMade = !!metadata.bookingMade;
      bookingDetails = metadata.bookingDetails || '';
      businessName = metadata.businessName || '';
    }
    // Generic fallback
    else {
      platform = 'other';
      callId = body.callId || body.call_id;
      callerNumber = body.callerNumber || body.from_number;
      callerName = body.callerName;
      duration = body.duration;
      transcript = body.transcript || '';
      summary = body.summary || '';
      intent = body.intent || '';
      bookingMade = !!body.bookingMade;
      bookingDetails = body.bookingDetails || '';
      businessName = body.businessName || '';
      status = body.status || 'completed';
      recordingUrl = body.recordingUrl;
      startedAt = body.startedAt;
      endedAt = body.endedAt;
    }

    if (!callerNumber) {
      console.error('Webhook received without caller number:', JSON.stringify(body).slice(0, 500));
      return Response.json({ error: 'No caller number found in payload' }, { status: 400 });
    }

    // --- Store the call log (service role — no user auth on webhooks) ---
    const base44 = createClientFromRequest(req);
    const record = await base44.asServiceRole.entities.CallLog.create({
      callId,
      callerNumber,
      callerName,
      businessName,
      duration,
      transcript,
      summary,
      intent,
      bookingMade,
      bookingDetails,
      status,
      recordingUrl,
      startedAt,
      endedAt,
      platform,
    });

    console.log(`CallLog stored: ${record.id} from ${callerNumber} (${platform})`);

    // Find the client and update call counts
    let clientId;
    try {
      const clients = await base44.asServiceRole.entities.Client.filter({ phoneNumber: callerNumber });
      if (clients.length > 0) {
        const client = clients[0];
        clientId = client.id;
        
        // Determine if call was answered
        const isAnswered = status === 'completed' || bookingMade;
        const isMissed = status === 'missed' || (status === 'completed' && duration === 0);
        
        // Update client call counters
        const updates = {
          totalCalls: (client.totalCalls || 0) + 1,
          answeredCalls: (client.answeredCalls || 0) + (isAnswered ? 1 : 0),
          missedCalls: (client.missedCalls || 0) + (isMissed ? 1 : 0),
          lastCallerNumber: callerNumber,
          lastCallAt: startedAt || new Date().toISOString(),
        };
        
        await base44.asServiceRole.entities.Client.update(client.id, updates);
        console.log(`Client ${client.id} updated: ${JSON.stringify(updates)}`);
      }
    } catch (clientUpdateError) {
      console.error('Client update failed:', clientUpdateError.message);
    }

    // Create appointment if booking was made
    if (bookingMade && callerNumber && clientId) {
      try {
        const appointmentTime = endedAt || new Date().toISOString();
        
        await base44.asServiceRole.entities.Appointment.create({
          clientId,
          callerName,
          callerNumber,
          appointmentTime,
          duration,
          notes: bookingDetails || transcript?.substring(0, 500) || '',
          status: 'scheduled',
          callId,
        });
        console.log(`Appointment created for client ${clientId}`);
      } catch (appointmentError) {
        console.error('Appointment creation failed:', appointmentError.message);
      }
    }

    // Send SMS summary after call
    if (callerNumber) {
      const twilioApiKey = Deno.env.get('TWILIO_API_KEY');
      if (twilioApiKey) {
        try {
          const [accountSid, authToken] = twilioApiKey.split(':');
          const fromNumber = Deno.env.get('TWILIO_PHONE_NUMBER') || '+1';
          
          let messageText;
          if (bookingMade) {
            messageText = `Thanks for calling ${businessName || 'us'}! 📅 ${bookingDetails || 'Your appointment has been confirmed.'}\n\nWe'll see you soon!`;
          } else {
            messageText = `Thanks for calling ${businessName || 'us'}! ✓\n\nWe received your message. Someone will get back to you soon.`;
          }
          
          await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
            method: 'POST',
            headers: {
              'Authorization': `Basic ${btoa(accountSid + ':' + authToken)}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              From: fromNumber,
              To: callerNumber,
              Body: messageText,
            }).toString(),
          });
          console.log(`Call summary SMS sent to ${callerNumber}`);
        } catch (smsError) {
          console.error('SMS send failed:', smsError.message);
        }
      }
    }

    return Response.json({ success: true, callLogId: record.id });
  } catch (error) {
    console.error('voice-webhook error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});