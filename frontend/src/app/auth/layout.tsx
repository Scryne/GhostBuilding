import type { Metadata } from "next";
import { SiteHeader } from "@/components/shell/SiteHeader";

export const metadata: Metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="icerik" className="mx-auto w-full max-w-[28rem] px-4 pb-16 pt-8 sm:pt-16">
        {children}
      </main>
    </>
  );
}
