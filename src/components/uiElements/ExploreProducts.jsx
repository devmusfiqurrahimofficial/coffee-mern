"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { initCarouselWhenVisible } from "../../utils/carousel";

const coffeeBag = "/assets/image/coffee-bag.webp";
const coffeeCup = "/assets/image/coffee-cup.webp";
const productThree = "/assets/image/product-three.webp";

export default function ExploreProducts({ eyebrow, title, accent, description, buttonText, images = [] }) {
  const carouselImages = images.length > 0 ? images : [coffeeBag, coffeeCup, productThree];

  const sectionRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stopObserving = initCarouselWhenVisible(sectionRef.current);

      const handleKey = (e) => {
        if (e.key === "ArrowLeft") {
          document.querySelector(".hs-carousel-prev")?.click();
        } else if (e.key === "ArrowRight") {
          document.querySelector(".hs-carousel-next")?.click();
        }
      };

      window.addEventListener("keydown", handleKey);
      return () => {
        stopObserving();
        window.removeEventListener("keydown", handleKey);
      };
    }
  }, []);

  return (
    <section ref={sectionRef} className="py-20 md:py-24">
      <div className="mx-auto max-w-[1400px] px-4">
        <div className="flex flex-col lg:flex-row items-start gap-12">
          <div className="flex-1 max-w-[480px] animate-slide-up stagger-1">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1 rounded-full bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
              {eyebrow && <p className="text-xs font-bold tracking-[0.3em] uppercase text-[var(--color-primary-hover)]">{eyebrow}</p>}
            </div>
            {title && (
            <h2 className="font-serif text-3xl font-black leading-[1.05] text-[var(--color-text)] md:text-5xl">
              {accent ? title.split(new RegExp(`(${accent})`, "gi")).map((part, i) =>
                part.toLowerCase() === accent.toLowerCase()
                  ? <span key={i} className="text-[var(--color-primary)]">{part}</span>
                  : <span key={i}>{part}</span>
              ) : title}
            </h2>
            )}
            {description && (
              <p className="mt-6 text-sm text-neutral-600 leading-relaxed">
                {description}
              </p>
            )}
            {buttonText && (
              <Link href="/shop" className="mt-8 btn-primary">
                {buttonText}
              </Link>
            )}
          </div>

          <div className="flex-1 w-full lg:max-w-[720px] animate-slide-in-right stagger-2">
            <div
              data-hs-carousel='{
                "loadingClasses": "opacity-0",
                "isAutoPlay": true,
                "speed": 5000
              }'
              className="relative rounded-3xl overflow-hidden shadow-2xl"
            >
              <div className="hs-carousel relative overflow-hidden w-full min-h-[420px] md:min-h-[500px] bg-neutral-100 rounded-3xl">
                <div className="hs-carousel-body absolute top-0 bottom-0 start-0 flex flex-nowrap transition-transform duration-700 opacity-0">
                  {carouselImages.map((img, index) => (
                    <div key={index} className="hs-carousel-slide">
                      <div className="flex justify-center h-full bg-cover bg-center" style={{ backgroundImage: `url(${img})` }}>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="hs-carousel-prev hs-carousel-disabled:opacity-50 disabled:pointer-events-none absolute inset-y-0 start-0 inline-flex justify-center items-center w-[46px] h-full text-white hover:bg-black/20 focus:outline-none"
              >
                <span className="text-2xl" aria-hidden="true">
                  ‹
                </span>
                <span className="sr-only">Previous</span>
              </button>
              <button
                type="button"
                className="hs-carousel-next hs-carousel-disabled:opacity-50 disabled:pointer-events-none absolute inset-y-0 end-0 inline-flex justify-center items-center w-[46px] h-full text-white hover:bg-black/20 focus:outline-none"
              >
                <span className="sr-only">Next</span>
                <span className="text-2xl" aria-hidden="true">
                  ›
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
