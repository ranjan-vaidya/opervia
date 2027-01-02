import { Cormorant_Garamond } from "next/font/google";
import KovaLanding from "./kova-landing";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata = {
  title: "KOVA — Precision Architectural Coffeeware",
  description:
    "Low-key architectural stoneware and brushed titanium vessels engineered for thermal stillness.",
};

export default function BrandPage() {
  return (
    <div className={cormorant.variable}>
      <KovaLanding />
    </div>
  );
}
