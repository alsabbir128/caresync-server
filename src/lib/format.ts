export function formatCurrency(amount: number, currency = 'BDT') {
  if (currency === 'BDT') {
    return `Tk ${Math.round(amount).toLocaleString('en-US')}`
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
}
