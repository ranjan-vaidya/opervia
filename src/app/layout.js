import { Inter } from "next/font/google";
import AuthProvider from "@/components/providers/auth-provider";
import "./globals.css";
import "./globals.scss";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata = {
  title: "Opervia — Retail Operations Suite",
  description:
    "Multi-tenant B2B retail operations suite with inventory, orders, atomic stock control, and AI assistance.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased min-h-full">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
