"use client";
import Image from "next/image";
import { useSiteSettings } from "./SiteSettingsProvider";
export function HomeHeroImage() {
  const { settings } = useSiteSettings();
  return (
    <Image
      src={settings.heroImageUrl}
      alt=""
      fill
      unoptimized
      loading="eager"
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
