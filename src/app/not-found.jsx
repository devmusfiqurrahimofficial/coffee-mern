import StatusPage, { StatusLink } from "../components/StatusPage";

export const metadata = {
  title: "Page not found - Coffee Mern",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main>
      <StatusPage
        title="We couldn't find that page"
        message="The link may be old, or the page may have moved. Everything we roast is still in the shop."
      >
        <StatusLink href="/shop" primary>
          Browse the shop
        </StatusLink>
        <StatusLink href="/">Go to the home page</StatusLink>
      </StatusPage>
    </main>
  );
}
