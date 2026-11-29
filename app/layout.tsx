import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'Що подарувати? — агент із порадами за традиціями',
  description: 'Курсова робота: агент радить подарунки за статтями Вікіпедії про традиції, з джерелами.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
