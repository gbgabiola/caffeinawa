CREATE TABLE "SiteSettings" (
 "id" TEXT NOT NULL DEFAULT 'main',
 "homeTitle" TEXT NOT NULL,
 "homeDescription" TEXT NOT NULL,
 "heroImageUrl" TEXT NOT NULL,
 "footerTagline" TEXT NOT NULL,
 "location" TEXT NOT NULL,
 "contactEmail" TEXT NOT NULL,
 "contactPhone" TEXT NOT NULL,
 "openingHours" TEXT NOT NULL,
 "facebookUrl" TEXT NOT NULL,
 "revision" INTEGER NOT NULL DEFAULT 0,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "SiteSettings_singleton_check" CHECK ("id" = 'main'),
 CONSTRAINT "SiteSettings_revision_check" CHECK ("revision" >= 0)
);
INSERT INTO "SiteSettings" ("id", "homeTitle", "homeDescription", "heroImageUrl", "footerTagline", "location", "contactEmail", "contactPhone", "openingHours", "facebookUrl") VALUES ('main', 'Good coffee.
Better moments.', 'A little pause. A familiar favorite. Something new to look forward to. Find your next coffee moment with Caffeinawa.', '/images/menu-hero.png', 'Handcrafted coffee for your everyday moments.', 'Pampanga, Philippines', 'caffeinawa@gmail.com', '+639175478881', '', 'https://www.facebook.com/caffeinawa');
