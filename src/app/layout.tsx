import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'City Council — Smart Invoice Reader',
  description:
    'AI-assisted supplier invoice extraction, duplicate detection, and deterministic verification for city council accounts payable clerks.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
