export function activeDefaultSupplierId(
  customerId: string | null | undefined,
  customers: ReadonlyArray<{ id: string; defaultSupplierId?: string | null }>,
  suppliers: ReadonlyArray<{ id: string; isActive: boolean }>,
): string | null {
  if (!customerId) return null
  const customer = customers.find((c) => c.id === customerId)
  const defaultSupplierId = customer?.defaultSupplierId
  if (!defaultSupplierId) return null
  const supplier = suppliers.find((s) => s.id === defaultSupplierId)
  if (!supplier || !supplier.isActive) return null
  return defaultSupplierId
}

export function applyDefaultSupplier<
  T extends { supplierId: string | null; supplierAuto?: boolean },
>(items: readonly T[], defaultSupplierId: string | null): T[] {
  return items.map((item) => {
    if (item.supplierId === null || item.supplierAuto) {
      return {
        ...item,
        supplierId: defaultSupplierId,
        supplierAuto: defaultSupplierId !== null,
      }
    }
    return item
  })
}
