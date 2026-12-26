"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { SLIDE_BAWAAN, type HeroSlide } from "@/lib/landing/hero-slides-data";

const INTERVAL = 5000;

const adaTeks = (s: HeroSlide) => Boolean(s.badge || s.hook || (s.cta_label && s.cta_href));

export function HeroSlider({ slides: dariDb }: { slides?: HeroSlide[] }) {
  const slides = dariDb && dariDb.length > 0 ? dariDb : SLIDE_BAWAAN;
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;
    const id = setInterval(() => {
      setCurrent((c) => (c + 1) % slides.length);
    }, INTERVAL);
    return () => clearInterval(id);
  }, [slides.length]);

  return (
    <div className="relative w-full max-w-sm lg:max-w-md xl:max-w-lg flex-shrink-0" aria-label="Promo slide">
      <div className="relative overflow-hidden rounded-3xl shadow-card aspect-[4/5]">
        {slides.map((slide, i) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-all duration-700 ease-in-out ${
              i === current ? "opacity-100 scale-100 z-10" : "opacity-0 scale-[1.02] z-0 pointer-events-none"
            }`}
            aria-hidden={i !== current}
          >
            {(() => {
              const gambar = <Image src={slide.image_url} alt={slide.alt || `Promo ${BRAND.name}`} fill
                className="object-cover object-top" sizes="(max-width: 768px) 100vw, 500px" priority={i === 0} />;
              // Banner tanpa teks overlay: seluruh gambar jadi tautan (bila ada) agar isi banner tidak tertutup.
              return !adaTeks(slide) && slide.cta_href
                ? <Link href={slide.cta_href} tabIndex={i === current ? 0 : -1} aria-label={slide.alt || "Lihat promo"}>{gambar}</Link>
                : gambar;
            })()}
            {adaTeks(slide) && <>
            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 px-5 pb-5 pt-8">
              {slide.badge && (
                <span className="inline-flex items-center rounded-full bg-white/25 backdrop-blur-md border border-white/30 text-white text-[11px] font-bold px-3 py-1 mb-2">
                  {slide.badge}
                </span>
              )}
              {slide.hook && <p className="text-white font-extrabold text-xl leading-snug mb-3 drop-shadow-lg">{slide.hook}</p>}
              {slide.cta_label && slide.cta_href && (
                <Link href={slide.cta_href}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white text-brand text-sm font-extrabold px-4 py-2 hover:bg-brand-50 transition-colors shadow-md">
                  {slide.cta_label} →
                </Link>
              )}
            </div>
            </>}
          </div>
        ))}
      </div>

      {/* Dots */}
      {slides.length > 1 && <div className="flex justify-center gap-2 mt-3" role="tablist">
        {slides.map((_, i) => (
          <button key={i} onClick={() => setCurrent(i)} role="tab"
            aria-selected={i === current} aria-label={`Slide ${i + 1}`}
            className={`h-2 rounded-full transition-all duration-300 ${
              i === current ? "w-7 bg-brand" : "w-2 bg-slate-200 hover:bg-brand-300"
            }`} />
        ))}
      </div>}
    </div>
  );
}
