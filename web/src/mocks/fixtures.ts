import type {
  AttachmentInfo,
  CalendarEvent,
  FolderNode,
  MessageDetail,
  MessageSummary,
} from '../api/types'

/** Synthetic mail only. No real mailbox content ever lives in the repo. */
const NOW = new Date()

function daysAgo(days: number, hour = 10, minute = 0) {
  const date = new Date(NOW)
  date.setDate(date.getDate() - days)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

export const senders = [
  { name: 'Ali Rezaei', email: 'ali.rezaei@bluteam.ir' },
  { name: 'Sara Karimi', email: 'sara.karimi@bluteam.ir' },
  { name: 'Reza Mohammadi', email: 'r.mohammadi@bluteam.ir' },
  { name: 'Neda Hosseini', email: 'neda.hosseini@bluteam.ir' },
  { name: 'Finance Team', email: 'finance@bluteam.ir' },
  { name: 'Jenkins', email: 'jenkins@build.bluteam.ir' },
  { name: 'Jira', email: 'jira@bluteam.ir' },
  { name: 'Maryam Ahmadi', email: 'maryam.ahmadi@bluteam.ir' },
  { name: 'IT Support', email: 'it-support@bluteam.ir' },
  { name: 'Hossein Tabatabai', email: 'h.tabatabai@bluteam.ir' },
  { name: 'HR Team', email: 'hr@bluteam.ir' },
  { name: 'Billing', email: 'billing@vendor.example' },
]

interface Seed {
  subject: string
  from: number
  days: number
  hour: number
  unread?: boolean
  flagged?: boolean
  attachments?: boolean
  categories?: string[]
  folder?: string
  preview: string
  body: string
}

const seeds: Seed[] = [
  {
    subject: 'Q3 invoice reminder — INV-2026-0412',
    from: 4,
    days: 0,
    hour: 9,
    unread: true,
    flagged: true,
    categories: ['Finance'],
    preview: 'Please confirm the amount and the cost centre before Thursday.',
    body: 'Hello,\n\nThis is a reminder that invoice INV-2026-0412 for 148,500,000 IRR is due on Thursday. Please confirm the amount and the cost centre (BLU-220) so we can release the payment.\n\nThanks,\nFinance Team',
  },
  {
    subject: 'Re: contract draft — پیش‌نویس قرارداد',
    from: 1,
    days: 0,
    hour: 8,
    unread: true,
    categories: ['Contracts'],
    preview: 'I added the payment schedule to section 4.',
    body: 'Hi,\n\nI added the payment schedule to section 4 and corrected the Persian title on the cover. The English and Persian versions now match.\n\nPlease review before we send it to legal.\n\nSara',
  },
  {
    subject: 'Daily build failed on branch main',
    from: 5,
    days: 0,
    hour: 7,
    categories: ['Build'],
    preview: 'Build #2841 failed: services/api (tests).',
    body: 'Build #2841 failed on branch main.\n\nJob: services/api — 3 tests failed.\nSee the console output for details.',
  },
  {
    subject: 'فاکتور سه‌ماههٔ سوم و اصلاحیهٔ آن',
    from: 0,
    days: 0,
    hour: 7,
    unread: true,
    categories: ['Finance'],
    preview: 'اصلاحیه را برای واحد مالی فرستادم؛ شمارهٔ جدید INV-۱۴۰۵/۲۲ است.',
    body: 'سلام،\n\nاصلاحیهٔ فاکتور را برای واحد مالی فرستادم. شمارهٔ جدید INV-۱۴۰۵/۲۲ است و مبلغ به ۱۴۸٬۵۰۰٬۰۰۰ ریال اصلاح شد.\n\nلطفاً پیش از پایان هفته تأیید کنید.\n\nعلی',
  },
  {
    subject: 'Standup notes — Tuesday',
    from: 2,
    days: 1,
    hour: 17,
    categories: ['Team'],
    preview: 'Three blockers, one decision about the release window.',
    body: 'Notes from standup:\n\n• The EWS timeout needs a retry budget.\n• The web shell is ready for review.\n• Decision: release window moves to Thursday 16:00.\n\nReza',
  },
  {
    subject: 'Your Jira issues for this sprint',
    from: 6,
    days: 1,
    hour: 12,
    categories: ['Jira'],
    preview: 'You have 6 open issues, 2 due this week.',
    body: 'You have 6 open issues assigned for sprint 42.\n\nDue this week:\n• BLU-881 — Provider status polling\n• BLU-884 — Approval banner focus order',
  },
  {
    subject: 'قرارداد نگهداری سرور — تمدید',
    from: 7,
    days: 1,
    hour: 8,
    unread: true,
    flagged: true,
    attachments: true,
    categories: ['Contracts'],
    preview: 'پیوست شامل نسخهٔ امضاشده و جدول هزینه‌هاست.',
    body: 'سلام،\n\nنسخهٔ امضاشدهٔ قرارداد نگهداری سرور و جدول هزینه‌های سال آینده را پیوست کردم. لطفاً بخش ۳ را با دقت بررسی کنید.\n\nمریم',
  },
  {
    subject: 'VPN maintenance window — Saturday 02:00',
    from: 8,
    days: 2,
    hour: 15,
    categories: ['IT'],
    preview: 'The VPN gateway is upgraded on Saturday from 02:00 to 04:00.',
    body: 'The VPN gateway is upgraded on Saturday from 02:00 to 04:00. Exchange stays reachable from inside the office network.',
  },
  {
    subject: 'Re: Q3 budget — پیش‌بینی هزینه‌ها',
    from: 4,
    days: 2,
    hour: 11,
    categories: ['Finance'],
    preview: 'The revised forecast is attached; the difference is in hosting.',
    body: 'The revised forecast is attached. The difference is in hosting and the new EWS test environment.\n\nفرق اصلی در هزینهٔ میزبانی و محیط آزمایشی جدید است.',
  },
  {
    subject: 'Lunch with the Blubank team — Thursday?',
    from: 9,
    days: 2,
    hour: 9,
    preview: 'Are you free at 13:00?',
    body: 'Are you free at 13:00 on Thursday? The Blubank team is visiting and would like to meet.',
  },
  {
    subject: 'Onboarding documents for the new colleague',
    from: 10,
    days: 3,
    hour: 16,
    attachments: true,
    categories: ['HR'],
    preview: 'Please sign the two forms before Monday.',
    body: 'Please sign the two attached forms before Monday. The laptop is ready at IT.',
  },
  {
    subject: 'Jenkins: nightly backup completed',
    from: 5,
    days: 3,
    hour: 3,
    preview: 'Backup job finished in 42 minutes.',
    body: 'Nightly backup completed in 42 minutes. No errors.',
  },
  {
    subject: 'پیام‌های خوانده‌نشدهٔ کانال پشتیبانی',
    from: 3,
    days: 3,
    hour: 10,
    preview: '۱۲ پیام خوانده‌نشده در صف پشتیبانی باقی مانده است.',
    body: 'سلام،\n\n۱۲ پیام خوانده‌نشده در صف پشتیبانی باقی مانده است. دو مورد مربوط به دسترسی به Outlook است.\n\nنده',
  },
  {
    subject: 'Contract renewal — vendor signature needed',
    from: 11,
    days: 4,
    hour: 14,
    attachments: true,
    flagged: true,
    categories: ['Contracts'],
    preview: 'We need your signature on page 7 by Friday.',
    body: 'We need your signature on page 7 by Friday. The renewal starts on 1 January.',
  },
  {
    subject: 'Re: دسترسی به صندوق مشترک',
    from: 8,
    days: 4,
    hour: 9,
    preview: 'دسترسی شما فعال شد؛ ممکن است تا ۱۵ دقیقه طول بکشد.',
    body: 'دسترسی شما به صندوق مشترک فعال شد. ممکن است تا ۱۵ دقیقه در Outlook ظاهر شود.',
  },
  {
    subject: 'Weekly report — week 48',
    from: 2,
    days: 5,
    hour: 18,
    preview: 'Two releases, one incident, no data loss.',
    body: 'Two releases shipped, one incident (EWS timeout) and no data loss. Full report is in the wiki.',
  },
  {
    subject: 'قرارداد همکاری — بازبینی حقوقی',
    from: 7,
    days: 5,
    hour: 11,
    categories: ['Contracts'],
    preview: 'بند ۷ نیاز به اصلاح دارد.',
    body: 'سلام،\n\nبند ۷ دربارهٔ مالکیت داده نیاز به اصلاح دارد. پیشنهاد جایگزین را در فایل پیوست نوشتم.\n\nمریم',
  },
  {
    subject: 'Your package has arrived at reception',
    from: 10,
    days: 6,
    hour: 12,
    preview: 'A small parcel is waiting at the front desk.',
    body: 'A small parcel is waiting for you at the front desk.',
  },
  {
    subject: 'Database migration scheduled for tonight',
    from: 8,
    days: 6,
    hour: 8,
    preview: 'The migration starts at 23:00 and should take 20 minutes.',
    body: 'The migration starts at 23:00 and should take 20 minutes. Read-only mode during that window.',
  },
  {
    subject: 'پیگیری صورت‌جلسهٔ جلسهٔ بودجه',
    from: 0,
    days: 7,
    hour: 10,
    preview: 'صورت‌جلسه را برای تأیید فرستادم.',
    body: 'سلام،\n\nصورت‌جلسهٔ جلسهٔ بودجه را برای تأیید فرستادم. لطفاً تا فردا نظرتان را بگویید.\n\nعلی',
  },
  {
    subject: 'New HR policy — remote work',
    from: 10,
    days: 8,
    hour: 15,
    categories: ['HR'],
    preview: 'The updated policy takes effect next month.',
    body: 'The updated remote-work policy takes effect next month. The summary is on the intranet.',
  },
  {
    subject: 'Alert: disk usage above 85% on exch-01',
    from: 8,
    days: 8,
    hour: 4,
    preview: 'Please free space before the weekend.',
    body: 'Disk usage is above 85% on exch-01. Please free space before the weekend.',
  },
  {
    subject: 'Re: فاکتور خرید تجهیزات',
    from: 4,
    days: 9,
    hour: 13,
    categories: ['Finance'],
    preview: 'مبلغ فاکتور با سفارش خرید مطابقت دارد.',
    body: 'سلام،\n\nمبلغ فاکتور با سفارش خرید مطابقت دارد. برای پرداخت تأیید شد.\n\nواحد مالی',
  },
  {
    subject: 'Meeting notes: architecture review',
    from: 2,
    days: 9,
    hour: 17,
    preview: 'Approved: in-process MCP toolset; deferred: write automation.',
    body: 'Approved: in-process MCP toolset, single worker, SQLite in /data.\nDeferred: write automation and any sending path.',
  },
  {
    subject: 'Your subscription renews in 7 days',
    from: 11,
    days: 10,
    hour: 9,
    preview: 'Update the payment method to avoid interruption.',
    body: 'Your subscription renews in 7 days. Update the payment method to avoid interruption.',
  },
  {
    subject: 'پیام خوش‌آمدگویی تیم فنی',
    from: 9,
    days: 10,
    hour: 8,
    preview: 'به تیم خوش آمدید؛ جلسهٔ آشنایی فردا ساعت ۱۰ است.',
    body: 'سلام،\n\nبه تیم خوش آمدید. جلسهٔ آشنایی فردا ساعت ۱۰ در اتاق ۳ برگزار می‌شود.\n\nحسین',
  },
  {
    subject: 'Password rotation for service accounts',
    from: 8,
    days: 11,
    hour: 11,
    flagged: true,
    categories: ['IT'],
    preview: 'Rotate the three service accounts by Friday.',
    body: 'Rotate the three service accounts by Friday. The procedure is on the wiki.',
  },
  {
    subject: 'Re: سفر کاری به تهران',
    from: 9,
    days: 12,
    hour: 14,
    preview: 'بلیت قطار برای روز یکشنبه رزرو شد.',
    body: 'سلام،\n\nبلیت قطار برای روز یکشنبه رزرو شد. شمارهٔ رزرو ۴۸۲۹۱ است.\n\nحسین',
  },
  {
    subject: 'Quarterly security training is due',
    from: 10,
    days: 13,
    hour: 10,
    categories: ['HR'],
    preview: 'Complete the training by the end of the month.',
    body: 'Complete the quarterly security training by the end of the month. It takes about 25 minutes.',
  },
  {
    subject: 'Finishing touches on the release notes',
    from: 1,
    days: 14,
    hour: 16,
    preview: 'I shortened the Persian section; please check the numbers.',
    body: 'I shortened the Persian section. Please check the numbers and the date format before publishing.',
  },
  {
    subject: 'گزارش عملکرد ماهانهٔ فروش',
    from: 4,
    days: 15,
    hour: 9,
    categories: ['Finance'],
    preview: 'گزارش ماهانه آماده است؛ رشد ۱۸ درصدی نسبت به ماه قبل.',
    body: 'سلام،\n\nگزارش ماهانه آماده است. رشد ۱۸ درصدی نسبت به ماه قبل ثبت شد.\n\nواحد مالی',
  },
  {
    subject: 'Server certificate expires soon',
    from: 8,
    days: 16,
    hour: 7,
    preview: 'The certificate expires in 21 days. Renewal is scheduled.',
    body: 'The certificate expires in 21 days. Renewal is scheduled for next week; no downtime expected.',
  },
  {
    subject: 'Re: قرارداد پشتیبانی — نسخهٔ نهایی',
    from: 7,
    days: 17,
    hour: 12,
    categories: ['Contracts'],
    preview: 'نسخهٔ نهایی با اصلاحات شما آماده است.',
    body: 'نسخهٔ نهایی با اصلاحات شما آماده است. فایل پیوست را ببینید.',
  },
  {
    subject: 'Jira: BLU-881 moved to In Review',
    from: 6,
    days: 18,
    hour: 9,
    preview: 'Provider status polling is ready for review.',
    body: 'BLU-881 — Provider status polling is ready for review.',
  },
  {
    subject: 'Holiday calendar for next year',
    from: 10,
    days: 19,
    hour: 11,
    attachments: true,
    categories: ['HR'],
    preview: 'The official holiday calendar is attached.',
    body: 'The official holiday calendar for next year is attached. Please plan releases around it.',
  },
  {
    subject: 'Re: دسترسی VPN برای تیم جدید',
    from: 8,
    days: 20,
    hour: 10,
    preview: 'دسترسی‌ها تا پایان هفته فعال می‌شوند.',
    body: 'دسترسی‌های VPN تیم جدید تا پایان هفته فعال می‌شوند.',
  },
  {
    subject: 'Invoice INV-2026-0398 paid',
    from: 11,
    days: 21,
    hour: 13,
    categories: ['Finance'],
    preview: 'Payment was received. Thank you.',
    body: 'Payment for INV-2026-0398 was received. Thank you.',
  },
  {
    subject: 'Notes from the vendor call',
    from: 2,
    days: 22,
    hour: 15,
    preview: 'They can support NTLM; MFA is the open question.',
    body: 'They can support NTLM. MFA remains the open question; follow up next week.',
  },
  {
    subject: 'پاسخ به درخواست مرخصی',
    from: 10,
    days: 23,
    hour: 9,
    preview: 'مرخصی شما برای روز چهارشنبه تأیید شد.',
    body: 'سلام،\n\nمرخصی شما برای روز چهارشنبه تأیید شد.\n\nمنابع انسانی',
  },
  {
    subject: 'Security scan results',
    from: 8,
    days: 24,
    hour: 7,
    flagged: true,
    categories: ['IT'],
    preview: 'Two medium findings; no critical issues.',
    body: 'Two medium findings in the dependency scan. No critical issues. Details on the security board.',
  },
  {
    subject: 'Re: بازبینی متن انگلیسی وب‌سایت',
    from: 1,
    days: 25,
    hour: 16,
    preview: 'The English copy is ready; the Persian needs one more pass.',
    body: 'The English copy is ready. The Persian needs one more pass from a native reviewer.',
  },
  {
    subject: 'Staff meeting moved to 11:00',
    from: 10,
    days: 26,
    hour: 8,
    preview: 'Same room, thirty minutes later.',
    body: 'The staff meeting moved to 11:00 in the same room.',
  },
  {
    subject: 'Exchange throttling policy update',
    from: 8,
    days: 27,
    hour: 12,
    categories: ['IT'],
    preview: 'EWS calls are limited to 20 per minute per mailbox.',
    body: 'EWS calls are limited to 20 per minute per mailbox. Back off and retry once.',
  },
  {
    subject: 'قرارداد اجارهٔ دفتر — پیوست',
    from: 7,
    days: 28,
    hour: 10,
    attachments: true,
    categories: ['Contracts'],
    preview: 'پیوست شامل نقشه و جدول پرداخت است.',
    body: 'سلام،\n\nپیوست شامل نقشه و جدول پرداخت است. لطفاً بند ۴ را بررسی کنید.\n\nمریم',
  },
  {
    subject: 'Re: بودجهٔ آموزش تیم',
    from: 4,
    days: 29,
    hour: 14,
    categories: ['Finance'],
    preview: 'بودجهٔ آموزش برای سه نفر تأیید شد.',
    body: 'بودجهٔ آموزش برای سه نفر تأیید شد. لطفاً فهرست دوره‌ها را بفرستید.',
  },
  {
    subject: 'Your timesheet is due today',
    from: 10,
    days: 30,
    hour: 8,
    preview: 'Submit before 18:00.',
    body: 'Submit your timesheet before 18:00 today.',
  },
  {
    subject: 'Incident postmortem — EWS timeout',
    from: 2,
    days: 31,
    hour: 17,
    preview: 'Root cause: connection pool exhaustion during search.',
    body: 'Root cause: connection pool exhaustion during a large search. Fix: bound the pool and add a retry budget.',
  },
  {
    subject: 'پیام تبریک سال نو',
    from: 10,
    days: 32,
    hour: 9,
    preview: 'سال خوبی داشته باشید.',
    body: 'سلام،\n\nفرا رسیدن سال نو را تبریک می‌گویم. سالی پر از موفقیت برایتان آرزو دارم.\n\nمنابع انسانی',
  },
  {
    subject: 'Re: درخواست افزایش ظرفیت سرور',
    from: 8,
    days: 33,
    hour: 11,
    preview: 'ظرفیت جدید تا دو هفتهٔ آینده اضافه می‌شود.',
    body: 'ظرفیت جدید تا دو هفتهٔ آینده اضافه می‌شود. فعلاً مصرف را پایش کنید.',
  },
  {
    subject: 'New starter checklist',
    from: 10,
    days: 34,
    hour: 14,
    attachments: true,
    categories: ['HR'],
    preview: 'Everything the new colleague needs on day one.',
    body: 'Everything the new colleague needs on day one is in the attached checklist.',
  },
  {
    subject: 'Re: تحلیل داده‌های فروش شعبه',
    from: 3,
    days: 35,
    hour: 10,
    preview: 'نمودارها آماده‌اند؛ داده‌های مهر کامل نیست.',
    body: 'نمودارها آماده‌اند، اما داده‌های مهر کامل نیست. لطفاً فایل خام را بفرستید.',
  },
  {
    subject: 'Signed addendum attached',
    from: 11,
    days: 36,
    hour: 12,
    attachments: true,
    categories: ['Contracts'],
    preview: 'The signed addendum is attached for your records.',
    body: 'The signed addendum is attached for your records.',
  },
  {
    subject: 'Re: برنامهٔ انتشار نسخهٔ بعدی',
    from: 2,
    days: 37,
    hour: 15,
    preview: 'انتشار به پنجشنبه ساعت ۱۶ موکول شد.',
    body: 'انتشار نسخهٔ بعدی به پنجشنبه ساعت ۱۶ موکول شد. پنجرهٔ آزمایش را هماهنگ کنید.',
  },
  {
    subject: 'Bank statement for November',
    from: 4,
    days: 38,
    hour: 9,
    attachments: true,
    categories: ['Finance'],
    preview: 'The November statement is attached.',
    body: 'The November statement is attached for reconciliation.',
  },
  {
    subject: 'Re: آرشیو ایمیل‌های قدیمی',
    from: 8,
    days: 40,
    hour: 11,
    preview: 'آرشیو آنلاین فعال است و فضای صندوق آزاد شد.',
    body: 'آرشیو آنلاین فعال است و فضای صندوق آزاد شد.',
  },
  {
    subject: 'Team offsite — save the date',
    from: 10,
    days: 42,
    hour: 10,
    categories: ['Team'],
    preview: 'The offsite is on 15 January.',
    body: 'The team offsite is on 15 January. Details to follow.',
  },
  {
    subject: 'Re: قرارداد بیمهٔ تکمیلی',
    from: 7,
    days: 45,
    hour: 13,
    categories: ['Contracts'],
    preview: 'بیمهٔ تکمیلی برای سال آینده تمدید شد.',
    body: 'بیمهٔ تکمیلی برای سال آینده با همان شرایط تمدید شد.',
  },
  {
    subject: 'Jira weekly digest',
    from: 6,
    days: 48,
    hour: 8,
    preview: '12 issues closed, 4 opened.',
    body: '12 issues closed, 4 opened this week.',
  },
  {
    subject: 'Re: گزارش خرابی شبکه',
    from: 8,
    days: 50,
    hour: 16,
    preview: 'مشکل از سوییچ طبقهٔ سوم بود و برطرف شد.',
    body: 'مشکل از سوییچ طبقهٔ سوم بود و برطرف شد. گزارش کامل در ویکی است.',
  },
  {
    subject: 'Budget approval for the new monitor',
    from: 4,
    days: 55,
    hour: 11,
    categories: ['Finance'],
    preview: 'Approved. Order it through the usual vendor.',
    body: 'Approved. Order it through the usual vendor.',
  },
]

const folderByIndex: Record<number, string> = {
  2: 'Inbox/ci',
  5: 'Inbox/jira',
  11: 'Inbox/jenkins',
}

export const messages: MessageSummary[] = seeds.map((seed, index) => ({
  handle: `m_${(index + 1).toString(36).padStart(5, '0')}x${(index * 7 + 3).toString(36)}`,
  subject: seed.subject,
  from: senders[seed.from % senders.length]!,
  received: daysAgo(seed.days, seed.hour, (index * 11) % 60),
  is_read: !seed.unread,
  flag: seed.flagged ? 'flagged' : null,
  categories: seed.categories ?? [],
  has_attachments: Boolean(seed.attachments),
  importance: seed.flagged ? 'high' : 'normal',
  preview: seed.preview,
  folder: seed.folder ?? folderByIndex[index] ?? 'Inbox',
}))

function attachmentFor(index: number): AttachmentInfo[] {
  if (!seeds[index]?.attachments) return []
  return [
    {
      handle: `a_${index.toString(36)}pdf`,
      name: index % 2 === 0 ? 'contract-final.pdf' : 'گزارش-مالی.pdf',
      content_type: 'application/pdf',
      size: 482_331 + index * 1200,
    },
    {
      handle: `a_${index.toString(36)}xlsx`,
      name: 'budget-1405.xlsx',
      content_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 88_220,
    },
  ].slice(0, index % 3 === 0 ? 2 : 1)
}

export const messageDetails: MessageDetail[] = messages.map((message, index) => ({
  ...message,
  to: [{ name: 'You', email: 'you@bluteam.ir' }],
  cc: index % 4 === 0 ? [{ name: 'Finance Team', email: 'finance@bluteam.ir' }] : [],
  body: seeds[index]!.body,
  attachments: attachmentFor(index),
  truncated: false,
}))

export function findMessage(handle: string): MessageDetail | undefined {
  return messageDetails.find((message) => message.handle === handle)
}

export const folders: FolderNode[] = [
  {
    handle: 'f_inbox',
    name: 'Inbox',
    path: 'Inbox',
    unread: messages.filter((m) => !m.is_read).length,
    total: messages.length,
    children: [
      { handle: 'f_jira', name: 'jira', path: 'Inbox/jira', unread: 1, total: 1 },
      { handle: 'f_ci', name: 'ci', path: 'Inbox/ci', unread: 0, total: 1 },
      { handle: 'f_jenkins', name: 'jenkins', path: 'Inbox/jenkins', unread: 0, total: 1 },
    ],
  },
  { handle: 'f_drafts', name: 'Drafts', path: 'Drafts', unread: 0, total: 3 },
  { handle: 'f_sent', name: 'Sent Items', path: 'Sent Items', unread: 0, total: 412 },
  { handle: 'f_deleted', name: 'Deleted Items', path: 'Deleted Items', unread: 0, total: 37 },
  { handle: 'f_junk', name: 'Junk Email', path: 'Junk Email', unread: 2, total: 19 },
  { handle: 'f_archive', name: 'Archive', path: 'Archive', unread: 0, total: 1204 },
]

const eventSeeds: Array<{
  subject: string
  day: number
  startHour: number
  endHour: number
  location?: string
  allDay?: boolean
}> = [
  { subject: 'Architecture review', day: -1, startHour: 10, endHour: 11, location: 'Room 3' },
  { subject: 'جلسهٔ بودجهٔ سه‌ماهه', day: 0, startHour: 9, endHour: 10, location: 'اتاق جلسات ۲' },
  { subject: 'Standup', day: 0, startHour: 9, endHour: 9.25 },
  { subject: 'Lunch with Blubank team', day: 1, startHour: 13, endHour: 14, location: 'Canteen' },
  { subject: 'Release window', day: 1, startHour: 16, endHour: 17 },
  { subject: 'مرور قرارداد نگهداری', day: 2, startHour: 11, endHour: 12, location: 'اتاق ۱' },
  { subject: 'Dentist', day: 3, startHour: 17, endHour: 18 },
  { subject: 'Security training', day: 4, startHour: 9, endHour: 10 },
  { subject: 'تعطیل رسمی', day: 5, startHour: 0, endHour: 23, allDay: true },
  { subject: 'Team offsite planning', day: 6, startHour: 14, endHour: 15 },
  { subject: 'One-on-one with Reza', day: 7, startHour: 10, endHour: 10.5 },
  { subject: 'مصاحبهٔ فنی', day: 8, startHour: 13, endHour: 14.5, location: 'اتاق ۴' },
  { subject: 'Vendor call', day: 9, startHour: 15, endHour: 16 },
  { subject: 'Sprint review', day: 10, startHour: 11, endHour: 12 },
  { subject: 'پیگیری فاکتورها', day: 11, startHour: 9, endHour: 9.5 },
]

function dateAt(day: number, hour: number) {
  const date = new Date(NOW)
  date.setDate(date.getDate() + day)
  const whole = Math.floor(hour)
  date.setHours(whole, Math.round((hour - whole) * 60), 0, 0)
  return date.toISOString()
}

export const events: CalendarEvent[] = eventSeeds.map((seed, index) => ({
  handle: `e_${(index + 1).toString(36)}cal`,
  subject: seed.subject,
  start: dateAt(seed.day, seed.startHour),
  end: seed.allDay ? dateAt(seed.day, 23) : dateAt(seed.day, seed.endHour),
  is_all_day: Boolean(seed.allDay),
  location: seed.location ?? null,
  preview: index % 3 === 0 ? 'Bring the latest numbers.' : null,
  categories: index % 4 === 0 ? ['Team'] : [],
}))

export const seededConversationMessages = [
  {
    id: 'seed-msg-user',
    role: 'user',
    parts: [{ type: 'text', text: 'Find the Q3 invoice mail and draft a short reply confirming the amount.' }],
    metadata: { createdAt: daysAgo(0, 14, 20) },
  },
  {
    id: 'seed-msg-assistant',
    role: 'assistant',
    metadata: { createdAt: daysAgo(0, 14, 21), model: 'work-model', provider: 'Work gateway' },
    parts: [
      {
        type: 'text',
        text: "I found the reminder from Finance. Here's the message and a draft reply for your review.",
      },
      {
        type: 'tool-search_messages',
        toolCallId: 'seed-call-search',
        state: 'output-available',
        input: { query: 'Q3 invoice', folder: 'inbox', unread_only: false },
        output: { items: messages.slice(0, 3), total: 3, next_offset: null, hint: null },
        providerExecuted: false,
      },
      {
        type: 'tool-create_reply_draft',
        toolCallId: 'seed-call-draft',
        state: 'output-available',
        input: { handle: messages[0]!.handle, body: 'Hello Ali, thanks for the reminder.' },
        output: {
          handle: 'd_seed01',
          kind: 'reply',
          to: [{ name: 'Finance Team', email: 'finance@bluteam.ir' }],
          cc: [{ name: 'Sara Karimi', email: 'sara.karimi@bluteam.ir' }],
          subject: 'Re: Q3 invoice reminder — INV-2026-0412',
          body: 'Hello,\n\nThanks for the reminder. I confirm the amount of 148,500,000 IRR and cost centre BLU-220. Please release the payment this week.\n\nBest regards',
          saved_at: daysAgo(0, 14, 22),
          folder: 'Drafts',
        },
        providerExecuted: false,
      },
    ],
  },
]

export const seededConversations = [
  {
    id: 'c_seed_q3',
    title: 'Q3 invoice and the draft',
    provider_id: 'p_seed_gateway',
    model: 'work-model',
    created_at: daysAgo(0, 14, 19),
    updated_at: daysAgo(0, 14, 22),
    messages: seededConversationMessages,
  },
  {
    id: 'c_seed_unread',
    title: 'Unread mail this week',
    provider_id: 'p_seed_gateway',
    model: 'work-model',
    created_at: daysAgo(1, 9, 0),
    updated_at: daysAgo(1, 9, 4),
    messages: [],
  },
  {
    id: 'c_seed_calendar',
    title: 'Calendar for Thursday',
    provider_id: 'p_seed_gateway',
    model: 'work-model',
    created_at: daysAgo(3, 16, 30),
    updated_at: daysAgo(3, 16, 35),
    messages: [],
  },
  {
    id: 'c_seed_jira',
    title: 'دسته‌بندی پیام‌های جیرا',
    provider_id: 'p_seed_gateway',
    model: 'work-model',
    created_at: daysAgo(8, 11, 0),
    updated_at: daysAgo(8, 11, 12),
    messages: [],
  },
  {
    id: 'c_seed_contract',
    title: 'Contract renewal',
    provider_id: 'p_seed_gateway',
    model: 'work-model',
    created_at: daysAgo(20, 10, 0),
    updated_at: daysAgo(20, 10, 20),
    messages: [],
  },
]

export const seededProvider = {
  id: 'p_seed_gateway',
  name: 'Work gateway',
  kind: 'openai_compatible' as const,
  base_url: 'https://llm.bluteam.ir/v1',
  status: 'ready' as const,
  status_detail: null,
  account_label: null,
  default_model: 'work-model',
  has_secret: true,
  created_at: daysAgo(30, 9, 0),
}

export const seededModels = [
  { id: 'work-model', label: 'Work model (tools)', context_window: 128_000 },
  { id: 'work-model-mini', label: 'Work model mini', context_window: 64_000 },
  { id: 'work-model-reasoning', label: 'Work model reasoning', context_window: 200_000 },
]

export const modelCatalog = [
  { id: 'openai/gpt-5.1', label: 'GPT-5.1', context_window: 400_000 },
  { id: 'openai/gpt-5.1-mini', label: 'GPT-5.1 mini', context_window: 200_000 },
  { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', context_window: 200_000 },
  { id: 'google/gemini-3-pro', label: 'Gemini 3 Pro', context_window: 1_000_000 },
  { id: 'meta/llama-4-70b', label: 'Llama 4 70B', context_window: 128_000 },
]

export const mailboxServer = 'email.bluteam.ir'
