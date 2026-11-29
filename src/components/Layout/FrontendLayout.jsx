"use client";

import { useState } from "react";
import Header from "../Header";
import Footer from "../Footer";
import CartDrawer from "../CartDrawer";

const FrontendLayout = ({ children }) => {
  const [cartOpen, setCartOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col">
      <Header cartOpen={cartOpen} setCartOpen={setCartOpen} />
      <main className="flex-1">{children}</main>
      <Footer />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
};

export default FrontendLayout;
