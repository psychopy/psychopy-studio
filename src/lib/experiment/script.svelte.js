import { python, electron } from "$lib/globals.svelte";
import { readFile, writeFile, parsePath } from "$lib/utils/files";


export class Script {
    pilotMode = $state.raw(false);
    // file this script is saved to (if any)
    file = $state();
    // text content of this script
    content = $state.raw("");
    #savedContent = $state.raw("");
    hasUnsavedChanges = $derived(this.content !== this.#savedContent);
    #pendingSave = Promise.resolve();
    // these are only relevant if script is open in an editor
    canUndo = $state.raw(false)
    canRedo = $state.raw(false)
    editor = $state.raw()

    constructor(file) {
        this.file = file
    }

    setPilotMode(value) {
        this.pilotMode = value
    }

    /**
     * Run this script in Python.
     * 
     * @param {string } version PsychoPy version of the venv to run this in
     */
    async runPython(version="app") {
        // fail if there's no Python to run in
        if (!python) {
            console.error("Script running is not available in browser.")
            return
        }
        // mark started
        await python.output.stdout.send(
            `--- Started experiment ${this.file.name} ---`
        )
        // run script
        this.running = await python.scripts.run(
            version,
            this.file.file,
            ...(this.pilotMode ? ["--pilot"] : []),
            "--prefs-json",
            await electron.paths.prefs()
        )
        // wait for it to finish
        await python.scripts.wait(version, this.running)
        // if stopped manually, stopPython will have already marked it stopped
        if (this.running === undefined) {
            return
        }
        // mark finished
        this.running = undefined
        await python.output.stdout.send(
            `--- Finished experiment ${this.file.name} ---`
        )
    }

    /**
     * Stop running this script
     * 
     * @param {string } version PsychoPy version of the venv to cancel run in
     */
    async stopPython(version="app") {
        // do nothing if nothing is running
        if (this.running === undefined) {
            return
        }
        // fail if there's no Python to run in
        if (!python) {
            console.error("Script running is not available in browser.")
            return
        }
        // mark finished
        let id = this.running
        this.running = undefined
        // request stop from electron
        await python.scripts.stop(version, id)
        await python.output.stdout.send(
            `--- Stopped experiment ${this.file.name} ---`
        )
    }

    /**
     * Write the current contents of this script to a file
     */
    toFile(file) {
        const content = this.content;
        const save = this.#pendingSave.then(async () => {
            let destination = file ?? this.file;
            if (typeof destination === "string") {
                destination = parsePath(destination);
            }
            await writeFile(destination, content);
            this.file = destination;
            this.#savedContent = content;
        });
        // A rejected write should not block later saves.
        this.#pendingSave = save.catch(() => {});
        return save;
    }

    /**
     * Load the contents of a file to this script
     */
    async fromFile(file) {
        // parse to object if needed
        if (typeof file === "string") {
            file = parsePath(file)
        }
        // load content from file
        this.content = await readFile(file)
        this.#savedContent = this.content
        // store file
        this.file = file
    }

    toJSON() {
        return $state.snapshot({
            pilotMode: this.pilotMode,
            file: this.file,
            content: this.content
        })
    }
}