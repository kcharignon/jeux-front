// `make api-verify` : le contrat copie est bien celui note dans api/SOURCE.md, et les types generes en sont tires.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const echecs = []

const contrat = readFileSync('api/contract.json')
const source = readFileSync('api/SOURCE.md', 'utf8')

const empreinteNotee = /sha256 : `([0-9a-f]{64})`/.exec(source)?.[1]
const empreinteReelle = createHash('sha256').update(contrat).digest('hex')
if (empreinteNotee !== empreinteReelle) {
  echecs.push(
    'api/contract.json ne correspond pas a api/SOURCE.md : relance `make api-update ref=<sha du back>`.',
  )
}

const dossier = mkdtempSync(join(tmpdir(), 'api-'))
try {
  const attendu = join(dossier, 'schema.d.ts')
  execFileSync('npx', ['openapi-typescript', 'api/contract.json', '-o', attendu], { stdio: 'pipe' })
  if (readFileSync(attendu, 'utf8') !== readFileSync('src/api/schema.d.ts', 'utf8')) {
    echecs.push(
      "src/api/schema.d.ts n'est pas celui que api/contract.json produit : lance `npm run api:generer` (jamais a la main).",
    )
  }
} finally {
  rmSync(dossier, { recursive: true, force: true })
}

if (echecs.length > 0) {
  console.error(echecs.join('\n'))
  process.exit(1)
}
console.log('Contrat fige et types generes concordent.')
