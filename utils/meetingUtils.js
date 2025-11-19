import crypto from 'crypto';

// Generate meeting link based on platform
export const generateMeetingLink = async (platform, meetingData) => {
    const { title, description, scheduledAt, duration, attendees } = meetingData;
    
    switch (platform) {
        case 'google-meet':
            return generateGoogleMeetLink(title, description, scheduledAt, duration, attendees);
        case 'zoom':
            return generateZoomLink(title, description, scheduledAt, duration, attendees);
        case 'microsoft-teams':
            return generateTeamsLink(title, description, scheduledAt, duration, attendees);
        case 'phone':
            return generatePhoneDetails();
        case 'in-person':
            return generateInPersonDetails();
        default:
            throw new Error(`Unsupported meeting platform: ${platform}`);
    }
};

// Google Meet integration (simplified - in production you'd use Google Calendar API)
const generateGoogleMeetLink = async (title, description, scheduledAt, duration, attendees) => {
    // In production, you would integrate with Google Calendar API
    // For demo purposes, we'll generate a placeholder structure
    const meetingId = `meet-${crypto.randomBytes(8).toString('hex')}`;
    
    return {
        meetingUrl: `https://meet.google.com/${meetingId}`,
        meetingId: meetingId,
        platform: 'Google Meet',
        instructions: `Join the meeting using the Google Meet link. Make sure you have a stable internet connection and test your camera/microphone beforehand.`,
        dialInNumber: '+1-XXX-XXX-XXXX', // Would be actual number from API
        meetingPassword: null, // Google Meet doesn't typically use passwords
        calendarLink: generateCalendarLink('google', title, description, scheduledAt, duration, attendees)
    };
};

// Zoom integration (simplified - in production you'd use Zoom API)
const generateZoomLink = async (title, description, scheduledAt, duration, attendees) => {
    // In production, you would integrate with Zoom API
    const meetingId = Math.floor(Math.random() * 1000000000).toString();
    const password = crypto.randomBytes(4).toString('hex').toUpperCase();
    
    return {
        meetingUrl: `https://zoom.us/j/${meetingId}?pwd=${password}`,
        meetingId: meetingId,
        meetingPassword: password,
        platform: 'Zoom',
        instructions: `Join the Zoom meeting using the provided link and meeting ID. The password is required to join.`,
        dialInNumber: '+1-XXX-XXX-XXXX', // Would be actual number from API
        calendarLink: generateCalendarLink('zoom', title, description, scheduledAt, duration, attendees)
    };
};

// Microsoft Teams integration (simplified)
const generateTeamsLink = async (title, description, scheduledAt, duration, attendees) => {
    // In production, you would integrate with Microsoft Graph API
    const meetingId = crypto.randomBytes(16).toString('hex');
    
    return {
        meetingUrl: `https://teams.microsoft.com/l/meetup-join/${meetingId}`,
        meetingId: meetingId,
        platform: 'Microsoft Teams',
        instructions: `Join the Microsoft Teams meeting using the provided link. You may need to download the Teams app or join via web browser.`,
        dialInNumber: '+1-XXX-XXX-XXXX', // Would be actual number from API
        meetingPassword: null, // Teams typically doesn't require passwords for interviews
        calendarLink: generateCalendarLink('teams', title, description, scheduledAt, duration, attendees)
    };
};

// Phone interview details
const generatePhoneDetails = () => {
    return {
        meetingUrl: null,
        meetingId: null,
        platform: 'Phone',
        instructions: `This will be a phone interview. The interviewer will call you at the provided phone number at the scheduled time.`,
        dialInNumber: 'Interviewer will call you',
        meetingPassword: null,
        calendarLink: null
    };
};

// In-person interview details
const generateInPersonDetails = () => {
    return {
        meetingUrl: null,
        meetingId: null,
        platform: 'In-Person',
        instructions: `This is an in-person interview. Please arrive 10-15 minutes early at the specified location. Bring a copy of your resume and any required documents.`,
        dialInNumber: null,
        meetingPassword: null,
        calendarLink: null,
        location: 'Office address will be provided separately'
    };
};

