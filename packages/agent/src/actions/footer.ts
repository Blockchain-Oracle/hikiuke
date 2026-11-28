/** The disclosure footer on everything Hikiuke sends (01-product.md rule 10). */

export function disclosureFooter(ownerName: string, ref: string): string {
  return `—\nSent by Hikiuke for ${ownerName}. Ref ${ref}`;
}
