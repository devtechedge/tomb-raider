import type { Metadata } from 'next';
import { Cinzel, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'VESPERA: The Sunken Astrolabe',
  description:
    'A hyper-realistic 3D third-person action-adventure across sunlit basalt canyons, subterranean cisterns, and a colossal celestial astrolabe.',
  openGraph: {
    title: 'VESPERA: The Sunken Astrolabe',
    description:
      'A hyper-realistic 3D third-person action-adventure across sunlit basalt canyons, subterranean cisterns, and a colossal celestial astrolabe.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'VESPERA: The Sunken Astrolabe',
    description:
      'A hyper-realistic 3D third-person action-adventure across sunlit basalt canyons, subterranean cisterns, and a colossal celestial astrolabe.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${cinzel.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        className="bg-[#0b0e11] text-[#f2ece1] overflow-hidden select-none antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
