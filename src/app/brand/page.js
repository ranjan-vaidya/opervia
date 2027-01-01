import { Cormorant_Garamond } from "next/font/google";
import KovaLanding from "./kova-landing";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata = {
  title: "KOVA — Architectural Coffee & Ritual Goods",
  description:
    "Small-batch stoneware pour-over vessels crafted for calm mornings and thermal precision.",
};

export default function BrandPage() {
  return (
    <div className={cormorant.variable}>
      <KovaLanding />
    </div>
  );
}
