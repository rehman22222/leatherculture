import MotionStore from "@/components/MotionStore";
import { SITE } from "@/lib/data";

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
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <MotionStore initialPrices={{}} />
    </>
  );
}
