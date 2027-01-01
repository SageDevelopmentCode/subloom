# subloom

Subloom is a mobile app for iOS and Android, built with [Expo](https://docs.expo.dev) (SDK 58), React Native and TypeScript. The team reviews sign-ups on a small website, and people from a sub's past jobs vouch on another. Both are built with [Next.js](https://nextjs.org/docs) 16. [Supabase](https://supabase.com/docs) provides the database and login.

## Layout

```
apps/
  mobile/          The iOS and Android app
    src/app/              Screens (each file is a route, via Expo Router)
    src/app/school/       A school's sign-up, one question per screen, then review
    src/app/sub/          A sub's sign-up, built the same way
    src/components/sign-up/  The screens both sign-ups share
    src/lib/questions.ts  The order of a school's questions, and when each one is answered
    src/lib/sub-questions.ts  The same for a sub
    src/app/(app)/        Screens for schools and subs who are approved
    src/app/(app)/(tabs)/ The tabs: Bench or Profile, Find subs, and Chat
    src/app/(app)/find/   How a school looks at, compares and invites a sub
    src/app/(app)/chat/   One school and one sub: the invite, the chat, and each step to the bench
    src/app/(app)/bench/  One sub on the bench, renewing a check, call order, who is in progress, and adding someone
    src/app/(app)/settings/  A school's details, signing out, and deleting the account
    src/app/(app)/profile/  Where an approved sub builds their profile
    src/lib/profile.ts    The profile score, and what fills it
    src/lib/find.ts       The search filters, and what to loosen when nobody is found
    src/lib/match.ts      Where an invite stands, and whose turn it is
    src/lib/steps.ts      What comes next between a yes and the bench
    src/lib/use-chat.ts   Live messages, and the ones still waiting to send
    src/lib/bench.ts      Which days a school has covered, who is asked first, and when a check runs out
    src/lib/known.ts      Where an invite by email stands
    src/lib/moments.ts    Which celebrations are due. Each plays once per phone
    src/components/ui/    Shared buttons, fields, sheets and screen layouts
    src/components/art/   Drawings from the V3 Garden art design
    src/constants/        Colors, fonts and spacing
    src/lib/              Supabase client, login session, saving and uploads
    tests/                Tests for the logic in src/lib
    app.json              App name, IDs, icons and native settings
  admin/           The team's website, for reviewing schools and subs
    src/app/(console)/    To do today, the lists of schools and subs, and their review pages
    src/app/sign-in/      Email code, then the authenticator code
    src/components/       Web versions of the mobile buttons, cards and drawings
    src/lib/              Who is an admin, reading sign-ups, and the emails about a decision
    tests/                Tests for the logic in src/lib
  web/             One public page, where someone from a past job vouches for a sub
supabase/                 Local settings, migrations, functions, database tests and sample people
```

This is an npm workspace. Both websites take their colors and database types from `apps/mobile/src`, so a change there shows up everywhere.

## Prerequisites

- Node.js 24 (24.3 or newer)
- **iOS:** Xcode and CocoaPods (`brew install cocoapods`)
- **Android:** Android Studio with Android SDK Platform 37.0 and an emulator, plus JDK 17 (`brew install --cask zulu@17`)

For Android, add this to `~/.zshrc`:

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools"
```

## Connecting to Supabase

Copy the example file, then fill in the URL and publishable key from the **Connect** panel in the Supabase dashboard:

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
```

Only names starting with `EXPO_PUBLIC_` reach the app, and the file has to be in `apps/mobile`. Both values ship inside the app, so never add a secret key or the database password.

### Setting up a hosted project

People sign in with a six-digit code sent by email. There are no passwords. In the dashboard:

1. Connect your own email sending service under **Authentication > Emails > SMTP Settings**. Do this first: on the free plan, Supabase refuses changes to the email text until you do, and its built-in email only reaches members of your Supabase organization.
2. Paste `supabase/templates/code.html` into both the **Confirm sign up** and **Magic link** templates, with the subject `{{ .Token }} is your Subloom code`.
3. In the email provider settings, set the code length to 6.

Don't run `supabase config push` for this. `supabase/config.jsonc` holds settings for local development, and pushing it would also change unrelated hosted settings, such as the wait between emails.

If the app says "We could not send your code", read the reason in the hosted log:

```bash
npx supabase logs --remote --service auth --level error --since 1h --output-format text
```

`Sender is not allowed to relay emails` comes from the email service, not Supabase. With ZeptoMail, check that your domain is connected to the same Mail Agent whose SMTP password is saved in Supabase.

Then turn on file deletion. The app promises that ID photos go within 7 days of a result, school papers 30 days after approval, and photos of credentials 30 days after you check them. Until this is set up, nothing is deleted.

1. Pick a long random secret and store it: `npx supabase secrets set PURGE_SECRET=<secret>`
2. `npx supabase functions deploy purge-documents`
3. In the SQL editor, save the function's address and the same secret:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/purge-documents', 'purge_documents_url');
   select vault.create_secret('<secret>', 'purge_documents_secret');
   ```

Deploy the function again whenever `supabase/functions/purge-documents` changes. It needs the newest migrations, so run `npm run db:push` first.

The database calls the function once a day. Check `cron.job_run_details` and the function's logs to see that it ran.

### Setting up vouching

A sub can ask someone from a past job to vouch for them. The `ask-for-vouch` function emails that person a link to `apps/web`. Until this is set up, the job is saved and the app says the email did not go.

1. Host `apps/web` at a public address. It needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, the same two values the app uses. It has no secret key, so don't add one. Never host `apps/admin` in the same place, because it shows IDs.
2. Run `npm run db:push`, then save the address and your email settings for the function:

   ```bash
   npx supabase secrets set WEB_URL=https://<your address> SMTP_HOST=<host> SMTP_PORT=465 SMTP_USER=<user> SMTP_PASSWORD=<password> EMAIL_FROM='Subloom <hello@your-domain>'
   ```

   Use port 465. Supabase blocks 25 and 587 for functions.
3. `npx supabase functions deploy ask-for-vouch`

To try it on your computer, run `npx supabase functions serve` and `npm run web`. Emails show up at http://127.0.0.1:55324.

A link works once, for 14 days. A sub can send one reminder, after 3 days.

### Setting up invites

When a school invites a sub, the `match-email` function emails the sub. When the sub answers, it emails the school. After that it emails whoever has something new waiting in the chat, unless they have already looked. It also emails a school when a sub asks to join its bench, and the sub when the school answers. It uses the same email settings as vouching. Until it is deployed, the invite is saved and the app says the email did not go.

1. Run `npm run db:push`.
2. `npx supabase functions deploy match-email`

Deploy it again whenever `supabase/functions/match-email` changes, after `npm run db:push`.

A school can also ask someone it already knows, by email. The `ask-to-join` function sends that invite and one reminder. The person signs up with that same email address and you check their ID as usual. After that the school's invite is waiting in the app. They skip the interview and the visit, but nobody reaches a bench without a background check.

3. `npx supabase functions deploy ask-to-join`
4. Once the app has a download page, add the link to that email: `npx supabase secrets set APP_URL=https://<download page>`. Until then the email only names the app.

