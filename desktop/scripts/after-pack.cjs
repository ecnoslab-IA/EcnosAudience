const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function findRceditX64(cacheRoot) {
  if (!cacheRoot || !fs.existsSync(cacheRoot)) return null
  const entries = fs.readdirSync(cacheRoot, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const candidate = path.join(cacheRoot, entry.name, 'rcedit-x64.exe')
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`)
  const iconPath = path.resolve(__dirname, '../build/icon.ico')

  if (!fs.existsSync(exePath) || !fs.existsSync(iconPath)) {
    console.log('[afterPack] Executável ou icon.ico não encontrado, pulando patch de ícone.')
    return
  }

  const localAppData = process.env.LOCALAPPDATA || ''
  const winCodeSignDir = path.join(localAppData, 'electron-builder', 'Cache', 'winCodeSign')
  const rceditPath = findRceditX64(winCodeSignDir)

  if (!rceditPath) {
    console.log('[afterPack] rcedit-x64.exe não encontrado no cache; mantendo ícone padrão no .exe.')
    return
  }

  execFileSync(rceditPath, [exePath, '--set-icon', iconPath], { stdio: 'inherit' })
  console.log(`[afterPack] Ícone oficial da Ecnos embutido em ${path.basename(exePath)} via rcedit-x64.`)
}
