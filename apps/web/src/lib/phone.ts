/** Shows a stored +63 mobile number the way people write it: 0917 123 4567. */
export function formatPhilippineMobile(value: string): string {
  const match = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(value);
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : value;
}
