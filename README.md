# subloom

Subloom is a mobile app for iOS and Android, built with [Expo](https://docs.expo.dev) (SDK 58), React Native and TypeScript. The team reviews sign-ups on a small website, built with [Next.js](https://nextjs.org/docs) 16. [Supabase](https://supabase.com/docs) provides the database and login.

## Layout

```
apps/
  mobile/          The iOS and Android app
    src/app/              Screens (each file is a route, via Expo Router)
    src/app/school/       A school's sign-up, one question per screen, then review
    src/lib/questions.ts  The order of those questions, and when each one is answered
    src/app/(app)/        Screens for people whose school is approved
    src/components/ui/    Shared buttons, fields, sheets and screen layouts
    src/components/art/   Drawings from the V3 Garden art design
    src/constants/        Colors, fonts and spacing
    src/lib/              Supabase client, login session, saving and uploads
    tests/                Tests for the logic in src/lib
    app.json              App name, IDs, icons and native settings
  admin/           The team's website, for reviewing schools
    src/app/(console)/    To do today, the list of schools, and the review page
    src/app/sign-in/      Email code, then the authenticator code
    src/components/       Web versions of the mobile buttons, cards and drawings
    src/lib/              Who is an admin, reading schools, and emails to owners
    tests/                Tests for the logic in src/lib
supabase/                 Local settings, migrations, functions and database tests
```

This is an npm workspace. The website takes its colors, icons and database types from `apps/mobile/src`, so a change there shows up in both.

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

Then turn on file deletion. The app promises that ID photos go within 7 days of a result, and papers 30 days after approval. Until this is set up, nothing is deleted.

1. Pick a long random secret and store it: `npx supabase secrets set PURGE_SECRET=<secret>`
2. `npx supabase functions deploy purge-documents`
3. In the SQL editor, save the function's address and the same secret:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/purge-documents', 'purge_documents_url');
   select vault.create_secret('<secret>', 'purge_documents_secret');
   ```

The database calls the function once a day. Check `cron.job_run_details` and the function's logs to see that it ran.

## Reviewing a school

`npm run admin` opens the team's website at http://localhost:3000. It only runs on your computer for now.

**To do today** lists who is waiting, longest first. Open a school, compare the papers and ID with what they typed, and tick each thing that matches. Then pick an answer:

| Answer | What the owner gets |
|---|---|
| Approve | An email, and their school opens in the app. Needs every tick. |
| Ask for more | Your message by email and in the app, and a way to change their answers |
| Decline | Your message by email and in the app |

- Schools that asked for a video call have no files. Their number is on the page.
- A declined school can't change anything until you pick **Let them try again**.
- If the owner changes their answers while you are looking, the page asks you to reload instead of saving.
- If an email doesn't go, the answer is still saved, and the page offers **Send again**.
- **Owner emails are off** in the menu means `SMTP_HOST` is empty or still the test inbox. Set it before you answer real schools.
- Don't change `status` by hand in the dashboard. That skips the email and the history.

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
| `npm run lint` | Checks code style |
| `npm run typecheck` | Checks types |
| `npm test --workspace mobile` | Tests the app's logic |
| `npm test --workspace admin` | Tests the website's logic |
| `npm run build --workspace admin` | Builds the website the way a host would |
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
