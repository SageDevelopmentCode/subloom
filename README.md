# subloom

Subloom is a mobile app for iOS and Android, built with [Expo](https://docs.expo.dev) (SDK 58), React Native and TypeScript. [Supabase](https://supabase.com/docs) provides the database and login.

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
supabase/                 Local settings, migrations, functions and database tests
```

This is an npm workspace. Other apps, such as a website or a backend, can be added under `apps/`.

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

There is no review screen yet, so the team works in the Supabase dashboard. Open the school's files in the private `school-documents` bucket, compare the ID with the selfie, then change `status` in the `schools` table:

| Status | What the owner sees |
|---|---|
| `approved` | Their school is ready |
| `needs_more` | The text in `status_note`, and a way to change their answers |
| `declined` | The text in `status_note` |

Schools that asked for a video call have no files. Call them on the number in `profiles`.

## Running the app

Run these from the root of the repo:

| Command | What it does |
|---|---|
| `npm install` | Installs everything |
| `npm run ios` | Builds the app and opens it in the iOS simulator |
| `npm run android` | Builds the app and opens it in the Android emulator |
| `npm run mobile -- --localhost` | Starts the dev server only, for when the app is already on the simulator or emulator |
| `npm run lint` | Checks code style |
| `npm run typecheck` | Checks types |
| `npm test --workspace mobile` | Tests the app's logic |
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
