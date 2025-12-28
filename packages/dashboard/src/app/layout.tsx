import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'DevOps Orchestrator',
  description: 'Multi-Agent DevOps Orchestration Dashboard',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
