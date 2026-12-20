// Genere docs/maquettes/ecrans.html : une maquette statique des ecrans cles (pseudo, accueil, salle, erreur),
// avec les vraies pieces SVG et les vrais jetons (src/design/theme.css). Sert a juger le visuel AVANT de coder les ecrans.
// Lancer : docker compose run --rm --no-deps front node scripts/maquette.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const piece = (nom, classe = '') =>
  readFileSync(`src/illustrations/${nom}.vue`, 'utf8')
    .replace(/<\/?template>/g, '')
    .replace('<svg ', `<svg class="${classe}" `)
    .trim()

const pion = (couleur) =>
  `<span class="pion" style="--pion:var(--illu-${couleur});--pion-ombre:var(--illu-${couleur}-ombre)">${piece('IconePion')}</span>`

const ecrans = [
  {
    titre: 'Premier passage (lien d’invitation)',
    html: `
      <div class="hero">${piece('IllustrationHeros')}</div>
      <h1>Choisis ton pseudo</h1>
      <p class="doux">Tu es invité dans la salle K7M2QX.</p>
      <label>Ton pseudo<input value="" placeholder="" /></label>
      <button class="primaire">Rejoindre la salle</button>`,
  },
  {
    titre: 'Accueil (joueur connu)',
    html: `
      <div class="hero petit">${piece('IllustrationHeros')}</div>
      <h1>Salut <bdi>Léa</bdi></h1>
      <button class="primaire">Créer une salle</button>
      <p class="ou">ou</p>
      <label>Code de la salle<input value="K7M" /></label>
      <button class="secondaire">Rejoindre</button>`,
  },
  {
    titre: 'Salle (seule)',
    html: `
      <p class="doux">Salle</p>
      <h1 class="code">K7M2QX</h1>
      <button class="primaire">Inviter</button>
      <button class="secondaire">Copier le lien</button>
      <p class="doux">1 joueur sur 8</p>
      <ul class="joueurs"><li>${pion('menthe')}<bdi>Léa</bdi><span class="etiquette">Hôte</span><span class="etiquette">toi</span></li></ul>
      <div class="hero petit">${piece('IllustrationAttente')}</div>
      <p class="centre">On attend tes amis.</p>
      <p class="doux centre petit-texte">Salle ouverte jusqu’à 22 h 30</p>
      <button class="discret">Quitter la salle</button>`,
  },
  {
    titre: 'Salle (à plusieurs)',
    html: `
      <p class="doux">Salle</p>
      <h1 class="code">K7M2QX</h1>
      <button class="primaire">Inviter</button>
      <button class="secondaire">Copier le lien</button>
      <p class="doux">4 joueurs sur 8</p>
      <ul class="joueurs">
        <li>${pion('menthe')}<bdi>Léa</bdi><span class="etiquette">Hôte</span></li>
        <li>${pion('corail')}<bdi>Tom</bdi><span class="etiquette">toi</span></li>
        <li>${pion('ambre')}<bdi>Inès</bdi></li>
        <li>${pion('indigo')}<bdi>Maxime-Alexandre de la Tour</bdi></li>
      </ul>
      <p class="doux centre petit-texte">Salle ouverte jusqu’à 22 h 30</p>
      <button class="discret">Quitter la salle</button>`,
  },
  {
    titre: 'Erreur : salle pleine',
    html: `
      <section class="message" role="alert">
        <p class="gras danger">La salle est déjà pleine.</p>
        <p>Ton pseudo est gardé.</p>
        <p>Réessaie quand quelqu’un part, ou crée ta salle.</p>
        <button class="primaire">Créer ma salle</button>
        <button class="secondaire">Retour à l’accueil</button>
      </section>
      <div class="hero petit">${piece('IllustrationErreur')}</div>`,
  },
  {
    titre: 'Salle introuvable',
    html: `
      <div class="hero">${piece('IllustrationIntrouvable')}</div>
      <h1>Cette salle n’existe pas ou n’existe plus.</h1>
      <p class="doux">Ton pseudo est gardé. Vérifie le code ou crée ta salle.</p>
      <button class="primaire">Créer une salle</button>
      <button class="secondaire">Retour à l’accueil</button>`,
  },
]

