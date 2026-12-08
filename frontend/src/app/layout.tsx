import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pledora",
  description: "Prove your organization delivered what it promised.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
