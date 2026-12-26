import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { CSSProperties, PropsWithChildren } from 'react';

import { Colors } from '@mobile/constants/theme';

import './globals.css';

const display = localFont({
  variable: '--font-display',
  src: [
    { path: '../../../mobile/assets/fonts/Baloo2-Bold.ttf', weight: '700' },
    { path: '../../../mobile/assets/fonts/Baloo2-ExtraBold.ttf', weight: '800' },
  ],
});
const text = localFont({
  variable: '--font-text',
  src: [
    { path: '../../../mobile/assets/fonts/Nunito-Medium.ttf', weight: '500' },
    { path: '../../../mobile/assets/fonts/Nunito-Bold.ttf', weight: '700' },
    { path: '../../../mobile/assets/fonts/Nunito-ExtraBold.ttf', weight: '800' },
  ],
});

/** The mobile app's colors as CSS variables: leafDark becomes --leaf-dark. */
const colors = Object.fromEntries(
  Object.entries(Colors).map(([name, value]) => [`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value])
) as CSSProperties;

export const metadata: Metadata = {
  title: { default: 'Subloom team', template: '%s · Subloom team' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: Colors.cream, colorScheme: 'light' };

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} style={colors}>
      <body>{children}</body>
    </html>
  );
}
