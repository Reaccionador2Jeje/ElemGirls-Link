// Official rarity metadata mirrored from ElemGirls. Unlock ownership remains in the game collection.
export const VARIANT_RARITIES = Object.freeze([
  { id: "normal", label: "Normal", icon: "◇", fragmentCost: 0, description: "Diseño original." },
  { id: "rare", label: "Rara", icon: "◆", fragmentCost: 3, description: "Vestuario alternativo, detalles brillantes y aura elemental sutil." },
  { id: "epic", label: "Épica", icon: "✦", fragmentCost: 8, description: "Traje ceremonial, accesorios elaborados y efectos elementales visibles." },
  { id: "legendary", label: "Legendaria", icon: "★", fragmentCost: 20, description: "Diseño majestuoso, ornamentos únicos y aura de gran intensidad." },
  { id: "celestial", label: "Celestial", icon: "✧", fragmentCost: 50, description: "Interpretación celestial con motivos cósmicos y acabado extraordinario." }
]);
export function getVariant(id) { return VARIANT_RARITIES.find((item) => item.id === id) || VARIANT_RARITIES[0]; }
