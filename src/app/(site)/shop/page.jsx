import { Suspense } from "react";
import Shop from "../../../views/Shop";

export const metadata = {
  title: "Shop - Coffee Mern",
};

export default function ShopPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-10 text-center">Loading shop...</div>}>
      <Shop />
    </Suspense>
  );
}
