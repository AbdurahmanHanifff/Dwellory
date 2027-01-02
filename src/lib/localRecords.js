import { localDate } from "./dates.js";
import { rentState } from "./ledger.js";

// Keep financial and lease history when a tenant with linked records is removed.
export function removeLocalRecord(data, kind, record, today = localDate()) {
  if (kind !== "tenants") {
    return { ...data, [kind]: (data[kind] ?? []).filter((item) => item.id !== record.id) };
  }

  const hasPayments = data.payments.some((payment) => payment.tenant === record.id);
  const hasLeases = data.leases.some((lease) => lease.tenant === record.id);
  const hasOutstandingRent = rentState(record, data.payments, today).balance > 0;
  if (!hasPayments && !hasLeases && !hasOutstandingRent) {
    return {
      ...data,
      tenants: data.tenants.filter((tenant) => tenant.id !== record.id),
    };
  }

  return {
    ...data,
    tenants: data.tenants.map((tenant) => (
      tenant.id === record.id ? { ...tenant, ended: tenant.ended || today } : tenant
    )),
    leases: data.leases.map((lease) => (
      lease.tenant === record.id && lease.status === "active"
        ? { ...lease, status: "terminated" }
        : lease
    )),
  };
}
