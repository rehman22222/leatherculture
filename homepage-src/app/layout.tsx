import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/data";

const SITE_URL = SITE;
const DESCRIPTION =
  "Shop LeatherCulture leather jackets online in Pakistan. Compare current prices in Pakistani rupees, available sizes and cash-on-delivery ordering nationwide.";
const TITLE = "Leather Jackets in Pakistan | LeatherCulture";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["leather jackets Pakistan", "premium leather wear", "men's leather jackets", "women's leather jackets", "modern clothing Pakistan"],
  alternates: { canonical: "/" },
  robots: { index: process.env.NEXT_PUBLIC_LC_ENV !== 'staging', follow: process.env.NEXT_PUBLIC_LC_ENV !== 'staging' },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "LeatherCulture",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_PK",
    images: [{ url: "/assets/cdn/images/g813yVl0fq2gEobS7kOZx537SY-c7c1d86f.webp", width: 1200, height: 630, alt: "LeatherCulture leather jacket collection" }]
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/assets/cdn/images/g813yVl0fq2gEobS7kOZx537SY-c7c1d86f.webp"]
  },
  // The brand mark is a 512x512 PNG. Declaring its real size lets a browser choose the 2.9 KB
  // favicon.ico for a 16-32px tab instead of downloading 35 KB, without dropping the large icon.
  icons: { icon: [{ url: `${SITE_URL}/assets/brand/leather-culture-mark.png`, sizes: "512x512", type: "image/png" }] }
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-PK">
      <head>
        <link rel="preconnect" href={SITE_URL} crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
