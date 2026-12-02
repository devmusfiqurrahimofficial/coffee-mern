/**
 * Starts the Preline carousel inside `element` once it is close to the
 * viewport. Only the carousel plugin is loaded (~19 KB instead of the full
 * 300 KB Preline bundle), and nothing is downloaded for carousels the
 * visitor never scrolls to. Returns a cleanup function.
 */
export function initCarouselWhenVisible(element) {
  if (!element || typeof window === "undefined") return () => {};

  const start = () =>
    import("preline/dist/carousel.mjs")
      .then(({ default: HSCarousel }) => (HSCarousel ?? window.HSCarousel)?.autoInit?.())
      .catch(() => {});

  if (!("IntersectionObserver" in window)) {
    start();
    return () => {};
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        start();
      }
    },
    { rootMargin: "400px 0px" }
  );
  observer.observe(element);
  return () => observer.disconnect();
}
