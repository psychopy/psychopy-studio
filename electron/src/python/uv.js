import { app } from 'electron';
import { platform , arch } from "process";
import path from "path";
import fs from "fs";
import semver from "semver";
import { execSync, execTracked, output, resolvePackageVersion } from "./utils.js";
import { downloadFolder } from "../files.js";
import { appVersion } from "../tools/version.js";


export class UV {
    // folder in which to store executables and environments
    folder

    // will resolve when a folder has been specified
    folderSpecified = Promise.withResolvers();

    // defines the version of UV to install
    version = "0.12.12"

    // promise for an install in progress, if any
    /** @type {Promise<void>|null} */
    installing = null

    // promise for the last executable creation queued for each folder, if any
    /** @type {Object<string, Promise<string|undefined>>} */
    making = {}

    /**
     * Choose a folder for the given directory option according to the current OS.
     * 
     * @param {'user'|'global'|'admin'} option Named directory option, one of @enum {string} [
     *  @value 'user' A writable user-specific folder
     *  @value 'global' A writable folder which is common to all users
     * ]
     */
    findDirectory(option) {
        if (option === "user") {
            // use electron-defined app data folder
            return path.join(
                app.getPath("appData"), "psychopy4"
            )
        } else if (option === "global") {
            if (platform === "win32") {
                // on Windows, use ProgramData
                return path.join(
                    process.env.ALLUSERSPROFILE, "psychopy4"
                )
            } else if (platform === "darwin") {
                // on Mac, use global application support
                return "/Library/Application Support/psychopy4"
            } else if (platform === "linux") {
                // on Linux, use library folder
                return "/var/lib/psychopy4"
            }
        } else {
            throw new Error(
                "UV directory must be one of 'user', 'global'"
            )
        }
    }

    /**
     * Set install directory to one of the allowed options.
     * 
     * @param {'user'|'global'|'admin'} option Named directory option, one of @enum {string} [
     *  @value 'user' A writable user-specific folder
     *  @value 'global' A writable folder which is common to all users
     * ]
     */
    setDirectory(option) {
        // set folder
        this.folder = this.findDirectory(option)
        // mark folder as specified
        this.folderSpecified.resolve()
    }

    /**
     * Information about the current system
     */
    get systemInfo() {
        return {
            platform: platform,
            arch: arch
        }
    }

    /**
     * Subfolder for Python environments
     */
    get pyFolder() {
        return path.join(
            this.folder, ".python"
        )
    }

    /**
     * Subfolder for the UV executables
     */
    get uvFolder() {
        return path.join(
            this.folder, ".uv"
        )
    }

    /**
     * Path to the uv executable
     */
    get executable() {
        return path.join(
            this.uvFolder, "uv" + (platform === "win32" ? ".exe" : "")
        )
    }

    /**
     * @returns {boolean} `true` if uv executables exist, `false` if they don't
     */
    async exists() {
        // wait until folder has been specified
        await this.folderSpecified.promise

        return fs.globSync("uv*", {cwd: this.uvFolder}).length
    }

    /**
     * Setup uv; will install if not already installed
     */
    async setup() {
        // wait until folder has been specified
        await this.folderSpecified.promise
        // make sure folders exist
        for (let folder of [this.uvFolder, this.pyFolder]) {
            if (!fs.existsSync(folder)) {
                fs.mkdirSync(folder, {
                    recursive: true
                })
            }
        }
        // make sure executables exist
        if (!(await this.exists())) {
            await this.install()
        }
    }

    /**
     * Check whether UV needs updating
     */
    async needsUpdate() {
        // if not installed, then it does need an update
        if (!(await this.exists())) {
            return true
        }
        // get current version
        let installed = this.execSync(["self", "version"])
        // check if it's the same one indicated by Studio
        return !installed.includes(this.version)
    }

    /**
     * Install the uv executables. If an install is already in progress, waits for that one rather
     * than starting another (concurrent installs share a download path, so would corrupt each other)
     *
     * @returns {Promise<void>} Resolves when the install has finished
     */
    install() {
        // start an install if there isn't one already running
        this.installing ??= this.doInstall().finally(() => {
            this.installing = null
        })
        return this.installing
    }