const css = `
  *{box-sizing:border-box}
  body{margin:0;font-family:ui-rounded,'Noto Sans',system-ui,sans-serif;background:#bbb;padding:16px}
  .rangee{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:24px}
  .theme{display:contents}
  .telephone{width:360px;height:640px;overflow:hidden auto;background:var(--fond);color:var(--texte);border-radius:20px;position:relative;isolation:isolate}
  .ecran{display:flex;flex-direction:column;gap:12px;padding:20px 20px 28px;min-height:100%}
  .legende{width:100%;font:600 14px system-ui;margin:0 0 4px;color:#222}
  h1{font-size:1.65rem;line-height:1.2;margin:0}
  h1.code{font-size:2.4rem;letter-spacing:.18em;font-variant-numeric:tabular-nums}
  p{margin:0}
  .doux{color:var(--texte-doux)} .centre{text-align:center} .petit-texte{font-size:.875rem} .gras{font-weight:700} .danger{color:var(--danger)}
  .ou{text-align:center;color:var(--texte-doux)}
  .hero{width:min(100%,260px);margin:0 auto;color:var(--illu-encre)} .hero.petit{width:min(100%,190px)}
  .hero svg{display:block;width:100%;height:auto}
  label{display:flex;flex-direction:column;gap:6px;font-weight:700}
  input{min-height:48px;border:2px solid var(--champ-bordure);border-radius:16px;background:var(--surface);color:var(--texte);padding:0 16px;font:inherit;font-weight:400}
  button{min-height:48px;border-radius:16px;font:inherit;font-weight:700;padding:8px 24px;border:0;color:var(--texte);background:none}
  .primaire{background:var(--primaire);color:var(--sur-primaire);box-shadow:0 4px 0 var(--primaire-survol)}
  .secondaire{background:var(--surface);border:2px solid var(--primaire)}
  .discret{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
  .joueurs{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
  .joueurs li{display:flex;align-items:center;gap:10px;background:var(--surface);border-radius:16px;padding:6px 12px;min-height:52px}
  .joueurs bdi{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
  .pion{width:36px;height:36px;flex:none;display:block} .pion svg{width:100%;height:100%;display:block}
  .etiquette{background:var(--surface-douce);border-radius:999px;padding:2px 10px;font-size:.875rem;font-weight:700}
  .message{border:2px solid var(--danger);background:var(--danger-fond);border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:6px}
  .message button{margin-top:6px}
  .scene{position:absolute;inset:auto 0 0 0;height:46%;z-index:-1;opacity:var(--scene-opacite);color:var(--illu-encre);pointer-events:none}
  .scene svg{width:100%;height:100%;display:block}
`

const bloc = (theme) =>
  `<h2 class="legende" style="margin:12px 0 4px">Thème ${theme}</h2><div class="rangee" data-theme="${theme}">${ecrans
    .map(
      (e) =>
        `<div><p class="legende">${e.titre}</p><div class="telephone"><div class="scene">${piece('FondScene')}</div><div class="ecran">${e.html}</div></div></div>`,
    )
    .join('')}</div>`

writeFileSync(
  'docs/maquettes/ecrans.html',
  `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Maquette des écrans — Soirée jeux</title>
<!-- Maquette statique générée par scripts/maquette.mjs : ne pas éditer à la main. -->
<style>${readFileSync('src/design/theme.css', 'utf8')}</style>
<style>${css}</style></head>
<body>${bloc('clair')}${bloc('sombre')}</body></html>
`,
)
console.log('docs/maquettes/ecrans.html écrit')
