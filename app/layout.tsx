import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fovelle — A quiet place for your images',
  description:
    'Fovelle is a professional macOS image viewer built on qView for fast browsing and precise inspection.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
