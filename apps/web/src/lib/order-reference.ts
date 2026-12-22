const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Short enough to read out at pickup. Display only: links and requests need the
// full ID. Anything that isn't an order UUID is shown unchanged.
export function orderReference(orderId: string): string {
  return UUID.test(orderId) ? orderId.slice(0, 8).toUpperCase() : orderId;
}