    /**
     * Download and extract the uv executables - use `install()` instead of calling this directly
     */
    async doInstall() {
        // wait until folder has been specified
        await this.folderSpecified.promise
        // make sure folders exist
        for (let folder of [this.uvFolder, this.pyFolder]) {
            if (!fs.existsSync(folder)) {
                fs.mkdirSync(folder, {
                    recursive: true
                })
            }
        }
        // map installers to system architectures 
        let installers = {
            win32: {
                x64: "uv-x86_64-pc-windows-msvc.zip",
                arm64: "uv-aarch64-pc-windows-msvc.zip",
            },
            darwin: {
                x64: "uv-x86_64-apple-darwin.tar.gz",
                arm64: "uv-aarch64-apple-darwin.tar.gz"
            },
            linux: {
                x64: "uv-x86_64-unknown-linux-gnu.tar.gz",
                arm64: "uv-aarch64-unknown-linux-gnu.tar.gz",
            }
        }
        // Linux requires some further distinctions
        if (platform === "linux") {
            // use different installers for MUSL linux
            if (!process.report.getReport().header?.glibcVersionRuntime) {
                installers.linux = {
                    x64: "uv-x86_64-unknown-linux-musl.tar.gz",
                    arm64: "uv-aarch64-unknown-linux-musl.tar.gz",
                }
            }
        }
        // get relevant executable
        let installer = installers[platform]?.[arch]
        // error if there isn't one
        if (!installer) {
            throw new Error(`UV is not available for this system (${platform}, ${arch})`)
        }
        this.output(`Downloading UV for ${platform} (${arch})...`)
        try {
            await downloadFolder(
                `https://github.com/astral-sh/uv/releases/download/${this.version}/${installer}`,
                path.dirname(this.uvFolder),
                path.basename(this.uvFolder),
                true
            )
            this.output(`Finished installing UV.`)
        } catch (err) {
            // log the failure, then pass it on
            this.output(`Failed to install UV: ${err?.message || err?.error || err}`)
            throw err
        }
    }

    /**
     * Get known Python environments
     */
    async getEnvironments() {
        let output = []
        // wait until folder has been specified
        await this.folderSpecified.promise
        // if there's no folder, there's no subfolders
        if (!fs.existsSync(this.pyFolder)) {
            return output
        }
        // iterate through subfolders in the python folder
        for (let subfolder of fs.readdirSync(this.pyFolder)) {
            // look for an executable in this folder
            let executable = await this.findPython(subfolder)
            // skip this folder if it doesn't have one
            if (!executable) {
                continue
            }
            // get Python version
            let pyVersion = execSync(undefined, `"${executable}"`, ["--version"]).match(/Python (\d+\.\d+)/)[1]
            // store
            output.push({
                name: subfolder,
                executable: executable,
                psychopyVersion: subfolder,
                pythonVersion: pyVersion,
                isApp: subfolder === appVersion || subfolder === semver.coerce(appVersion)?.version
            })
            
        }
        
        return output
    }
    
    /**
     * Find the Python executable for the given PsychoPy version
     * 
     * @param {string} psychopyVersion PsychoPy version to look for
     * @returns {Promise<string|undefined>} Path to the found executable, or undefined if there is none
     */
    async findPython(psychopyVersion=appVersion) {
        // resolve asterisks
        psychopyVersion = await resolvePackageVersion(psychopyVersion, "psychopy")
        // get specific folder for this version
        let folder = path.join(
            this.pyFolder, psychopyVersion
        )
        // try using UV to search for a Python executable
        try {
            return this.execSync(["python", "find", `"${folder}"`])
        } catch (err) {
            // a block from Windows Smart App Control can be dealt with
            if (platform === "win32" && err.stderr?.toString().match(/\(os error (4551|4556)\)/)) {
                // log that Python was blocked
                this.output(
                    "Launching Python was blocked by Windows Smart App Control. Reinstalling Python and trying again."
                )
                // reinstall Python
                await this.execTracked(["python", "install", "--force", "--reinstall"])
                // try finding again
                try {
                    return this.execSync(["python", "find", `"${folder}"`])
                } catch {
                    // if we still can't find anything, it's probably genuinely not there
                    return
                }
            }
            // anything else, assume it means Python isn't there
            return
        }
    }

