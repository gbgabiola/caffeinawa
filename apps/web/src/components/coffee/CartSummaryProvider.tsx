"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Cart } from "@caffeinawa/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { getCart } from "@/lib/api/cart";
import { CART_CHANGED_EVENT, isCartChangeForCustomer } from "@/lib/cart-events";

const CartCountContext = createContext<number | null>(null);
export const useCartCount = () => useContext(CartCountContext);

function SessionCartSummary({
  customerId,
  token,
  children,
}: {
  customerId: string;
  token: string;
  children: ReactNode;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  useEffect(() => {
    let active = true;
    let sequence = 0;
    let controller: AbortController | undefined;
    function accept(value: Cart) {
      if (!active || value.customerId !== customerId) return;
      setCart((previous) =>
        !previous || value.revision >= previous.revision ? value : previous,
      );
    }
    async function refresh() {
      const current = ++sequence;
      controller?.abort();
      controller = new AbortController();
      try {
        const value = await getCart(token, customerId, controller.signal);
        if (active && current === sequence) accept(value);
      } catch {
        // A failed refresh must not display an invented empty cart.
      }
    }
    function changed(event: Event) {
      const detail = (event as CustomEvent<{ customerId: string; cart?: Cart }>)
        .detail;
      if (detail?.customerId !== customerId) return;
      if (detail.cart) {
        ++sequence;
        controller?.abort();
        accept(detail.cart);
      } else void refresh();
    }
    function stored(event: StorageEvent) {
      if (isCartChangeForCustomer(event, customerId)) void refresh();
    }
    function focus() {
      void refresh();
    }
    void refresh();
    window.addEventListener(CART_CHANGED_EVENT, changed);
    window.addEventListener("storage", stored);
    window.addEventListener("focus", focus);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener(CART_CHANGED_EVENT, changed);
      window.removeEventListener("storage", stored);
      window.removeEventListener("focus", focus);
    };
  }, [customerId, token]);
  const count = cart
    ? cart.items.reduce((total, item) => total + item.quantity, 0)
    : null;
  return (
    <CartCountContext.Provider value={count}>
      {children}
    </CartCountContext.Provider>
  );
}

export function CartSummaryProvider({ children }: { children: ReactNode }) {
  const { customer, accessToken, isAuthenticated, isLoading } = useAuth();
  if (isLoading || !isAuthenticated || !customer || !accessToken)
    return (
      <CartCountContext.Provider value={null}>
        {children}
      </CartCountContext.Provider>
    );
  return (
    <SessionCartSummary
      key={`${customer.id}:${accessToken}`}
      customerId={customer.id}
      token={accessToken}
    >
      {children}
    </SessionCartSummary>
  );
}
