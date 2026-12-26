import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from '@/types/database.types';

// Expo only inlines these when they are written out in full as `process.env.NAME`.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing Supabase settings. Copy apps/mobile/.env.example to apps/mobile/.env.local, fill it in, and restart the dev server.'
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  auth: {
    // On web, supabase-js finds the browser's localStorage itself. Naming it here would crash
    // server rendering, where it doesn't exist.
    storage: Platform.OS === 'web' ? undefined : localStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Never sign someone in from a link: another app or site could send a forged one.
    detectSessionInUrl: false,
  },
});

// Browsers handle this through page visibility. Native apps have to say when they are in use.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
