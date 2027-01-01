import type { Metadata } from "next";
import Link from "next/link";
import { Levha, ZeminSayfa } from "@/components/shell/ZeminSayfa";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <ZeminSayfa>
      <Levha title="Burada kayıt yok" description="Bağlantı eksik kopyalanmış ya da kayıt kaldırılmış olabilir.">
        <div className="flex flex-wrap gap-3">
          <Link href="/" className={buttonClass("primary")}>
            Haritayı aç
          </Link>
          <Link href="/explore" className={buttonClass("secondary")}>
            Bulgulara bak
          </Link>
        </div>
      </Levha>
    </ZeminSayfa>
  );
}
