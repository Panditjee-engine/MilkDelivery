type SubscriptionState = { status?: string; is_active?: boolean };
export function subscriptionStatus(sub: SubscriptionState): string {
  const status = String(sub.status || '').trim().toLowerCase();
  if (status === 'canceled') return 'cancelled';
  return status || (sub.is_active === true ? 'active' : sub.is_active === false ? 'inactive' : 'unknown');
}
export function subscriptionIsActive(sub: SubscriptionState): boolean {
  return ['active', 'pending', 'assigned', 'out_for_delivery'].includes(subscriptionStatus(sub));
}
export function subscriptionStatusLabel(sub: SubscriptionState): string {
  if (subscriptionIsActive(sub)) return 'Active';
  const status = subscriptionStatus(sub);
  const labels: Record<string, string> = {inactive:'Inactive', paused:'Paused', skipped:'Skipped', cancelled:'Cancelled', rejected:'Rejected', delivered:'Delivered', completed:'Completed'};
  return labels[status] || 'Unknown status';
}
