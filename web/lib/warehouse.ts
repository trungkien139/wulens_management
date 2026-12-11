export const warehouses = ["V1", "V2"] as const;
export type WarehouseCode = typeof warehouses[number];

export function warehouseCode(value: unknown) {
  return warehouses.find(code => code === value);
}
