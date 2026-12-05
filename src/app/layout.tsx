import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CV Evidence Checker",
  description: "See what software reads from your CV and which job requirements your CV actually proves.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
