import { Resident } from '../models/index.ts';
import { sendEmail } from './emailService.ts';

export async function sendMonthlyRentReminders(): Promise<{
  checked: number;
  sent: number;
}> {
  const now = new Date();
  const todayDay = now.getDate();
  const dueDay = 5; // 5th of every month
  const daysUntilDue = dueDay - todayDay;

  // Send 3 days before due date (day 2) or when overdue (day 6+)
  const isUpcomingWindow = daysUntilDue >= 0 && daysUntilDue <= 3;
  const isOverdueWindow = todayDay > dueDay;

  if (!isUpcomingWindow && !isOverdueWindow) {
    return { checked: 0, sent: 0 };
  }

  const residents = await Resident.find({
    status: 'ACTIVE',
    email: { $ne: '' },
    monthlyRent: { $gt: 0 },
  })
    .select('fullName email monthlyRent')
    .lean();

  const portalUrl = `${process.env.APP_URL || 'http://localhost:3000'}/resident/dashboard`;
  let sent = 0;

  for (const r of residents as Array<{ fullName?: string; email?: string; monthlyRent?: number }>) {
    if (!r.email) continue;
    const isOverdue = isOverdueWindow;
    const subject = isOverdue
      ? 'Overdue Rent Reminder — Sri Srinivasa Boys Hostel'
      : 'Upcoming Rent Reminder — Sri Srinivasa Boys Hostel';

    const html = `<p>Hello <strong>${r.fullName || 'Resident'}</strong>,</p>
      <p>${
        isOverdue
          ? `Your monthly hostel rent of <strong>₹${r.monthlyRent}</strong> is currently <strong>overdue</strong>.`
          : `This is a friendly reminder that your monthly hostel rent of <strong>₹${r.monthlyRent}</strong> is due in <strong>${daysUntilDue} day(s)</strong> (by the ${dueDay}th).`
      }</p>
      <p style="margin:20px 0;">
        <a href="${portalUrl}" style="display:inline-block;background:#172B3A;color:#FFFFFF;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;">
          Pay Rent Now
        </a>
      </p>
      <p style="font-size:12px;color:#64748b;">If you have already paid, please ignore this reminder.</p>`;

    const res = await sendEmail({ to: r.email, subject, html }).catch(() => ({ sent: false }));
    if (res.sent) sent += 1;
  }

  return { checked: residents.length, sent };
}
