const navigation = [
  { label: "Work", href: "/work" },
  { label: "Lab", href: "/lab" },
  { label: "Objects", href: "/products" },
  { label: "About", href: "/about" },
];

export const siteConfig = {
  name: "NJOYA STUDIOS",
  description:
    "A multidisciplinary creative practice working across space, image, objects and experiences.",
  navItems: navigation,
};

export type SiteConfig = typeof siteConfig;
