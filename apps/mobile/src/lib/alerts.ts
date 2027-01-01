import 'expo-sqlite/localStorage/install';

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, usePathname, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { forgetDevice, saveDevice } from '@/lib/days-api';
import { report } from '@/lib/report';

/** `ask` is before they decided, `off` after a no that only the phone's own settings can change. */
export type AlertsState = 'on' | 'ask' | 'off';

/** The buttons under a request. Both open the app, which finishes it: a closed app can't be trusted to. */
const ASK = 'ask';
const YES = 'yes';
const PASS = 'pass';

/** Where they are now. An alert about what is already on the screen would only be in the way. */
let onScreen = '';
/** What they tapped on the alert. Kept here and never in the link, so no other app can say yes for them. */
let tapped: { ask: string; yes: boolean } | null = null;

Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const show = urlOf(request.content) !== onScreen;
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Only pages about days, pay, the bench, chats and their own account. What an alert holds comes from outside the app. */
function urlOf({ data }: Notifications.NotificationContent): string | null {
  const url = data?.url;
  return typeof url === 'string' && /^\/(days|pay|home|paused|(day|pay|reported|reviews|bench|chat)\/[\w/-]+)$/.test(url) ? url : null;
}

const askOf = (url: string) => /^\/day\/ask\/([\w-]+)$/.exec(url)?.[1];

/** The answer they tapped on the alert of this request, once. */
export function takeTapped(ask: string): boolean | null {
  if (tapped?.ask !== ask) return null;
  const { yes } = tapped;
  tapped = null;
  return yes;
}

/** Android shows nothing without a channel, and asks nothing before there is one. The names show in its settings. */
async function prepare() {
  if (Platform.OS === 'android') {
    const look = { lightColor: Colors.leaf, vibrationPattern: [0, 220, 140, 220] };
    await Notifications.setNotificationChannelAsync('today', { name: 'Someone needed today', importance: AndroidImportance.MAX, ...look });
    await Notifications.setNotificationChannelAsync('days', { name: 'Coming days', importance: AndroidImportance.HIGH, ...look });
  }
  await Notifications.setNotificationCategoryAsync(ASK, [
    { identifier: YES, buttonTitle: 'Accept', options: { opensAppToForeground: true } },
    { identifier: PASS, buttonTitle: 'Pass', options: { opensAppToForeground: true } },
  ]);
}

async function look(): Promise<AlertsState> {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  return granted ? 'on' : canAskAgain ? 'ask' : 'off';
}

const KEPT = 'alerts:token';

/** Tells the server where to send alerts for whoever is signed in. Without an Expo project there is nowhere yet, and email does it. */
async function register() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId || !Device.isDevice || Platform.OS === 'web') return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await saveDevice(token, Platform.OS === 'ios' ? 'ios' : 'android');
  globalThis.localStorage?.setItem(KEPT, token);
}

/** Before signing out, so the next person on this phone doesn't get these alerts. */
export async function forgetThisPhone() {
  try {
    const token = globalThis.localStorage?.getItem(KEPT);
    if (!token) return;
    await forgetDevice(token);
    globalThis.localStorage?.removeItem(KEPT);
  } catch (error) {
    // Signing out goes on. Whoever signs in here next takes the phone over.
    report(error, 'stopping alerts on this phone');
  }
}

/** Opens what an alert is about, also when the tap started the app. Call it once, where people are signed in. */
export function useAlerts(ready: boolean) {
  const path = usePathname();
  useEffect(() => {
    onScreen = path;
  }, [path]);

  useEffect(() => {
    if (Platform.OS === 'web' || !ready) return;
    const open = ({ actionIdentifier, notification: { request } }: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse();
      const url = urlOf(request.content);
      if (!url) return;
      const ask = askOf(url);
      if (ask && (actionIdentifier === YES || actionIdentifier === PASS)) tapped = { ask, yes: actionIdentifier === YES };
      // Android leaves an alert there after one of its buttons.
      Notifications.dismissNotificationAsync(request.identifier).catch((error) => report(error, 'putting an alert away'));
      // A new number each time, so a screen that is already open also hears about a tap.
      router.navigate(`${url}?tap=${Date.now()}` as Href);
    };
    const start = async () => {
      await prepare();
      if ((await look()) === 'on') await register();
    };
    start().catch((error) => report(error, 'getting alerts ready'));
    const first = Notifications.getLastNotificationResponse();
    // The first screen has to be there before another one can open over it.
    const timer = first ? setTimeout(() => open(first), 300) : undefined;
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    // The phone can get a new address at any time.
    const moved = Notifications.addPushTokenListener(() => void register().catch((error) => report(error, 'keeping alerts on')));
    return () => {
      clearTimeout(timer);
      taps.remove();
      moved.remove();
    };
  }, [ready]);
}

/** Whether alerts are on, and the one button that turns them on. Null until we know. */
export function useAlertsState(): { state: AlertsState | null; turnOn: () => Promise<void> } {
  const [state, setState] = useState<AlertsState | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const check = () => void look().then(setState).catch((error) => report(error, 'checking alerts'));
    check();
    // They may come back from the phone's settings.
    const listener = AppState.addEventListener('change', (now) => now === 'active' && check());
    return () => listener.remove();
  }, []);

  const turnOn = useCallback(async () => {
    try {
      if ((await look()) === 'off') return await Linking.openSettings();
      await prepare();
      await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
      const now = await look();
      setState(now);
      if (now === 'on') await register();
    } catch (error) {
      report(error, 'turning on alerts');
    }
  }, []);
  return { state, turnOn };
}
