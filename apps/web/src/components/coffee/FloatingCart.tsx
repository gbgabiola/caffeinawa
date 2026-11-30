"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCartCount } from "./CartSummaryProvider";

export default function FloatingCart() {
  const count = useCartCount();
  const [footerVisible, setFooterVisible] = useState(false);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setFooterVisible(entry.isIntersecting),
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);
  if (!count || footerVisible) return null;
  return (
    <Link
      href="/cart"
      aria-label={`View cart, ${count} ${count === 1 ? "drink" : "drinks"}`}
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 inline-flex min-h-12 items-center gap-3 rounded-full border border-cafe-border bg-cafe-primary px-5 py-3 text-sm font-semibold text-cafe-on-primary shadow-lg"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        className="h-5 w-5"
      >
        <path
          d="M3 4h2l2.5 11h10.8l2-8H6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9" cy="20" r="1" />
        <circle cx="18" cy="20" r="1" />
      </svg>
      View cart{" "}
      <span
        aria-hidden="true"
        className="rounded-full bg-cafe-paper px-2 py-0.5 tabular-nums text-cafe-espresso"
      >
        {count}
      </span>
    </Link>
  );
}
