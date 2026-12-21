'use client';
import Image from 'next/image';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';
import { useSiteSettings } from './SiteSettingsProvider';
// Saved settings keep the built-in PNG path, so serve the same photo as a far
// smaller WebP copy. Custom hero images are used as they are.
const BUILT_IN_HERO_WEBP = '/images/menu-hero.webp';
export function heroImageSource(url: string): string {
  return url === DEFAULT_SITE_SETTINGS.heroImageUrl ? BUILT_IN_HERO_WEBP : url;
}
export function HomeHeroImage() {
  const { settings } = useSiteSettings();
  return (
    <Image
      src={heroImageSource(settings.heroImageUrl)}
      alt=""
      fill
      unoptimized
      loading="eager"
      fetchPriority="high"
      sizes="100vw"
      className="object-cover object-[68%_center] md:object-center"
    />
  );
}
export function HomeTitle() {
  const { settings } = useSiteSettings();
  return (
    <h1
      id="home-heading"
      className="mt-6 whitespace-pre-line font-display text-[clamp(3rem,6.2vw,5.75rem)] leading-[1.02] tracking-[-0.055em]"
    >
      {settings.homeTitle}
    </h1>
  );
}
export function HomeDescription() {
  const { settings } = useSiteSettings();
  return (
    <p className="mt-6 max-w-md text-base leading-8 text-cafe-brown">
      {settings.homeDescription}
    </p>
  );
}
