export const normalizeOrderStatus = (value: unknown) => {
  const status = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ["cancel", "canceled"].includes(status) ? "cancelled" : status;
};

export const canActOnOrder = (value: unknown) =>
  ["pending", "unassigned", "assigned", "out_for_delivery"].includes(normalizeOrderStatus(value));

export const matchesOrderStatus = (value: unknown, filter: string) =>
  filter === "ALL" || (filter === "ACTIVE" ? canActOnOrder(value) : normalizeOrderStatus(value) === filter.toLowerCase());

export const customerIdentity = (record: any): string =>
  String(record.linked_user_id || record.user_id || record.customer_id || "");

export const customerFilterOptions = (records: any[]) => {
  const options = new Map<string, string>();
  for (const record of records) {
    const id = customerIdentity(record);
    if (id) options.set(id, `${record.customer_name || "Customer"}${record.customer_phone ? ` (${record.customer_phone})` : ` (${id.slice(0, 8)})`}`);
  }
  return [{ id: "ALL", label: "All Customers" }, ...Array.from(options, ([id, label]) => ({ id, label }))];
};
