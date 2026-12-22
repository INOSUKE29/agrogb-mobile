import { app, BrowserWindow, shell } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Set application name for Windows 10+ notifications
app.setAppUserModelId('com.agrogb.desktop')

process.env.APP_ROOT = path.join(__dirname, '..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'logo.png'),
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: "AgroGB Enterprise",
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      // Segurança: Heurísticas SSDLC 2026
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    // Esconder a barra de menu padrão do Windows para um visual mais limpo e moderno
    autoHideMenuBar: true
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  const loadApp = () => {
    if (!win) return
    if (VITE_DEV_SERVER_URL) {
      win.loadURL(VITE_DEV_SERVER_URL)
    } else {
      win.loadFile(path.join(RENDERER_DIST, 'index.html'))
    }
  }

  // Hardening H4: bloqueia navegação externa dentro da janela do Electron e abre links https no navegador do sistema
  const isAllowedInternalUrl = (targetUrl: string) => {
    if (targetUrl.startsWith('file://') || targetUrl.startsWith('data:text/html')) return true
    if (VITE_DEV_SERVER_URL && targetUrl.startsWith(VITE_DEV_SERVER_URL)) return true
    return false
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (url === 'agrogb://reload') {
      event.preventDefault()
      loadApp()
      return
    }
    if (!isAllowedInternalUrl(url)) {
      event.preventDefault()
      if (/^https:\/\//i.test(url)) {
        void shell.openExternal(url)
      }
    }
  })

  // Fallback visual caso o carregamento da página/bundle falhe no Electron (evita tela branca silenciosa)
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (!win || errorCode === -3) return // -3 = ERR_ABORTED
    const html = `<!doctype html>
      <html lang="pt-BR"><body style="margin:0;min-height:100vh;background:#0D1711;color:#F8FAFC;font-family:Segoe UI,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;">
        <div style="max-width:700px;width:100%;background:#132219;border:1px solid rgba(239,68,68,0.4);border-radius:16px;padding:24px;">
          <h1 style="margin:0 0 8px;color:#FCA5A5;font-size:22px;">Falha ao carregar o AgroGB Desktop</h1>
          <p style="margin:0 0 12px;color:#CBD5E1;">O Electron não conseguiu carregar a interface da aplicação.</p>
          <pre style="margin:0 0 16px;padding:12px;background:#09110C;border-radius:10px;color:#FECACA;font-size:12px;white-space:pre-wrap;">Código: ${errorCode}
Descrição: ${errorDescription}
URL: ${validatedURL || '(não informada)'}</pre>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <a href="agrogb://reload" style="padding:10px 18px;border-radius:10px;background:#10B981;color:#052E16;font-weight:700;text-decoration:none;">Tentar Recarregar</a>
            <button onclick="window.print()" style="padding:10px 18px;border:none;border-radius:10px;background:#DC2626;color:#FFFFFF;font-weight:700;cursor:pointer;">Salvar Relatório (PDF)</button>
          </div>
        </div>
      </body></html>`
    win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('Processo de renderização encerrado:', details)
  })

  loadApp()
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)
