import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "ShelfCheck: is it on the shelf?",
  description:
    "Check which nearby pharmacies have reported a medicine in stock, and how recently, before you walk there.",
};

export const viewport: Viewport = {
  themeColor: "#eaf0ed",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
