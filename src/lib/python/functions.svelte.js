import { status } from "./globals.svelte.js"
import { electron, python } from "$lib/globals.svelte";
import { ppy2py } from "$lib/utils/versions.js";
import semver from "semver";
import { translate } from "$lib/translation";


/**
 * Tries to safely convert an error to a string which can be displayed in the small popup, while
 * also printing the full thing to console and adding it to the setup logs
 *
 * @param {error} err
 */
function handleError(err) {
    // get error attribute if there is one
    if (err && typeof err === "object" && "error" in err) {
        err = err.error
    }
    // substitute something readable if there's no error
    if (err === undefined || err === null) {
        err = new Error("Unknown error (rejected without a reason)")
    }
    // log to console
    console.error(err)
    // add to logs, so it's shown in the setup dialog (and in test output)
    status.logs += `${err?.stack || err}\n`
    // send to popup
    status.ready.reject(err)
}


/**
 * Sanitize version such that e.g. "app" is replaced by Studio's version
 * 
 * @param {string} version 
 */
async function sanitizeVersion(version) {
    // use app version if version is just "app"
    if (!version || version === "app") {
        version = await electron.version()
    }
    // resolve any asterisks
    if (version.includes("*")) {
        version = await python.uv.resolvePackageVersion(version, "psychopy")
    }

    return version
}

/**
 * Install UV, a Python package manager
 * 
 * @param {boolean} forceReinstall Set as `true` to force UV to reinstall even if already installed
 */
export async function installUV(forceReinstall=false) {
    // check whether UV exists and is up to date...
    let needsInstall = await python.uv.needsUpdate().catch(handleError)
    // if already installed and not forcing reinstall, return
    if (!forceReinstall && !needsInstall) {
        return !needsInstall
    }
    // open dialog to show progress
    status.message = translate("Downloading UV (a Python installer)...")
    status.dlg.message = translate(
        "### Downloading UV (a Python installer)...\n" + 
        "This is a program we use to install Python. Once it's finished installing, you won't have to see this message again."
    )
    status.dlg.shown = true
    status.dlg.busy = true
    // is there already a UV (i.e. is this an update rather than a fresh install)?
    let hadUV = await python.uv.exists().catch(() => false)
    // do install
    await python.uv.install().catch(err => {
        if (hadUV) {
            // a failed update isn't fatal, as the existing UV still works - so just warn
            console.warn("Failed to update UV, continuing with the installed version.", err)
        } else {
            // a failed fresh install is fatal
            handleError(err)
        }
    })
    status.dlg.busy = false
    // make sure install worked
    let hasUV = await python.uv.exists().catch(handleError)
    if (!hasUV) {
        throw Error("UV failed to install")
    }
}

/**
 * Install Python (and PsychoPy, and dependencies)
 * 
 * @param {string} version PsychoPy version to install; set as "app" to use Studio's version
 * @param {boolean} forceReinstall Set as `true` to force a reinstall even if already installed
 */
export async function installPython(version=undefined, forceReinstall=false) {
    // sanitize version
    version = await sanitizeVersion(version)
    // remove any dogfood details from version
    try {
        version = `${semver.major(version)}.${semver.minor(version)}.${semver.patch(version)}`
    } catch {}
    // get python version
    let pyVersion
    if (version === "dev") {
        // for dev or app, assume python 3.10
        pyVersion = ppy2py("dev")
    } else {
        // make sure we have a Version objects
        version = semver.parse(version)
        // oldest version we can do is 2022.1 as it's the first to use Python >3.8
        if (semver.lt(version, "2022.1.0")) {
            console.warn(
                `Version ${version.format()} of PsychoPy is not supported in PsychoPy Studio as it `
                + `cannot run in Python >=3.8. Using the oldest compatible version (2022.1).`
            )
            version = semver.parse("2022.1.4")
        }
        // get python version matching psychopy version
        pyVersion = ppy2py(version)
        // on MacOS ARM, enforce an Intel executable for pre-2026.2 versions
        let systemInfo = await python.uv.systemInfo()
        if (
            semver.lt(version, "2026.2.0")
            && systemInfo.platform === "darwin"
            && systemInfo.arch === "arm64"
        ) {
            pyVersion = `cpython-${pyVersion}-macos-x86_64-none`
        }
        // convert back to string (serializable)
        version = version.format()
    }
    // do we already have a venv?
    let hasPython = await python.uv.findPython(version).catch(handleError)
    // if installed and not forcing a reinstall, do nothing
    if (!forceReinstall && hasPython) {
        return hasPython
    }
    // open dialog to show progress
    status.message = translate("Installing Python...")
    status.dlg.message = translate(
        `### Installing Python (${pyVersion})...\n` +
        `This may take some time and, unfortunately, cannot be done in the background. Once it's finished installing, you won't have to see this message again.`
    )
    status.dlg.shown = true
    status.dlg.busy = true
    // create venv
    await python.uv.makeExecutable(
        version, pyVersion, forceReinstall
    ).catch(handleError)
    // make sure install worked
    hasPython = await python.uv.findPython(version).catch(handleError)
    if (!hasPython) {
        throw Error("Python failed to install")
    }
    // mark as done
    status.dlg.busy = false
}


