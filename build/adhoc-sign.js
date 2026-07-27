'use strict'

// electron-builder afterPack hook: ad-hoc sign the packed macOS .app.
//
// We have no Apple Developer certificate, and electron-builder's own signing
// is disabled (mac.identity: null). But an Apple Silicon app MUST carry at
// least an ad-hoc signature to run — an unsigned arm64 app reports as
// "damaged and can't be opened." `codesign --sign -` applies that ad-hoc
// signature so the app instead opens via the normal "unidentified developer"
// path (right-click -> Open). Not a substitute for Developer ID + notarization.
const { execFileSync } = require('child_process')
const path = require('path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return

  const appName = context.packager.appInfo.productFilename
  const appPath = path.join(context.appOutDir, `${appName}.app`)

  console.log(`[adhoc-sign] ad-hoc signing ${appPath}`)
  // --deep signs nested frameworks/helpers; --timestamp=none avoids any network
  // call (ad-hoc signatures are not timestamped anyway).
  execFileSync('codesign', ['--force', '--deep', '--timestamp=none', '--sign', '-', appPath], {
    stdio: 'inherit'
  })

  // Sanity-check the signature landed.
  execFileSync('codesign', ['--verify', '--verbose=2', appPath], { stdio: 'inherit' })
}
