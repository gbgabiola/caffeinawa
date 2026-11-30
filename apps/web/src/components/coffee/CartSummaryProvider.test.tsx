import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Cart } from "@caffeinawa/types";
import { CartSummaryProvider, useCartCount } from "./CartSummaryProvider";
import FloatingCart from "./FloatingCart";
import { CART_CHANGED_KEY, notifyCartChanged } from "@/lib/cart-events";
const mocks = vi.hoisted(() => ({
  getCart: vi.fn(),
  auth: {
    customer: { id: "customer-1" },
    accessToken: "token",
    isAuthenticated: true,
    isLoading: false,
  },
}));
vi.mock("@/components/auth/AuthProvider", () => ({
  useAuth: () => mocks.auth,
}));
vi.mock("@/lib/api/cart", () => ({ getCart: mocks.getCart }));
function snapshot(revision: number, quantities: number[]): Cart {
  return {
    id: "cart-1",
    customerId: "customer-1",
    revision,
    total: 0,
    items: quantities.map((quantity, i) => ({
      id: `item-${i}`,
      coffeeId: "coffee-1",
      quantity,
      subtotal: 0,
      coffee: { id: "coffee-1", name: "Latte", price: 99, available: true },
    })),
  };
}
function Count() {
  const count = useCartCount();
  return <output aria-label="Cart count">{count ?? "unknown"}</output>;
}
function View() {
  return (
    <CartSummaryProvider>
      <Count />
      <FloatingCart />
    </CartSummaryProvider>
  );
}
beforeEach(() => {
  mocks.auth.isAuthenticated = true;
  mocks.getCart.mockReset().mockResolvedValue(snapshot(0, []));
});
describe("Shared cart summary", () => {
  it("counts drinks across configurations and updates both controls after a mutation", async () => {
    mocks.getCart.mockResolvedValue(snapshot(1, [2, 3]));
    render(<View />);
    expect(
      await screen.findByRole("link", { name: "View cart, 5 drinks" }),
    ).toHaveAttribute("href", "/cart");
    expect(screen.getByLabelText("Cart count")).toHaveTextContent("5");
    act(() => notifyCartChanged("customer-1", snapshot(2, [1])));
    expect(
      screen.getByRole("link", { name: "View cart, 1 drink" }),
    ).toBeInTheDocument();
    act(() => notifyCartChanged("customer-1", snapshot(1, [8])));
    expect(screen.getByLabelText("Cart count")).toHaveTextContent("1");
    act(() => notifyCartChanged("customer-1", snapshot(3, [])));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
  it("ignores a stale initial read after a successful cart update", async () => {
    let resolve!: (cart: Cart) => void;
    mocks.getCart.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    render(<View />);
    act(() => notifyCartChanged("customer-1", snapshot(2, [4])));
    await act(async () => resolve(snapshot(1, [1])));
    expect(screen.getByLabelText("Cart count")).toHaveTextContent("4");
  });
  it("hides session data immediately on sign-out and ignores late responses", async () => {
    let resolve!: (cart: Cart) => void;
    mocks.getCart.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const view = render(<View />);
    mocks.auth.isAuthenticated = false;
    view.rerender(<View />);
    await act(async () => resolve(snapshot(1, [4])));
    expect(screen.getByLabelText("Cart count")).toHaveTextContent("unknown");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
  it("refreshes only matching cross-tab events and retains the count on failure", async () => {
    mocks.getCart.mockResolvedValue(snapshot(1, [2]));
    render(<View />);
    await screen.findByRole("link", { name: "View cart, 2 drinks" });
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: CART_CHANGED_KEY,
        newValue: JSON.stringify({ customerId: "other" }),
      }),
    );
    expect(mocks.getCart).toHaveBeenCalledTimes(1);
    mocks.getCart.mockRejectedValue(new Error("Offline"));
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: CART_CHANGED_KEY,
        newValue: JSON.stringify({ customerId: "customer-1" }),
      }),
    );
    await waitFor(() => expect(mocks.getCart).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Cart count")).toHaveTextContent("2");
  });
});
