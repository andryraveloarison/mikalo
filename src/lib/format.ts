export const dateLongue = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

export function aujourdhui(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Recherche insensible à la casse et aux accents. */
export const simplifier = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export const partieDate = (iso: string, format: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', format)

/** 24 décembre 2021 */
export const dateComplete = (iso: string) => partieDate(iso, { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')