`match-email`, `ask-for-vouch`, `ask-to-join`, `send-alerts`, `lost-email` and `delete-account` share `supabase/functions/_shared/mail.ts`. When that file changes, deploy all six again.

To try it on your computer, run `npx supabase functions serve`, then add a school and some subs to the local database:

```bash
docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/find-a-sub.sql
```

Sign in as `school@find.test` or `sam@find.test`. Run the file again to start over. For a full bench to look after, run `supabase/samples/manage-bench.sql` the same way afterwards. For schools that let subs find them, run `supabase/samples/find-schools.sql` instead. It also has a school waiting for `lee@find.test`, so you can sign up as someone who was invited. To see a chat from both sides, sign in as the school on one simulator and as the sub on another.

### Setting up alerts on phones

When a school asks for a sub, says yes or no to something, or a day changes, the database saves an alert and the `send-alerts` function sends it to the person's phone through Expo. Someone who has no phone with alerts gets an email instead. Until this is set up, the app shows everything but nobody is told.

Alerts need a new build of the app on both iPhone and Android. An app that is already installed can't get them. Do these in order:

1. Settle the app ID. `com.subloom.app` in `apps/mobile/app.json` is a placeholder, and Apple and Google tie alerts to it. It can't change after the app is in the stores.
2. Make a free account at [expo.dev](https://expo.dev), then run these in `apps/mobile`. The first adds a project ID to `app.json`, the second makes `eas.json`:

   ```bash
   npx eas-cli@latest init
   npx eas-cli@latest build:configure
   ```

3. **Apple.** Join the [Apple Developer Program](https://developer.apple.com/programs/) ($99 a year). Then run `npx eas-cli@latest credentials`, pick iOS, sign in with Apple, and let it make a push notifications key.
4. **Google.** Make a free project in the [Firebase console](https://console.firebase.google.com) and add an Android app with the same ID.
   - Download `google-services.json` to `apps/mobile`, and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`. This file can go in git.
   - Under Settings > Service accounts, generate a private key. Run `npx eas-cli@latest credentials`, pick Android > production > Google Service Account, and upload it as the key for push notifications (FCM V1). Then delete the file. It must never go in git.
5. In your Expo account settings, make an access token and turn on enhanced push security, so nobody else can send alerts to your users.
6. Run `npm run db:push`, pick a long random secret, and save both for the function. It uses the same email settings as vouching:

   ```bash
   npx supabase secrets set SEND_ALERTS_SECRET=<secret> EXPO_ACCESS_TOKEN=<token>
   npx supabase functions deploy send-alerts
   ```

7. In the SQL editor, save the function's address and the same secret:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-alerts', 'send_alerts_url');
   select vault.create_secret('<secret>', 'send_alerts_secret');
   ```

8. Build the app again with `npx eas-cli@latest build`, put it on a real iPhone and a real Android phone, and ask for a sub. Simulators can't get alerts from the internet.

Without `EXPO_ACCESS_TOKEN` everything goes by email. To see what is waiting or failed:

```sql
select created_at, kind, title, tries, sent_at from public.alerts order by created_at desc limit 20;
```

### Trying a day on your computer

A school with a bench and two teachers, to try "A teacher is out" with. Sign in as `school@day.test` on one phone and `sam@day.test` on another:

```bash
docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/cover-a-day.sql
```

To try the day itself without waiting for it, run this next. It keeps both phones signed in. `try` picks the moment, such as `eve`, `soon`, `late`, `on`, `over` or `no_show`, and the file lists them all. `worked` is how many days Sam worked before:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=soon -v worked=0 < supabase/samples/work-a-shift.sql
```

To try paying and getting paid, run this one. `try` picks the moment, such as `owed`, `several`, `last`, `marked`, `missing` or `history`, and the file lists them all:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=owed < supabase/samples/get-paid.sql
```

To try a safety report or a pause, run this one. `try` picks the moment, such as `start`, `sent`, `stop`, `paused`, `late`, `covered`, `back`, `school` or `declined`, and the file lists them all:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/safety.sql
```

To try a day that falls apart, run this one. `try` picks the moment, such as `start`, `closed`, `cancelled`, `short_pay`, `leaving`, `safe`, `left`, `rest`, `check`, `check_lost` or `late`, and the file lists them all:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/days-go-wrong.sql
```

To try a lost email, run this one with `start`, sign out on a phone and tap "I cannot open my email". Once it is sent, `try` moves it on: `sent`, `late`, `unreached`, `yes`, `tomorrow`, `arrived`, `no`, `not_me` or `back`. The links in the emails need `npm run web` with the local address in `apps/web/.env.local`, and the change needs `npx supabase functions serve`:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/lost-email.sql
```

To try a review that may be wrong, run this one. `try` is `start`, `opinion`, `over`, `asked`, `late`, `removed`, `few`, `stays` or `gone`, and the file says what each one shows:

```bash
docker exec -i supabase_db_subloom psql -U postgres -v try=start < supabase/samples/unfair-review.sql
```

### Pay

Schools pay subs themselves, outside the app. The app only keeps track: a day is owed once its hours are agreed, the school marks it as paid, and the sub says it arrived. There are no cards, bank details or fees. A pay problem is in "To do today" on the team's website from the moment a sub sends it, and the page has what both sides said and the ways to settle it.

A payment nobody answers closes after 7 days. A late school gets two reminders, after 3 and after 7 days.

### Setting up account deletion

A school or a sub can delete its account under Settings in the app. The `delete-account` function removes their files first, then the account and everything that belongs to it. Until it is deployed, the app says it did not work and nothing is deleted. The other side keeps a small pay record: the name, the day, the hours, the amount and how it was paid. Once both sides are gone, that goes too.

1. Run `npm run db:push`.
2. `npx supabase functions deploy delete-account`

Reports about a chat are not lost this way. If one is still open, the database keeps a copy for 90 days and posts to the sign-ups channel. Read them in the SQL editor:

```sql
select * from private.kept_reports;
```

### Setting up lost emails

People sign in with a code we email them. Someone who can't open that email asks us to let them back in with a new one, and someone who still can changes it under Settings. The `lost-email` function sends those emails and changes the address. Until all of this is done, the app shows neither.

**Put `apps/web` online first.** The old email gets a warning with a "This was not me" link, and it opens there. See [When the websites go online](#when-the-websites-go-online).

1. Run `npm run db:push`.
2. Pick a long random secret and save it for the function. It uses the same email settings and `WEB_URL` as vouching:

   ```bash
   npx supabase secrets set LOST_EMAIL_SECRET=<secret>
   npx supabase functions deploy lost-email
   ```

3. `npx supabase functions deploy purge-documents delete-account`. They delete the ID photos from this too.
4. Check that `https://<vouching website>/not-me/test` says "This link has ended".
5. In the SQL editor, save the secret first and then the function's address. The address is the switch: from then on the app offers it.

   ```sql
   select vault.create_secret('<secret>', 'lost_email_secret');
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/lost-email', 'lost_email_url');
   ```

To turn it off again, delete `lost_email_url` from Vault.

## Alerts in Discord

The database posts to three Discord channels:

- **Sign-ups:** when a school or a sub sends their sign-up, sends it again after you asked for more, or joins the waitlist from another state. Also when a sub says they don't know the school that invited them, a sub adds a credential to check, someone from a past job has a doubt or a safety concern, someone sends a report, someone who is paused or not approved asks for something, a promise about a report runs out soon, a school and a sub can't agree on the hours of a day or on a late cancel or no-show, a sub has a problem with their pay, a sub says a review is wrong, someone lost their email, or someone says a new email was not them. A sub's sign-up says which school invited them. There is also a post when someone deletes their account while a report is open.
- **Errors:** when something breaks for someone in the app, on either website, or in a function.
- **Activity:** everything schools and subs get and do, in one post a minute. See [Activity](#activity).

Sign-ups and Errors show the person's name, email and phone, except for a report about a chat, a day two people see differently and a pay problem, which only link to it. Those messages stay in Discord after an account is deleted, so remove them by hand if someone asks to be forgotten.

To turn them on, save each channel's webhook URL in the SQL editor. Keep them out of the `.env.local` files. Anyone who has one can post to the channel.

```sql
select vault.create_secret('<sign-ups webhook URL>', 'DISCORD_SIGNUPS_WEBHOOK_URL');
select vault.create_secret('<errors webhook URL>', 'DISCORD_ERRORS_WEBHOOK_URL');
select vault.create_secret('<activity webhook URL>', 'DISCORD_ACTIVITY_BOT_WEBHOOK_URL');
```

Links in a post open `http://localhost:3000`. When the team's website has a real address, save it too. See [When the websites go online](#when-the-websites-go-online).

The same error for the same person posts once every 15 minutes, and there are at most 20 error posts every 10 minutes. The log has everything, for 90 days:

```sql
select last_seen_at, seen_count, source, place, code, message, user_id
from private.app_errors order by last_seen_at desc limit 50;
```

If nothing arrives, check what Discord answered in the last few hours. `204` means it worked:

```sql
select created, status_code, error_msg, content from net._http_response order by created desc limit 20;
```

A post to Sign-ups or Errors that fails is not tried again. Errors that crash the app outside its JavaScript are not caught.

## Activity

The **Activity** tab on the team's website lists what schools and subs get (every alert and email, and whether it went out as a push or an email) and what they do (join, match, cover days, clock in, pay). The Activity channel in Discord gets the same lines.

- **Never in a line:** an email address, a phone number, what someone wrote, why they cancelled, stars, or an amount of money. A report or a pause has no names and no reason.
- **Kept for 90 days.** Someone who deletes their account leaves the list at once. Discord posts stay, so remove them by hand if someone asks. The first name of someone who left can stay in the title of an alert to the other side until the 90 days are over.
- **Sent does not mean seen.** Apple and Google don't say if someone read it.
- **Did not go out** is for alerts. An invite or another email that fails shows in the Errors channel. Sign-in codes are not in the list.
- **Discord** hears only what happens after you save its webhook URL. A post it doesn't take is tried again with the next one, 5 times, and then the Errors channel hears about it. One post holds about 50 lines. More than that waits for the next minute.

The triggers in `supabase/migrations/20270102000000_activity.sql` write it. For something new that people get or do, add its words to `private.note_activity()`. New kinds of alerts from `private.alert()` show up by themselves.

To see a busy day on your own computer, run `supabase/samples/activity.sql`.

## Reviewing schools and subs

`npm run admin` opens the team's website at http://localhost:3000. It only runs on your computer for now. See [When the websites go online](#when-the-websites-go-online).

**To do today** lists everyone who is waiting, longest first. Open one, compare the photos with what they typed, and tick each thing that matches. Then pick an answer:

| Answer | What they get |
|---|---|
| Approve | An email, and the app opens for them. Needs every tick. |
| Ask for more | Your message by email and in the app, and a way to change their answers |
| Decline | Your message by email and in the app |

- People who asked for a video call have no photos. Their number is on the page.
- Someone you declined can't change anything until you pick **Let them try again**.
- If they change their answers while you are looking, the page asks you to reload instead of saving.
- If an email doesn't go, the answer is still saved, and the page offers **Send again**.
- **Emails are off** in the menu means `SMTP_HOST` is empty or still the test inbox. Set it before you answer real people.
- Don't change `status` by hand in the dashboard. That skips the email and the history.

### What is different for subs

- **The offender list.** Search the [national list](https://www.nsopw.gov/) for the name on their ID, then tick it. Many people share a name, so compare the photo and age first. If you pick **On offender list**, your message asks them to reply if it is someone else, so `EMAIL_FROM` has to be an inbox someone reads.
- **References.** The page shows both people, with an email ready to send. Write down what each one says. The sub sees that an answer came in, never what it was. You can approve before they answer.
- **The waitlist.** Subs outside Texas go there by themselves, without references or an ID. There is nothing to review until their state opens.
- **Taking someone off.** Open an approved school or sub and pick **Take off Subloom**. They get an email, and the app closes for them. What is owed stays open. To look into something first, pick **Pause** instead.

- **Credentials.** Approved subs can add a certificate, degree or CPR card. Compare the photo with what they typed, then pick **Checked** or **Could not confirm** with a reason. Only checked ones get a green check that schools will see. Subs can't set this themselves.
- **What past jobs say.** When someone vouches, the sub sees their name and nothing else. A "No", a safety concern, or "I do not know this person" is never shown to the sub: they keep seeing "Asked". Those wait in **To do today**, with safety concerns first. Call the person, then pick **I dealt with this**.

### What you see about a bench

An approved school's page shows how many subs are on its bench, how many checks ran out, how many people are on their way, and how many invites by email are open. A sub's page says which school invited them, and how the school knows them.

### When a school and a sub disagree about a day

They first try to agree in the app. If they can't agree on the hours, or the sub says a late cancel or a no-show is not fair, it shows in **To do today** with what each of them said. Call both, then pick who is right. Both are told. A late cancel or a no-show doesn't count while you decide.

Days covered, late cancels and no-shows are on the page of each school and sub. Other schools never see them.

### When a review is wrong

A sub can ask us to look at a review once, within 14 days of first seeing it. We answer within 3 days, weekends included. It waits in **To do today**, and it counts until you decide. Nobody can ask about 5 stars, and schools can't ask yet.

The page shows what the review says next to what we know: clock times, agreed hours, and when the day plan was opened. **Does not match** means the clock says something else. **Can not tell** means you call both. Never tell the school that the sub asked.

- **Take it off** only when a fact is wrong, and tick which one. A low rating or "Hard time with kids" is an opinion, so it stays. The stars change everywhere at once, and both are told. The school also reads that it did nothing wrong. This can't be undone.
- **It stays** needs a reason, and the sub reads it. The school hears nothing.

If the school deletes its account before you answer, the review stops counting and the sub is told. What the sub wrote is deleted 90 days after the answer.

### When a day falls apart

Schools and subs handle these in the app. You only hear about it if they disagree about pay or send a report.

- **A school is closed.** It picks the days in **Days**, and every booked sub is told at once. A sub who is already with the kids stays until they clock out.
- **A school cancels a day.** It says why. With less than 24 hours to go it also picks what to pay: nothing, 2 hours or the whole day. It can add pay for a week, but never take it back. What it picked shows in **Pay** like any other day, as short notice.
- **A sub has to leave early.** The school is told to have someone take over, and can ask its bench for the rest of the day. The sub is paid for the hours they worked. Nothing goes on their record.
- **A check does not reach a booked day.** This happens when a school fixes the date to an earlier one. The school has until 2 days before to renew it, then the next sub is asked.

None of these count against a sub. How often a school cancels late and closes is on its page, for our team only. Subs don't see it.

### When someone sends a report

Schools and subs can report each other from any chat or day. Reports come first in **To do today**, with safety on top and the time you have left. The other side is never told who it was, or about which day.

**What we promise in the app:** a person reads it in 1 day and decides in 3 days, weekends included. Discord reminds you before both run out. If you are late, the app says so.

| Pick | What it does |
|---|---|
| Nothing more to do | Closes the report. Whoever sent it hears that you looked |
| Pause Sam while we look | They can't be booked or ask anyone while you look into it. You can ask them something |
| Let Sam back | Ends the pause. A day someone else took stays with them |
| Keep paused | Nothing changes yet. The report stays on your list |
| Take Sam off Subloom | For good, with an email. It works for schools and subs |

- **Some pause at once.** Only when a child is hurt or at risk, or someone is in danger now, and only if the two had a day together that started. Someone with an open report against them never pauses the other side by reporting back.
- **Booked days.** Only the days in the next 3 days are let go, and later ones as they come close. The school is told and the next sub is asked. A sub who is with the kids stays until someone takes over. It never counts on anyone's record.
- **While paused** someone can tell us their side, ask us to call, see their pay, settle days they worked, and delete their account.
- **Nothing happens by itself after 3 days.** The pause stays until you decide.
- Call before you decide. Ask if they also called the child abuse hotline. Texas wants people who work with kids to call within 24 hours themselves.
- You can also pause someone without a report, from their page.
- You can only read a chat that someone reported.

There are three pauses, and they are not the same: a sub taking a break (`subs.paused_at`), a school pausing one sub on its bench (`matches.paused_at`), and this one (`team_pauses`).

**People who come back.** When someone is paused or taken off, we keep their name and a scrambled copy of their email and phone for 1 year. If someone with the same details signs up again, their page says so. The secret for scrambling is made by the migration and stays in Vault as `people_key`.

### When someone lost their email

They send their old email (or phone number), a new email they proved with a code, their ID and a selfie. It waits in **To do today**. Someone with a day booked in the next 2 days comes first.

**What we promise in the app:** an answer in 1 day, weekends included. Discord reminds you 6 hours before.

1. Compare the name on the ID with the account, and the selfie with the ID.
2. **Always call the number on the account**, never one they give you. Let them answer the questions on the page themselves. Don't help, and don't read the answers out.
3. Tick what matches, pick how you talked, and answer:

| Pick | What happens |
|---|---|
| It is them, after a phone call | The email changes right away. If their phone number is new since the last 30 days, it takes 24 hours |
| It is them, after a video call | The email changes after 24 hours. Use this when the number is dead, and have them hold up the ID |
| I could not reach them | They hear that you called. Email them a time to talk, within a day |
| Say no | Nothing changes, and they can try again. We never say if there is an account |

- **This is how someone would steal an account.** When you are not sure, say no.
- **"This was not me."** The old email always gets a warning. Pressing the link before the change stops it. In the 7 days after, it closes the account until you decide: nobody can sign in, and booked days stay. It comes first in **To do today**. Call the number on the account, then put the old email back or keep the new one.
- **Someone on our own team** can't use this. Change that email by hand, after you talked to them.
- The photos are deleted within 7 days of your answer.

### Setting it up

1. Copy the example file and fill it in. The Supabase values are the same two the mobile app uses, and the email values come from your email sending service:

   ```bash
   cp apps/admin/.env.example apps/admin/.env.local
   ```

2. Sign in to the mobile app once with your work email, so the account exists. The website never creates accounts.
3. In the SQL editor, add that account to the team:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = '<your email>';
   ```

4. Run `npm run admin` and sign in. The first time, scan the QR code with an authenticator app, such as Google Authenticator or 1Password.

To take someone off the team, delete their row from `public.admins`. It works right away.

**If you lose your authenticator**, remove it in the SQL editor. The next sign-in shows a new QR code:

```sql
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = '<your email>');
```

The database checks both the team list and the authenticator code before it shows anything, so the website needs no secret key. Don't add one.

## When the websites go online

**To do later.** Both websites only run on a computer for now. The plan is to put them on Vercel, as two projects from this repository:

| Website | Folder | Who it is for |
| --- | --- | --- |
| Team | `apps/admin` | Only us: sign-ups, problems and Activity |
| Vouching | `apps/web` | People a sub asks to vouch for them, and the "This was not me" link |

Once they have an address:

- [ ] **Team:** set what is in `apps/admin/.env.example` in Vercel, with the real email service.
- [ ] **Team:** save its address in the SQL editor. Until then, links in Discord open `localhost`, so they only work on a computer that runs it.

  ```sql
  select vault.create_secret('https://<team website>', 'admin_url');
  ```
- [ ] **Vouching:** set what is in `apps/web/.env.example` in Vercel.
- [ ] **Vouching:** tell the functions its address. Until then, subs can't ask anyone to vouch for them.

  ```bash
  npx supabase secrets set WEB_URL=https://<vouching website>
  ```
- [ ] Then set up [lost emails](#setting-up-lost-emails).
- [ ] Open a link from Discord and one from a vouching email to check both.

## Running the app

Run these from the root of the repo:

| Command | What it does |
|---|---|
| `npm install` | Installs everything |
| `npm run ios` | Builds the app and opens it in the iOS simulator |
| `npm run android` | Builds the app and opens it in the Android emulator |
| `npm run mobile -- --localhost` | Starts the dev server only, for when the app is already on the simulator or emulator |
| `npm run admin` | Starts the team's website at http://localhost:3000 |
| `npm run web` | Starts the vouching page at http://localhost:3001. Copy `apps/web/.env.example` to `.env.local` first |
| `npm run lint` | Checks code style |
| `npm run typecheck` | Checks types |
| `npm test --workspace mobile` | Tests the app's logic |
| `npm test --workspace admin` | Tests the website's logic |
| `npm run build --workspace admin` | Builds the website the way a host would |
| `npm run build --workspace web` | Builds the vouching page |
| `npx supabase test db` | Tests the database access rules (needs `npx supabase start`) |

The first build on each platform is slow. After that, code changes show up live, and you only need to rebuild after adding a native library or changing `app.json`.

## Changing the database

The Supabase CLI is installed with the project. Connect it once:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
```

Then, for each change:

1. `npx supabase migration new <name>` creates an SQL file in `supabase/migrations`. Write the change there.
2. `npx supabase start` runs Supabase on your computer (needs Docker), and `npx supabase db reset` rebuilds that local database from the migrations. Emails with sign-in codes show up at http://127.0.0.1:55324.
3. `npm run db:push` applies new migrations to the hosted project. It asks first.
4. `npm run db:types` updates the TypeScript types from the hosted project.

Turn on row level security and add policies for every table. The publishable key is inside the app, so anyone can use it, and those policies are what keep data private.

## Good to know

- `apps/mobile/ios` and `apps/mobile/android` are generated from `app.json` and are not in git. Change `app.json` instead of editing them.
- Add libraries from `apps/mobile` with `npx expo install <package>`, which picks versions that match the Expo SDK.
- The iOS simulator has no camera, so development builds offer **Choose a photo (test only)** for the ID and selfie.
- `npm run ios` and `npm run android` connect to the dev server through `localhost`, for simulators and emulators. A physical phone needs your computer's network address instead: run `npx expo run:ios --device` or `npx expo run:android --device` from `apps/mobile`.
- On networks that give out `100.64.x.x` to `100.127.x.x` addresses, iOS refuses to load the app from the network address with an "App Transport Security" error. Use `localhost` on the simulator, or a different network for a physical iPhone.
- If CocoaPods fails with a Unicode or `ASCII-8BIT` error, run `export LANG=en_US.UTF-8` and try again.
- The app ID `com.subloom.app` is a placeholder. Settle it in `app.json` before the first store upload, because it can't be changed after publishing.
