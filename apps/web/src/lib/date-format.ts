// The café operates in the Philippines, so customers and staff see every
// timestamp in Philippine time, whatever their device's time zone.
export const philippineDateTime = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
});

export const philippineTime = new Intl.DateTimeFormat('en-PH', {
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
});
