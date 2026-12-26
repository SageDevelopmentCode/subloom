# subloom

Subloom is a mobile app for iOS and Android, built with [Expo](https://docs.expo.dev) (SDK 58), React Native and TypeScript.

## Layout

```
apps/
  mobile/          The iOS and Android app
    src/app/       Screens (each file is a route, via Expo Router)
    src/components Shared UI
    src/constants  Colors, fonts and spacing
    app.json       App name, IDs, icons and native settings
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

The first build on each platform is slow. After that, code changes show up live, and you only need to rebuild after adding a native library or changing `app.json`.

## Good to know

- `apps/mobile/ios` and `apps/mobile/android` are generated from `app.json` and are not in git. Change `app.json` instead of editing them.
- Add libraries from `apps/mobile` with `npx expo install <package>`, which picks versions that match the Expo SDK.
- `npm run ios` and `npm run android` connect to the dev server through `localhost`, for simulators and emulators. A physical phone needs your computer's network address instead: run `npx expo run:ios --device` or `npx expo run:android --device` from `apps/mobile`.
- On networks that give out `100.64.x.x` to `100.127.x.x` addresses, iOS refuses to load the app from the network address with an "App Transport Security" error. Use `localhost` on the simulator, or a different network for a physical iPhone.
- If CocoaPods fails with a Unicode or `ASCII-8BIT` error, run `export LANG=en_US.UTF-8` and try again.
- The app ID `com.subloom.app` is a placeholder. Settle it in `app.json` before the first store upload, because it can't be changed after publishing.
