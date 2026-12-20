'use client';

import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { useAuth } from '@/components/auth/AuthProvider';
import { addCartItem, getCart } from '@/lib/api/cart';
import { notifyCartChanged } from '@/lib/cart-events';

import type { Cart, DrinkSelection } from '@caffeinawa/types';

type CartAction = {
  type: 'add';
  coffeeId: string;
  selection: DrinkSelection;
  quantity: number;
};

export function useMenuCart() {
  const queryClient = useQueryClient();

  const {
    customer,
    accessToken,
    isAuthenticated,
    isLoading: authLoading,
  } = useAuth();

  const customerId = customer?.id;

  const enabled =
    !authLoading && isAuthenticated && Boolean(customerId && accessToken);

  const queryKey = ['menu-cart', customerId] as const;
  const mutationKey = ['menu-cart-mutation', customerId] as const;

  async function loadCart(): Promise<Cart> {
    if (!customerId || !accessToken) {
      throw new Error('Authentication required.');
    }

    return getCart(accessToken, customerId);
  }

  const cartQuery = useQuery<Cart, Error>({
    queryKey,
    queryFn: loadCart,
    enabled,
    staleTime: 30_000,
  });

  const mutation = useMutation<Cart, Error, CartAction>({
    mutationKey,
    retry: false,

    mutationFn: async (action) => {
      if (!enabled || !customerId || !accessToken) {
        throw new Error('Authentication required.');
      }

      return addCartItem(
        accessToken,
        customerId,
        action.coffeeId,
        action.quantity,
        action.selection,
      );
    },

    onSuccess: (cart) => {
      queryClient.setQueryData<Cart>(queryKey, cart);
      notifyCartChanged(cart.customerId, cart);
    },
  });

  const pendingMutations = useIsMutating({ mutationKey });

  async function runAction(action: CartAction) {
    // Check the shared mutation cache, not only this card's state.
    if (queryClient.isMutating({ mutationKey }) > 0) {
      return;
    }

    return mutation.mutateAsync(action);
  }

  return {
    cart: enabled ? cartQuery.data : undefined,

    isLoading: authLoading || (enabled && cartQuery.isPending),

    isUpdating: pendingMutations > 0,

    cartError: enabled ? cartQuery.error : null,

    retryCart: () => cartQuery.refetch(),

    error: enabled ? (mutation.error ?? cartQuery.error) : null,

    addCoffee: (coffeeId: string, selection: DrinkSelection, quantity = 1) =>
      runAction({ type: 'add', coffeeId, selection, quantity }),
  };
}
