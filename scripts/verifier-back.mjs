// Dit en une ligne claire si le back de developpement ne repond pas (ADR 0008 point 5).
const adresse = process.env.BACK_URL ?? 'http://host.docker.internal:18080'

try {
  const reponse = await fetch(`${adresse}/api/v1/health`, { signal: AbortSignal.timeout(3000) })
  console.log(`Back joint sur ${adresse} (HTTP ${reponse.status}).`)
} catch {
  console.log(
    `ATTENTION : le back ne repond pas sur ${adresse}. Lance-le (make start dans jeux-back) ou change BACK_URL dans .env.local.`,
  )
}
