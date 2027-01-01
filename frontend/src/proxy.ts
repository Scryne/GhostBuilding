// Next.js Proxy: oturum isteyen sayfaları girişe, girişliyken giriş sayfasını geri yönlendirir.
//
// Karar "oturum var" çerezine bakar (src/lib/session.ts yazar). Çerez yetki vermez, token
// taşımaz: veriyi API korur, burası yalnız boş sayfa göstermemek içindir. Eskiden erişim
// token'ının bir saatlik ömrüne bakılıyordu; oturumu süren kullanıcı girişe düşüyordu.
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { safeRedirect } from "@/lib/site";

const PROTECTED = ["/profile", "/verify", "/settings", "/dashboard"];
const GUEST_ONLY = ["/auth/login", "/auth/register"];

/** Uydu karşılaştırma haritası "/" adresindeyken paylaşılan bağlantılar bu parametreleri taşır. */
const OLD_MAP = ["a", "r", "lat", "altlik", "kategori", "puan", "referans"];

const under = (path: string, roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));

export function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (pathname === "/" && OLD_MAP.some((key) => searchParams.has(key))) {
    return NextResponse.redirect(new URL(`/gizlenen${search}`, request.url));
  }
  if (under(pathname, PROTECTED) && !hasSession) {
    const login = new URL("/auth/login", request.url);
    login.searchParams.set("redirect", pathname + search);
    return NextResponse.redirect(login);
  }
  if (under(pathname, GUEST_ONLY) && hasSession) {
    return NextResponse.redirect(new URL(safeRedirect(searchParams.get("redirect")), request.url));
  }
  // Güvenlik başlıkları (CSP dahil) tek yerde: next.config.mjs.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|maplibre|veri/).*)"],
};
