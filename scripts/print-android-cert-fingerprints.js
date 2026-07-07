#!/usr/bin/env node
/**
 * Prints SHA-256 certificate fingerprints for Android App Links (assetlinks.json).
 *
 * Usage:
 *   node scripts/print-android-cert-fingerprints.js
 *   node scripts/print-android-cert-fingerprints.js path/to/release.keystore myalias storepass
 */
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

function formatFingerprint(raw) {
  return raw.replace(/^[\s\S]*SHA256:\s*/i, '').replace(/[: ]/g, '').trim()
}

function readFingerprint(keystore, alias, storepass) {
  const keytool = process.env.JAVA_HOME
    ? join(process.env.JAVA_HOME, 'bin', 'keytool')
    : 'keytool'

  const output = execSync(
    `"${keytool}" -list -v -keystore "${keystore}" -alias ${alias} -storepass ${storepass} -keypass ${storepass}`,
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  )
  return formatFingerprint(output)
}

const debugKeystore = join(homedir(), '.android', 'debug.keystore')
const customKeystore = process.argv[2]
const customAlias = process.argv[3] || 'androiddebugkey'
const customStorepass = process.argv[4] || 'android'

console.log('Add these SHA-256 values to public/.well-known/assetlinks.json:\n')

if (existsSync(debugKeystore)) {
  console.log(`debug: ${readFingerprint(debugKeystore, 'androiddebugkey', 'android')}`)
}

if (customKeystore) {
  console.log(`custom (${customKeystore}): ${readFingerprint(customKeystore, customAlias, customStorepass)}`)
} else {
  console.log('\nRelease keystore:')
  console.log('  node scripts/print-android-cert-fingerprints.js path/to/release.keystore <alias> <storepass>')
}
