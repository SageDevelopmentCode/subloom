# Subloom

`apps/mobile` is the Expo app, `apps/admin` is the team's website, `apps/web` is the public vouching page, and `supabase` is the database. Read the `AGENTS.md` in an app before changing it, and `README.md` for commands and setup.

## Errors

The team hears about errors in Discord. An error that is only shown to the person, or only written to the console, is one nobody fixes.

- Every `catch` and `.catch()` calls `report(error, 'saving an answer')` from `@/lib/report`. The second part finishes the sentence "Error while ...". `npm run lint` checks this.
- Supabase returns errors instead of throwing them, and lint can't see those. Check `error` after every call. Throw it, or `report` it.
- In `apps/admin` and `apps/web`, `await` the report. In `apps/mobile`, don't.
- Edge functions call the `report_error` database function with `source: 'functions'`.
- Leave out only what is part of normal use, such as a wrong code, no connection, or a file that is too big. In the app, add those to `isExpected` in `apps/mobile/src/lib/errors.ts`. If a `catch` is harmless, say why in an `eslint-disable-next-line` comment.
- Never put a password, code, token, or the contents of an ID or paper in a report.

## Sign-ups that need review

Anything a person sends for the team to check posts to the sign-ups channel. Schools do this with the `announce_school` trigger in `supabase/migrations`. Do the same for subs when their sign-up is built, and for any new kind of request. A failed post must never stop the sign-up.

## Activity

Anything new that schools or subs get or do goes in the Activity list, which the team's website and Discord show. Add it to `private.note_activity()` with a trigger. Say who and what happened, never an email, a phone number, what someone wrote, a reason or an amount. It must never stop what the person is doing.

## Discord webhook URLs

They live only in Supabase Vault, as `DISCORD_SIGNUPS_WEBHOOK_URL`, `DISCORD_ERRORS_WEBHOOK_URL` and `DISCORD_ACTIVITY_BOT_WEBHOOK_URL`. Never put them in an app, an env file or git: anyone who has one can post to the channel. Post through `private.post_to_discord`.
