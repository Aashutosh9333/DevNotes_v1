import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { SITE_URL } from "@/lib/format";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "DEVNOTES — Ideas. Knowledge. Engineering.",
    template: "%s",
  },
  description:
    "A knowledge publishing platform for programming, software engineering, projects and practical learning.",
  openGraph: {
    type: "website",
    siteName: "DEVNOTES",
    title: "DEVNOTES — Ideas. Knowledge. Engineering.",
    description:
      "Programming tutorials, software engineering notes, project walkthroughs and practical lessons.",
    url: SITE_URL,
  },
  twitter: { card: "summary" },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${jakarta.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        <Script id="theme-init" strategy="beforeInteractive">
          {
            "try{if(localStorage.getItem('devnotes-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}"
          }
        </Script>
        {children}
      </body>
    </html>
  );
}
