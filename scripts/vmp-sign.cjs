// VMP signing of a Windows package, run by electron-builder after it has
// packed (and, when there is a certificate, code-signed) the program and
// before it makes the installer and the zip (`afterSign` in package.json).
//
// Why: services that use Widevine's stricter levels play only in a program
// castLabs' Verified Media Path signature vouches for. castLabs' engine on
// Windows gets the unmodified Widevine CDM through the component updater
// whether or not it is signed; the signature only says which program asks
// for it (castLabs' wiki, "EVS"). Hard rule 2 is untouched: nothing here
// touches the CDM, a key or a stream.
//
// The signature needs an account with castLabs' signing service, which is
// Andrew's (docs/STATUS.md says what he must do). Without it in the
// environment this does nothing but say so, and the package is built
// unsigned, as before: a person's build, a pull request's, a fork's.
// `VMP_REQUIRED=1` turns that into a failure, for a release that must not
// go out unsigned once the account exists.
//
// On Windows the VMP signature has to come AFTER code signing ("or things
// will break", castLabs' wiki), which is why this is afterSign and not
// afterPack. [Not run against castLabs' service: there is no account yet.]
const { spawnSync } = require('node:child_process');

/** Runs castLabs' signing tool; throws with what it said when it fails. */
function evs(python, args) {
  const run = spawnSync(python, ['-m', ...args], { stdio: 'inherit', env: { ...process.env, EVS_NO_ASK: '1' } });
  if (run.error) throw new Error(`VMP: could not start ${python} (${run.error.message})`);
  if (run.status !== 0) throw new Error(`VMP: ${args.slice(0, 2).join(' ')} failed (exit ${run.status})`);
}

exports.default = async function vmpSign(context) {
  if (context.electronPlatformName !== 'win32') return;
  const { EVS_ACCOUNT_NAME, EVS_PASSWD } = process.env;
  if (!EVS_ACCOUNT_NAME || !EVS_PASSWD) {
    if (process.env.VMP_REQUIRED === '1') throw new Error('VMP: VMP_REQUIRED is set but there is no EVS account');
    console.log('  • VMP: no EVS account in the environment; the package is not VMP-signed');
    return;
  }
  const python = process.env.EVS_PYTHON || 'python';
  // The account's name and password come from the environment (EVS_ACCOUNT_NAME, EVS_PASSWD), never the command line.
  evs(python, ['castlabs_evs.account', 'reauth']);
  // The folder holding the program, not the program itself (castLabs' wiki).
  evs(python, ['castlabs_evs.vmp', 'sign-pkg', context.appOutDir]);
  evs(python, ['castlabs_evs.vmp', 'verify-pkg', context.appOutDir]);
  console.log('  • VMP: signed and verified');
};
