import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "Worldly",
  description: "Calm ritual operating surface",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <div className="page">{children}</div>
        </div>
      </body>
    </html>
  );
}
