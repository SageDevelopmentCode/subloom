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

When a school invites a sub, the `match-email` function emails the sub. When the sub answers, it emails the school. After that it emails whoever has something new waiting in the chat, unless they have already looked. It uses the same email settings as vouching. Until it is deployed, the invite is saved and the app says the email did not go.

1. Run `npm run db:push`.
2. `npx supabase functions deploy match-email`

A school can also ask someone it already knows, by email. The `ask-to-join` function sends that invite and one reminder. The person signs up with that same email address and you check their ID as usual. After that the school's invite is waiting in the app. They skip the interview and the visit, but nobody reaches a bench without a background check.

3. `npx supabase functions deploy ask-to-join`
4. Once the app has a download page, add the link to that email: `npx supabase secrets set APP_URL=https://<download page>`. Until then the email only names the app.

`match-email`, `ask-for-vouch`, `ask-to-join` and `delete-account` share `supabase/functions/_shared/mail.ts`. When that file changes, deploy all four again.

To try it on your computer, run `npx supabase functions serve`, then add a school and some subs to the local database:

```bash
docker exec -i supabase_db_subloom psql -U postgres < supabase/samples/find-a-sub.sql
```

Sign in as `school@find.test` or `sam@find.test`. Run the file again to start over. For a full bench to look after, run `supabase/samples/manage-bench.sql` the same way afterwards. To see a chat from both sides, sign in as the school on one simulator and as the sub on another.

### Setting up account deletion

A school can delete its account under Settings in the app. The `delete-account` function removes their files first, then the account and everything that belongs to it. Until it is deployed, the app says it did not work and nothing is deleted.

1. Run `npm run db:push`.
2. `npx supabase functions deploy delete-account`

Reports about a chat are not lost this way. If one is still open, the database keeps a copy for 90 days and posts to the sign-ups channel. Read them in the SQL editor:

```sql
select * from private.kept_reports;
```

## Alerts in Discord

The database posts to two Discord channels:

- **Sign-ups:** when a school or a sub sends their sign-up, sends it again after you asked for more, or joins the waitlist from another state. Also when a sub adds a credential to check, someone from a past job has a doubt or a safety concern, or someone reports a chat. A sub's sign-up says which school invited them. There is also a post when someone deletes their account while a report is open.
- **Errors:** when something breaks for someone in the app, on either website, or in a function.

Both show the person's name, email and phone, except for a report about a chat, which only links to it. Those messages stay in Discord after an account is deleted, so remove them by hand if someone asks to be forgotten.

To turn them on, save each channel's webhook URL in the SQL editor. Keep them out of the `.env.local` files. Anyone who has one can post to the channel.

```sql
select vault.create_secret('<sign-ups webhook URL>', 'DISCORD_SIGNUPS_WEBHOOK_URL');
select vault.create_secret('<errors webhook URL>', 'DISCORD_ERRORS_WEBHOOK_URL');
```

Links in a post open `http://localhost:3000`. When the team's website has a real address, save it the same way under the name `admin_url`.

The same error for the same person posts once every 15 minutes, and there are at most 20 error posts every 10 minutes. The log has everything, for 90 days:

```sql
select last_seen_at, seen_count, source, place, code, message, user_id
from private.app_errors order by last_seen_at desc limit 50;
```

If nothing arrives, check what Discord answered in the last few hours. `204` means it worked:

```sql
select created, status_code, error_msg, content from net._http_response order by created desc limit 20;
```

A post that fails is not tried again. Errors that crash the app outside its JavaScript are not caught.

## Reviewing schools and subs

`npm run admin` opens the team's website at http://localhost:3000. It only runs on your computer for now.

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
- **Taking someone off.** Open an approved sub and pick **Take off Subloom**. They get an email, and the app closes for them.

- **Credentials.** Approved subs can add a certificate, degree or CPR card. Compare the photo with what they typed, then pick **Checked** or **Could not confirm** with a reason. Only checked ones get a green check that schools will see. Subs can't set this themselves.
- **What past jobs say.** When someone vouches, the sub sees their name and nothing else. A "No", a safety concern, or "I do not know this person" is never shown to the sub: they keep seeing "Asked". Those wait in **To do today**, with safety concerns first. Call the person, then pick **I dealt with this**.

### What you see about a bench

An approved school's page shows how many subs are on its bench, how many checks ran out, how many people are on their way, and how many invites by email are open. A sub's page says which school invited them, and how the school knows them.

### When someone reports a chat

Reports wait in **To do today**, with "I feel unsafe" first. Open one to read what they told you and the whole chat. The other side is never told. Call the person, take someone off Subloom if you need to, then pick **I dealt with this**.

You can only read a chat that someone reported.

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
