# Persian copy review

Every string in `fa.json` was machine-drafted during the build and needs a
native review before release. This list groups the strings where a wrong word
would change meaning or trust; the short UI labels around them usually only
need a tone check.

## Product-critical terms

| Key | Current Persian | English source | Why review |
|---|---|---|---|
| `chat.safetyLine` | دستیار نمی‌تواند ایمیل ارسال کند. فقط پیش‌نویس ذخیره می‌کند. | The assistant can't send email. It saves drafts for you to review. | The safety promise is the product's core claim. |
| `agent.approvalWarning` | دستیار بدون پرسیدن ایمیل‌ها را جابه‌جا و حذف می‌کند. هنوز نمی‌تواند ایمیل بفرستد. | The assistant will move and delete mail without asking. It still can't send email. | Must stay unambiguous about destructive behavior and the no-send rule. |
| `mailbox.codes.auth_failed` | اکسچنج نام کاربری یا گذرواژه را رد کرد. برای اینکه حساب شما قفل نشود، فقط یک بار تلاش کردیم… | Exchange rejected the username or password… | Explains the lockout guard; wording must not sound like a retry prompt. |
| `errors.model_no_tools` | {{model}} از ابزارها پشتیبانی نمی‌کند، پس نمی‌تواند با صندوق ایمیل شما کار کند. مدل دیگری انتخاب کنید. | …can't use tools… | Names the failure and the recovery. |
| `draft.saved` | در پوشهٔ پیش‌نویس‌های شما ذخیره شد. برای بررسی و ارسال، Outlook را باز کنید. | Saved to your Drafts folder. Open Outlook to review and send it. | The only place the user is told to send; keep the responsibility with them. |
| `approval.riskDelete` | خطر: موارد را به موارد حذف‌شده منتقل می‌کند · قابل بازگردانی است | Risk: moves items to Deleted Items · you can restore them | Distinguishes soft delete from permanent deletion. |
| `setup.intro` | این دستیار به صندوق ایمیل اکسچنج شما و به مدل هوش مصنوعی‌ای که انتخاب می‌کنید وصل می‌شود… | It connects to your Exchange mailbox and to an AI model you choose… | First-run promise; check that "اکسچنج" is the company's preferred term. |
| `providers.codex.experimentalNote` | این روش همان ورود Codex CLI را به کار می‌برد و رسمی نیست. | This uses the same sign-in as the Codex CLI. It isn't an official integration. | Must stay honest about the unsupported integration. |

## Terminology to confirm with Bluteam

- **Mailbox**: صندوق ایمیل (used) vs. صندوق پستی / میل‌باکس.
- **Draft**: پیش‌نویس (used). Confirm whether the Outlook UI in the company is
  localized and which word it uses.
- **Message**: پیام (used); **mail** is ایمیل.
- **Folder**: پوشه.
- **Provider**: ارائه‌دهنده (used) — could be "سرویس‌دهندهٔ مدل" for
  non-technical colleagues.
- **Token / context window**: توکن and پنجرهٔ زمینه; only shown in the provider
  model list.
- **Sign-in**: ورود (used) vs. وارد شدن. Buttons consistently use ورود.
- **Approval**: تأیید (used) vs. اجازه. The risk language uses تأیید.
- **Deleted Items**: موارد حذف‌شده (used). Match the Outlook folder name.

## Numbers, dates and names

- Persian UI defaults to Persian digits and the Jalali calendar. Verify the
  Jalali month names in the installed `Intl` data against the company's
  convention (فروردین … اسفند).
- The Persian sample recipients and subjects in the mocks use common Iranian
  names. Keep them synthetic; never copy real mailbox content into catalogs or
  fixtures.
- Check the mixed-direction strings in `chat.chips`, `draft.saved` and
  `tool.summary.*` after translation; the placeholders are isolated with
  `<bdi>` at render time.

## How to review

1. Open `fa.json` next to this file.
2. Change only the Persian values; keep every key and `{{placeholder}}` intact.
3. Run `pnpm check:i18n` and `pnpm test:e2e` (the Persian axe and bidi cases).
