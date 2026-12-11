import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "GPUFit — Browser AI readiness",
  description: "Evidence-backed deployment decisions for browser AI.",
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
