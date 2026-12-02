"use client";

import { useState } from "react";
import Header from "../Header";
import CartDrawer from "../CartDrawer";

// `footer` is rendered on the server and passed in, so it ships no JavaScript.
const FrontendLayout = ({ children, footer }) => {
  const [cartOpen, setCartOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <Header cartOpen={cartOpen} setCartOpen={setCartOpen} />
      <main className="flex-1">{children}</main>
      {footer}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
};

export default FrontendLayout;