export async function installPsychoPy(version=undefined, forceReinstall=false) {

    /**
     * Function which takes an array of package versions and checks that install is complete
     * 
     * @param {object} packages Object mapping package names to installed versions
     */
    function checkPackages(packages) {
        // if liaison isn't present, fail
        if (!("liaison-py" in packages)) {
            return false
        }
        // if requested psychopy is dev, just check whether psychopy is installed
        if (version === "dev") {
            return "psychopy-lib" in packages || "psychopy" in packages
        }
        // get target and installed versions of PsychoPy version
        let target = semver.parse(version)
        let installed = semver.parse(packages['psychopy-lib'] || packages['psychopy'])
        // compare
        return (
            target.major === installed.major &&
            target.minor === installed.minor &&
            target.patch === installed.patch
        )
    }

    // sanitize version
    version = await sanitizeVersion(version)
    // is this a prerelease version?
    let prerelease
    if (version === "dev") {
        prerelease = "dev"
    } else if (semver.parse(version).prerelease) {
        prerelease = semver.parse(version).prerelease[0]
    } else {
        prerelease = false
    }
    // remove any dogfood details from version
    try {
        version = `${semver.major(version)}.${semver.minor(version)}.${semver.patch(version)}`
    } catch {}
    // do we already have psychopy?
    let hasPsychoPy = await python.venv.getPackages(version).then(checkPackages)
    // if in a dogfood release, always install on open (but only once)
    if (prerelease && version !== "dev") {
        hasPsychoPy = hasPsychoPy && await python.venv.hasSetupThisSession(version)
    }
    // if installed and not forcing a reinstall, do nothing
    if (!forceReinstall && hasPsychoPy) {
        return hasPsychoPy
    }
    // open dialog to show progress
    status.message = translate("Installing PsychoPy library...")
    status.dlg.message = translate(
        `### Installing PsychoPy library (${version ? version : "latest version"})...\n` +
        `This may take some time and, unfortunately, cannot be done in the background. Once it's finished installing, you won't have to see this message again.`
    )
    status.dlg.shown = true
    status.dlg.busy = true
    // install packages
    await python.venv.setup(version, prerelease)
    // make sure install worked
    hasPsychoPy = await python.venv.getPackages(version).then(checkPackages)
    if (!hasPsychoPy) {
        throw Error("PsychoPy failed to install")
    }
    // mark as done
    status.dlg.busy = false
}

/**
 * Mark setup as in progress, so that status messages are shown (again) until `status.ready` settles
 */
function resetStatus() {
    // new promises
    status.ready = Promise.withResolvers();
    status.dismiss = Promise.withResolvers();
    // once status resolves, dismiss message after a brief pause
    status.ready.promise.finally(
        val => setTimeout(evt => status.dismiss.resolve(val), 2000)
    )
}

// is this window already listening for restarts?
let listening = false

/**
 * Keep this window's status up to date when a Python process is restarted, whichever window 
 * requested it. Only listens once per window, so is safe to call multiple times.
 */