// Generate calendar links for different providers
const generateCalendarLink = (platform, title, description, scheduledAt, duration, attendees) => {
    const startTime = new Date(scheduledAt);
    const endTime = new Date(startTime.getTime() + duration * 60000); // duration in minutes
    
    // Format dates for calendar links
    const formatDate = (date) => {
        return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };
    
    const startTimeFormatted = formatDate(startTime);
    const endTimeFormatted = formatDate(endTime);
    
    const encodedTitle = encodeURIComponent(title);
    const encodedDescription = encodeURIComponent(description || '');
    
    // Google Calendar link
    const googleCalendarLink = `https://calendar.google.com/calendar/render?action=TEMPLATE` +
        `&text=${encodedTitle}` +
        `&dates=${startTimeFormatted}/${endTimeFormatted}` +
        `&details=${encodedDescription}` +
        `&ctz=UTC`;
    
    return {
        google: googleCalendarLink,
        outlook: `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodedTitle}&startdt=${startTimeFormatted}&enddt=${endTimeFormatted}&body=${encodedDescription}`,
        ics: generateICSFile(title, description, startTime, endTime, attendees)
    };
};

// Generate ICS file content for calendar import
const generateICSFile = (title, description, startTime, endTime, attendees) => {
    const formatICSDate = (date) => {
        return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };
    
    const uid = crypto.randomUUID();
    const timestamp = formatICSDate(new Date());
    
    const icsContent = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Project X//Interview Scheduler//EN',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${timestamp}`,
        `DTSTART:${formatICSDate(startTime)}`,
        `DTEND:${formatICSDate(endTime)}`,
        `SUMMARY:${title}`,
        `DESCRIPTION:${description || ''}`,
        'STATUS:CONFIRMED',
        'SEQUENCE:0',
        'END:VEVENT',
        'END:VCALENDAR'
    ].join('\r\n');
    
    return `data:text/calendar;charset=utf8,${encodeURIComponent(icsContent)}`;
};

// Validate meeting platform
export const validateMeetingPlatform = (platform) => {
    const validPlatforms = ['google-meet', 'zoom', 'microsoft-teams', 'phone', 'in-person'];
    return validPlatforms.includes(platform);
};

// Generate meeting reminder email content
export const generateReminderEmailContent = (interview, candidate, job) => {
    const { scheduledAt, title, meetingUrl, meetingId, meetingPassword, platform, instructions } = interview;
    const interviewDate = new Date(scheduledAt);
    
    const subject = `Interview Reminder: ${title} - ${job.title}`;
    
    const body = `
        <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <h2>Interview Reminder</h2>
            
            <p>Dear ${candidate.name},</p>
            
            <p>This is a reminder about your upcoming interview:</p>
            
            <div style="background: #f4f4f4; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <h3 style="margin-top: 0; color: #2c3e50;">Interview Details</h3>
                <p><strong>Position:</strong> ${job.title}</p>
                <p><strong>Interview Type:</strong> ${title}</p>
                <p><strong>Date:</strong> ${new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(interviewDate)}</p>
                <p><strong>Time:</strong> ${interviewDate.toLocaleTimeString()}</p>
                <p><strong>Platform:</strong> ${platform}</p>
                
                ${meetingUrl ? `<p><strong>Meeting Link:</strong> <a href="${meetingUrl}" style="color: #3498db;">${meetingUrl}</a></p>` : ''}
                ${meetingId ? `<p><strong>Meeting ID:</strong> ${meetingId}</p>` : ''}
                ${meetingPassword ? `<p><strong>Password:</strong> ${meetingPassword}</p>` : ''}
            </div>
            
            <div style="background: #e8f4f8; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <h4 style="margin-top: 0; color: #2c3e50;">Instructions</h4>
                <p>${instructions}</p>
            </div>
            
            <p>Please join the interview 5-10 minutes early to ensure everything is working properly.</p>
            
            <p>If you have any questions or need to reschedule, please contact us as soon as possible.</p>
            
            <p>Good luck!</p>
            
            <p>Best regards,<br>
            The Hiring Team</p>
        </body>
        </html>
    `;
    
    return { subject, body };
};

export default {
    generateMeetingLink,
    validateMeetingPlatform,
    generateReminderEmailContent
};