    /**
     * Create a Python executable for the given PsychoPy version (without any packages yet). Calls
     * for the same version are queued, so that two callers (e.g. different windows) never clear
     * the same folder at once.
     *
     * @param {string} psychopyVersion Target PsychoPy version
     * @param {string} pythonVersion Python version to use for the executable
     * @param {boolean} force Set as `true` to recreate the executable even if one already exists;
     * otherwise, an existing executable (e.g. one made by a call queued before this one) is used
     * @returns {Promise<string|undefined>} Path to the executable
     */
    async makeExecutable(psychopyVersion=appVersion, pythonVersion="3.10", force=false) {
        // wait until folder has been specified
        await this.folderSpecified.promise
        // resolve asterisks
        psychopyVersion = await resolvePackageVersion(psychopyVersion, "psychopy")
        // get specific folder for this version
        let folder = path.join(
            this.pyFolder, psychopyVersion
        )
        // queue behind anything already being made in this folder (whether or not it succeeded)
        let previous = this.making[folder] || Promise.resolve()
        let promise = previous.catch(() => {}).then(async () => {
            // unless forcing, use an existing executable rather than clearing it
            if (!force) {
                let existing = await this.findPython(psychopyVersion)
                if (existing) {
                    return existing
                }
            }
            return this.doMakeExecutable(psychopyVersion, pythonVersion, folder)
        })
        this.making[folder] = promise
        // forget it once done (unless something else has been queued behind it)
        promise.finally(() => {
            if (this.making[folder] === promise) {
                delete this.making[folder]
            }
        }).catch(() => {})

        return promise
    }

    /**
     * Do the actual creation for `makeExecutable`, which makes sure it's not done twice at once
     *
     * @param {string} psychopyVersion Target PsychoPy version, with any asterisks resolved
     * @param {string} pythonVersion Python version to use for the executable
     * @param {string} folder Folder to create the executable in
     * @returns {Promise<string|undefined>} Path to the created executable
     */
    async doMakeExecutable(psychopyVersion, pythonVersion, folder) {
        // make sure folder exists
        if (!fs.existsSync(folder)) {
            fs.mkdirSync(folder, {
                recursive: true
            })
        }
        // create venv
        try {
            await this.execTracked([
                "venv", folder, "--python", pythonVersion, "--clear"
            ])
        } catch (err) {
            // on Mac, we might need to install Rosetta first
            if (
                err.code === 86 
                && platform === "darwin" 
                && arch === "arm64"
            ) {
                // install Rosetta
                await execTracked(
                    "UV", 
                    "/usr/sbin/softwareupdate", 
                    ["--install-rosetta", "--agree-to-license"]
                )
                // make venv again - this time with Rosetta
                await this.execTracked([
                    "venv", folder, "--python", pythonVersion, "--clear", "--no-config"
                ])
            } else {
                throw err
            }
        }
        // return its path
        return this.findPython(psychopyVersion)
    }

    /**
     * Execute a uv command synchronously
     * 
     * @param {array<string>} args Arguments to execute
     * @param {int} timeout Time (ms) after which to give up
     * @param {string} tag Tag to send output to (use undefined to not emit an event)
     * @param {boolean} silent Set true to prevent UV output from going to stdout
     */
    execSync(args, timeout=undefined, tag="uv", silent=false) {
        return execSync(tag, `"${this.executable}"`, args, timeout, silent)
    }

    /**
     * Execute a uv command asynchronously, sending output to the front end
     * 
     * @param {array<string>} args Arguments to execute
     * @param {int} timeout Time (ms) after which to give up
     * @param {string} tag Tag to send output to (use undefined to not emit an event)
     * @param {object} env Extra environment variables to set for the child process
     */
    async execTracked(args, timeout=undefined, tag="uv", env={}) {
        return execTracked(tag, this.executable, args, timeout, env)
    }

    /**
     * Send output to the front end, tagged as coming from UV
     * 
     * @param {string|Buffer} message Message to send, can be either bytes or a string
     */
    output(message) {
        output("uv", message)
    }
}

// uv really only needs one instance, so create it here
export const uv = new UV()
