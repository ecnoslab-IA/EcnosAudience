import { execFileSync } from 'node:child_process'
import { access, copyFile, readFile } from 'node:fs/promises'
import path from 'node:path'

const GITHUB_OWNER = 'ecnoslab-IA'
const GITHUB_REPO = 'EcnosAudience'
const FULL_REPO = `${GITHUB_OWNER}/${GITHUB_REPO}`
const RELEASE_DIR = path.resolve(process.cwd(), 'desktop', 'release')

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

function parseLatestYml(content: string): { version: string; setupPath: string } {
  const versionMatch = content.match(/^version:\s*(.+)$/m)
  const pathMatch = content.match(/^path:\s*(.+)$/m)
  const version = versionMatch?.[1]?.trim().replace(/^['"]|['"]$/g, '') ?? ''
  const setupPath = pathMatch?.[1]?.trim().replace(/^['"]|['"]$/g, '') ?? ''
  if (!version || !setupPath) {
    throw new Error('desktop/release/latest.yml não contém os campos version e path.')
  }
  return { version, setupPath }
}

function resolveGhToken(): string {
  const envToken = process.env.GH_TOKEN?.trim()
  if (envToken) return envToken
  const token = execFileSync('gh', ['auth', 'token', '--user', GITHUB_OWNER], {
    encoding: 'utf8',
  }).trim()
  if (!token) {
    throw new Error(`Token GitHub para ${GITHUB_OWNER} não encontrado. Execute "gh auth login".`)
  }
  return token
}

function runGh(args: string[], token: string): string {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    env: { ...process.env, GH_TOKEN: token },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

async function main() {
  const latestYmlPath = path.join(RELEASE_DIR, 'latest.yml')
  if (!(await fileExists(latestYmlPath))) {
    throw new Error(
      'Arquivo desktop/release/latest.yml não encontrado. Execute "npm run dist:win" em desktop/ primeiro.',
    )
  }

  const latestYmlRaw = await readFile(latestYmlPath, 'utf8')
  const { version, setupPath } = parseLatestYml(latestYmlRaw)
  const tag = `v${version}`

  const setupFilePath = path.join(RELEASE_DIR, setupPath)
  const spaceSetupPath = path.join(RELEASE_DIR, setupPath.replace(/-/g, ' '))
  if (!(await fileExists(setupFilePath))) {
    if (await fileExists(spaceSetupPath)) {
      await copyFile(spaceSetupPath, setupFilePath)
    } else {
      throw new Error(`Instalador não encontrado: ${setupFilePath}`)
    }
  }

  const blockmapFilePath = `${setupFilePath}.blockmap`
  const spaceBlockmapPath = `${spaceSetupPath}.blockmap`
  if (!(await fileExists(blockmapFilePath)) && (await fileExists(spaceBlockmapPath))) {
    await copyFile(spaceBlockmapPath, blockmapFilePath)
  }

  const portableFilePath = path.join(RELEASE_DIR, `EcnosAudience ${version}.exe`)

  const assets: string[] = [latestYmlPath, setupFilePath]
  if (await fileExists(blockmapFilePath)) assets.push(blockmapFilePath)
  if (await fileExists(portableFilePath)) assets.push(portableFilePath)

  const token = resolveGhToken()

  let exists = false
  try {
    runGh(['release', 'view', tag, '--repo', FULL_REPO, '--json', 'tagName'], token)
    exists = true
  } catch {
    exists = false
  }

  if (exists) {
    runGh(['release', 'upload', tag, ...assets, '--clobber', '--repo', FULL_REPO], token)
  } else {
    runGh(
      [
        'release',
        'create',
        tag,
        ...assets,
        '--repo',
        FULL_REPO,
        '--title',
        `EcnosAudience ${tag}`,
        '--notes',
        `Release automático EcnosAudience Desktop ${tag} (instalador Windows com auto-update e ícone oficial da Ecnos).`,
      ],
      token,
    )
  }

  const releaseBase = `https://github.com/${FULL_REPO}/releases`
  console.log(
    JSON.stringify(
      {
        ok: true,
        version,
        tag,
        assets: assets.map(a => path.basename(a)),
        releaseUrl: `${releaseBase}/tag/${tag}`,
        latestYmlUrl: `${releaseBase}/latest/download/latest.yml`,
        setupDownloadUrl: `${releaseBase}/download/${tag}/${setupPath}`,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error('[publish-release]', err instanceof Error ? err.message : err)
  process.exit(1)
})