function listenForRestarts() {
    // do nothing if already listening
    if (listening) {
        return
    }
    listening = true
    // when a process is stopped, go back to how things were before it started
    python.liaison.listen("restarting", (evt, { version, isApp }) => {
        // show the same status message as when first starting
        resetStatus()
        status.message = translate("Starting Python...")
        // most of the UI only needs the app's own Python, so stays enabled if restarting another version
        if (isApp) {
            python.ready = false
            // wait for `ready` rather than "restarted", so this still works if it fails and is retried
            python.liaison.ready(version).then(
                evt => python.ready = true
            )
        }
    })
    // when its replacement has started (or failed to), show the outcome
    python.liaison.listen("restarted", (evt, { error }) => {
        if (error) {
            handleError(new Error(error))
        } else {
            status.message = translate("Successfully started Python")
            status.ready.resolve(true)
        }
    })
}

/**
 * Make sure Python is installed and running for a given PsychoPy version. If this version is
 * already being setup, returns the same promise rather than setting it up twice at once (on
 * Windows this fails, as both try to clear the same folder). Reinstalling Python is disabled
 * while setting up (see `status.settingUp`), so a forced reinstall won't be requested mid-setup.
 *
 * @param {string} version PsychoPy version to setup; set as "app" to use Studio's version
 * @param {boolean} forceReinstall Set as `true` to force a reinstall even if already installed
 */
export async function setupPython(version=undefined, forceReinstall=false) {
    // abort if on browser
    if (!python) {
        status.ready.resolve()
        return
    }
    // make sure we know if Python is restarted
    listenForRestarts()
    // sanitize version
    version = await sanitizeVersion(version)
    // if this version is already being setup, use that rather than setting up again
    if (status.settingUp[version]) {
        return status.settingUp[version]
    }
    // start setup and store its promise
    let promise = doSetupPython(version, forceReinstall)
    status.settingUp[version] = promise
    // forget it once done
    promise.finally(() => {
        delete status.settingUp[version]
    }).catch(() => {})

    return promise
}

/**
 * Do the actual setup for `setupPython`, which makes sure it's not called twice at once
 *
 * @param {string} version Sanitized PsychoPy version to setup
 * @param {boolean} forceReinstall Set as `true` to force a reinstall even if already installed
 */
async function doSetupPython(version, forceReinstall) {
    // show status messages
    resetStatus()

    // make sure we have UV
    await installUV(false).catch(handleError)
    // make sure we have a venv
    await installPython(version, forceReinstall).catch(handleError)
    // make sure psychopy is installed
    await installPsychoPy(version, forceReinstall).catch(handleError)

    // is Python already running?
    status.message = translate("Connecting Python")
    if (await python.liaison.started(version)) {
        // mark as connected
        status.message = translate("Connected Python")
        status.ready.resolve(true)
    } else {
        // start python
        status.message = translate("Starting Python...")
        await python.liaison.start(version).catch(handleError)
        // mark success
        status.message = translate("Successfully started Python")
        status.ready.resolve(true)
    }
    // mark python global as ready once Liaison has started
    python.liaison.ready(version).then(
        evt => python.ready = true
    )

    return python
}

/**
 * Restart a Python process. Until it's running again, the app behaves as it does before Python has
 * started: `python.ready` is false, setup messages are shown and any messages sent to Liaison wait
 * for the new process. This applies to all open windows, not just the one calling this function
 * (see `listenForRestarts`).
 * 
 * This only restarts the process used by the app (Liaison), not any running experiments. Python
 * needs to have been installed already, to install it use `setupPython`.
 * 
 * @param {string} version PsychoPy version whose Python process to restart; "app" for Studio's own
 * @returns {Promise<boolean>} Resolves once restarted: `true` if successful, `false` if Python 
 * failed to start (in which case the error is shown to the user, so doesn't need handling)
 */
export async function restartPython(version="app") {
    // abort if on browser
    if (!python) {
        return false
    }

    return python.liaison.restart(version).then(
        () => true,
        err => {
            console.error(err)
            return false
        }
    )
}