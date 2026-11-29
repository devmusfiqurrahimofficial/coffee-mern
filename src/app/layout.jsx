import "./globals.css";
import StoreProvider from "../providers/StoreProvider";
import { getSiteUrl } from "../lib/siteUrl";

const siteUrl = getSiteUrl();

export const metadata = {
  ...(siteUrl && { metadataBase: new URL(siteUrl) }),
  title: "Coffee Mern - Specialty Coffee & Roastery",
  description: "Artisan Coffee, Roastery, Espresso Machines & Brewing Gear",
  icons: {
    icon: "/favicon.svg",
  },
  // No og:title here on purpose: link previews then fall back to each
  // page's own <title> instead of repeating the home page title everywhere.
  openGraph: {
    type: "website",
    siteName: "Coffee Mern",
    locale: "en_US",
  },
  twitter: { card: "summary" },
};

// Some browser extensions (e.g. the one adding `bis_skin_checked`,
// `bis_register` and `__processed_*__`) inject attributes into the page
// before React hydrates, which causes noisy hydration-mismatch warnings in
// development. This script strips those attributes until hydration is done.
// It only runs in development; production HTML is unchanged.
const stripExtensionAttrs = `(function () {
  var isExtAttr = function (name) {
    return name === "bis_skin_checked" || name === "bis_register" ||
      name === "bis_use" || /^__processed_.*__$/.test(name);
  };
  var clean = function (el) {
    if (!el || !el.attributes) return;
    for (var i = el.attributes.length - 1; i >= 0; i--) {
      var n = el.attributes[i].name;
      if (isExtAttr(n)) el.removeAttribute(n);
    }
  };
  var cleanAll = function () {
    clean(document.documentElement);
    var all = document.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) clean(all[i]);
  };
  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === "attributes" && isExtAttr(m.attributeName)) {
        m.target.removeAttribute(m.attributeName);
      } else if (m.type === "childList") {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var node = m.addedNodes[j];
          if (node.nodeType === 1) {
            clean(node);
            var kids = node.querySelectorAll("*");
            for (var k = 0; k < kids.length; k++) clean(kids[k]);
          }
        }
      }
    }
  });
  observer.observe(document.documentElement, {
    attributes: true, childList: true, subtree: true
  });
  document.addEventListener("DOMContentLoaded", cleanAll);
  // Stop watching shortly after load, once React has hydrated.
  window.addEventListener("load", function () {
    cleanAll();
    setTimeout(function () { observer.disconnect(); }, 3000);
  });
})();`;

const isDev = process.env.NODE_ENV === "development";

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {isDev && (
          <script dangerouslySetInnerHTML={{ __html: stripExtensionAttrs }} />
        )}
      </head>
      <body
        className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]"
        suppressHydrationWarning
      >
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
