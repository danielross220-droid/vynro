import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { businessName, phoneNumber, email, callsPerMonth, howHeard, preferredDate, preferredTime, timezone } = body;

    if (!businessName || !phoneNumber || !email) {
      return Response.json({ error: 'Business name, phone number, and email are required' }, { status: 400 });
    }
    if (!preferredDate || !preferredTime) {
      return Response.json({ error: 'Date and time are required' }, { status: 400 });
    }

    let zoomLink = null;
    let zoomMeetingId = null;
    let zoomStartUrl = null;

    // Create Zoom meeting via Server-to-Server OAuth
    const zoomAccountId = Deno.env.get("ZOOM_ACCOUNT_ID");
    const zoomClientId = Deno.env.get("ZOOM_CLIENT_ID");
    const zoomClientSecret = Deno.env.get("ZOOM_CLIENT_SECRET");

    if (zoomAccountId && zoomClientId && zoomClientSecret) {
      try {
        const tokenRes = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${zoomAccountId}`, {
          method: 'POST',
          headers: {
            'Authorization': 'Basic ' + btoa(`${zoomClientId}:${zoomClientSecret}`),
          },
        });
        const tokenData = await tokenRes.json();

        if (tokenData.access_token) {
          const startTime = `${preferredDate}T${preferredTime}:00`;
          const meetingRes = await fetch('https://api.zoom.us/v2/users/me/meetings', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${tokenData.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              topic: `Vynro AI Demo — ${businessName}`,
              type: 2,
              start_time: startTime,
              duration: 30,
              timezone: timezone || 'America/New_York',
              settings: {
                join_before_host: true,
                host_video: true,
                participant_video: true,
              },
            }),
          });
          const meetingData = await meetingRes.json();
          zoomLink = meetingData.join_url;
          zoomMeetingId = String(meetingData.id);
          zoomStartUrl = meetingData.start_url;
        } else {
          console.error('Zoom token error:', JSON.stringify(tokenData));
        }
      } catch (zoomError) {
        console.error('Zoom API error:', zoomError.message);
      }
    } else {
      console.log('Zoom not configured — booking saved without meeting link');
    }

    // Save booking to database
    const booking = await base44.asServiceRole.entities.DemoBooking.create({
      businessName,
      phoneNumber,
      email,
      callsPerMonth: callsPerMonth || '',
      howHeard: howHeard || '',
      preferredDate,
      preferredTime,
      timezone: timezone || '',
      zoomMeetingLink: zoomLink || '',
      zoomMeetingId: zoomMeetingId || '',
      zoomStartUrl: zoomStartUrl || '',
      status: 'confirmed',
    });

    // Send confirmation email via Resend
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");

    if (resendApiKey && fromEmail) {
      try {
        const emailBody = zoomLink
          ? `Your Vynro AI demo is booked!\n\nBusiness: ${businessName}\nDate: ${preferredDate}\nTime: ${preferredTime} (${timezone || 'your timezone'})\n\nJoin the Zoom meeting:\n${zoomLink}\nMeeting ID: ${zoomMeetingId}\n\nDuring the demo, you'll speak with our AI agent in real time. You'll see exactly how Vynro answers calls, books appointments, and handles customer questions.\n\nSee you there!\n— The Vynro Team`
          : `Your Vynro AI demo is booked!\n\nBusiness: ${businessName}\nDate: ${preferredDate}\nTime: ${preferredTime}\n\nWe'll send you a meeting link shortly. During the demo, you'll speak with our AI agent in real time.\n\n— The Vynro Team`;

        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: email,
            subject: `Your Vynro demo is booked — ${preferredDate} at ${preferredTime}`,
            text: emailBody,
          }),
        });
      } catch (emailError) {
        console.error('Email send failed:', emailError.message);
      }
    }

    return Response.json({ success: true, zoomLink, zoomMeetingId, bookingId: booking.id });
  } catch (error) {
    console.error('createDemoBooking error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});