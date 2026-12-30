// Fictional sample records for the local demo.
export const seed = {
  properties: [
    { id: 1, name: "Maple Residences", address: "Georgetown", units: 12, occupied: 11, value: 1850000 },
    { id: 2, name: "Riverside Apartments", address: "Georgetown", units: 8, occupied: 7, value: 1240000 },
  ],
  tenants: [
    { id: 1, name: "Alicia James", property: 1, unit: "3B", rent: 95000, status: "Paid" },
    { id: 2, name: "Marcus Williams", property: 2, unit: "2A", rent: 78000, status: "Due soon" },
    { id: 3, name: "Sarah Persaud", property: 1, unit: "1C", rent: 88000, status: "Overdue" },
  ],
  maintenance: [{ id: 1, title: "Leaking kitchen faucet", property: 1, unit: "4A", status: "Urgent" }],
  expenses: [],
};
