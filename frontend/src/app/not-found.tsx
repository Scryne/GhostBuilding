import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="icerik" className="mx-auto max-w-[84rem] px-4 py-16 sm:px-5 sm:py-24">
        <h1 className="type-display">Burada kayıt yok</h1>
        <p className="mt-4 max-w-prose">Bağlantı eksik kopyalanmış ya da bulgu kaldırılmış olabilir.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className={buttonClass("primary")}>
            Haritayı aç
          </Link>
          <Link href="/explore" className={buttonClass("secondary")}>
            Bulgulara bak
          </Link>
        </div>
      </main>
    </>
  );
}
