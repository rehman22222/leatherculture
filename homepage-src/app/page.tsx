import MotionStore from "@/components/MotionStore";
import { SITE } from "@/lib/data";
import { cataloguePrices } from "@/lib/catalogue";

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "LeatherCulture",
      url: SITE,
      logo: `${SITE}/assets/brand/leather-culture-mark.png`,
      email: "contact@leatherculture.shop",
      areaServed: "PK"
    },
    {
      "@type": "WebSite",
      name: "LeatherCulture",
      url: SITE,
      inLanguage: "en-PK"
    }
  ]
};

export default function Home() {
  // The same build-time public catalogue snapshot is passed to the rendered
  // HTML and React hydration. The browser revalidates before an item is added.
  const snapshot = process.env.LC_HOMEPAGE_CATALOGUE_JSON;
  if (!snapshot) throw new Error('Homepage catalogue snapshot is required during build');
  const initialPrices = cataloguePrices(JSON.parse(snapshot));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <MotionStore initialPrices={initialPrices} />
    </>
  );
}
