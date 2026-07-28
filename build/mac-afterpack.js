'use strict'

// electron-builder afterPack hook (macOS):
//   1. Strip the App Transport Security block from Info.plist. EngWorks' network traffic
//      (Jira/Bitbucket/GitHub, auto-update) goes through Node in the main process, not WebKit,
//      so ATS is irrelevant; the packaged renderer only loads local files. electron-builder
//      re-injects a default ATS block (with NSAllowsArbitraryLoads) that `mac.extendInfo: null`
//      won't remove, so we delete it here. (Camera/mic/Bluetooth usage strings ARE removed via
//      mac.extendInfo.)
//   2. Ad-hoc sign the .app ONLY when there's no real Developer ID cert (no CSC_LINK env). An
//      unsigned Apple Silicon app reports as "damaged"; ad-hoc signing lets it run via the normal
//      "unidentified developer" path. When CSC_LINK is set, electron-builder performs the real
//      Developer ID signing (+ notarization) AFTER this hook, so ad-hoc is skipped.
const { execFileSync } = require('child_process')
const path = require('path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return

  const appName = context.packager.appInfo.productFilename
  const appPath = path.join(context.appOutDir, `${appName}.app`)
  const plist = path.join(appPath, 'Contents', 'Info.plist')

  try {
    execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Delete :NSAppTransportSecurity', plist])
    console.log('[mac-afterpack] removed NSAppTransportSecurity from Info.plist')
  } catch {
    /* key already absent — fine */
  }

  if (process.env.CSC_LINK) {
    console.log('[mac-afterpack] CSC_LINK set — leaving signing to electron-builder (Developer ID)')
    return
  }

  console.log(`[mac-afterpack] ad-hoc signing ${appPath}`)
  execFileSync('codesign', ['--force', '--deep', '--timestamp=none', '--sign', '-', appPath], {
    stdio: 'inherit'
  })
  execFileSync('codesign', ['--verify', '--verbose=2', appPath], { stdio: 'inherit' })
}
