import "./globals.css";
import StoreProvider from "../providers/StoreProvider";
import { BASE_OPEN_GRAPH, getSiteUrl } from "../lib/siteUrl";
import { loadInitialData } from "../services/initialData";

// Pages are static and refreshed in the background every 5 minutes, or at
// once when an admin edits products, content or settings (cache tags).
export const revalidate = 300;

const siteUrl = getSiteUrl();

export const metadata = {
  ...(siteUrl && { metadataBase: new URL(siteUrl) }),
  title: "Coffee Mern - Specialty Coffee & Roastery",
  description: "Artisan Coffee, Roastery, Espresso Machines & Brewing Gear",
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: BASE_OPEN_GRAPH,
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

export default async function RootLayout({ children }) {
  const initialData = await loadInitialData();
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
        <StoreProvider initialData={initialData}>{children}</StoreProvider>
      </body>
    </html>
  );
}
