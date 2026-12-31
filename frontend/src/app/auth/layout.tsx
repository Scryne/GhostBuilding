import type { Metadata } from "next";
import { ZeminSayfa } from "@/components/shell/ZeminSayfa";

export const metadata: Metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <ZeminSayfa placeId="avord">{children}</ZeminSayfa>;
}
