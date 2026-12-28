export const Roue = ({ taille = 18 }: { taille?: number }) => (
  <span className="roue" style={{ width: taille, height: taille }} aria-hidden="true" />
)

export default function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return <div className="chargement" role="status"><Roue taille={30} /><span>{texte}</span></div>
}
