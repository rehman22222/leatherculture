import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/data";

const SITE_URL = SITE;
const DESCRIPTION =
  "Shop the best new leather jackets and coats, made in Pakistan. Genuine premium quality, fresh seasonal fits and secure cash on delivery nationwide.";
const TITLE = "Premium Leather Jackets in Pakistan | Shop the New Drop";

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
  icons: { icon: `${SITE_URL}/assets/brand/leather-culture-mark.png` }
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
