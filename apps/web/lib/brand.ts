export interface SiteFooterLink {
  text: string;
  url: string;
}

export interface SiteBrand {
  title: string;
  description: string;
  logoSrc: string | null;
  footerText: string;
  footerLinks: SiteFooterLink[];
}
