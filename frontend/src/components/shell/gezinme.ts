export const NAV = [
  { href: "/", label: "Gizemler" },
  { href: "/gizlenen", label: "Gizlenen yerler" },
  { href: "/explore", label: "Bulgular" },
] as const;

export const isActive = (href: string, pathname: string) =>
  href === "/" ? pathname === "/" || pathname.startsWith("/yer/") : pathname === href || pathname.startsWith(`${href}/`);
