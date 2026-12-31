import type { Metadata } from "next";
import { SiteHeader } from "@/components/shell/SiteHeader";
import ProfileView from "./ProfileView";

interface Props {
  params: Promise<{ username: string }>;
}

/** Bozuk yüzde kodlaması (ör. "%E0") sayfayı düşürmesin. */
function decode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${decode((await params).username)} profili`, robots: { index: false, follow: false } };
}

export default async function ProfilePage({ params }: Props) {
  return (
    <>
      <SiteHeader />
      <main id="icerik" className="mx-auto max-w-[64rem] px-4 pb-20 pt-8 sm:px-5 sm:pt-12">
        <ProfileView username={decode((await params).username)} />
      </main>
    </>
  );
}
