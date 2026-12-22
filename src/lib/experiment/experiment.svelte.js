import { devices } from "$lib/globals.svelte";
import { python, electron } from "$lib/globals.svelte";
import path from "path-browserify";
import { parsePath } from "$lib/utils/files";
import xmlFormat from 'xml-formatter';
import { Routine, StandaloneRoutine } from "./routine.svelte";
import { Component } from "./component.svelte";
import { Flow, LoopInitiator } from "./flow.svelte";
import { setupPython } from "$lib/python";
import { profiles } from "./profiles.svelte";


export class AlertsManager {
    
    all = $state([])
    pending = []
    // while listening for alerts (i.e. busy), this will contain the unlisten function
    unlisten = undefined
    // if a request comes in while busy, this will become true
    queue = false

    /**
     * Handles alerts for a given experiment
     * 
     * @param {Experiment} exp Experiment to generate alerts from
     */
    constructor(exp) {
        // store reference to experiment
        this.exp = exp
    }
    /**
     * Start listening for alerts
     * 
     * @param {array<number>} ignore Alert codes to ignore
     * 
     * @returns {function} Function to stop listening
     */
    listen(ignore=[]) {
        return python.liaison.listen("alert", 
            (evt, message) => {
                // only continue if message matches this experiment
                if (!this.exp?.file.file || message.message.file !== this.exp?.file?.file) return
                // ignore codes we've been asked to ignore
                if (ignore.includes(message.message.code)) return
                // avoid duplicates
                if (this.pending.some(
                    item => (
                        // same code
                        item.code === message.message.code
                        // same experiment
                        && item.file === message.message.file
                        // same element
                        && item.name === message.message.name
                    )
                )) return
                // store alert
                this.pending.push(message.message);
            }
        )
    }

    /**
     * Generate a new set of alerts
     */
    update() {
        // compile scripts to generate new alerts
        if (!this.unlisten) {
            // start listening (also indicates busy)
            this.unlisten = this.listen([
                // ignore "not implemented online" error - they may not be running online
                4340
            ])
            // compile experiments then mark done
            this.compile().then(
                () => {
                    // stop listening
                    this.unlisten()
                    // clear unlistener (indicates not busy)
                    delete this.unlisten
                }
            )
        } else {
            // if still listening from last time, queue
            this.queue = true
        }
    }

    /**
     * Dry run compiling scripts to generate alerts
     */
    async compile() {
        // start a fresh list for this pass
        this.pending = []
        // write scripts
        await this.exp.writeScript("PsychoPy", true).catch(err => {})
        await this.exp.writeScript("PsychoJS", true).catch(err => {})
        // await a ping to make sure any pending messages have arrived
        await python.liaison.ping(this.exp.useVersion).catch(err => {})
        // apply any alerts
        this.all = this.pending
        // if another request came in while doing this, do it again
        if (this.queue) {
            this.queue = false
            await this.compile()
        }
    }

    filterFor(element) {
        return this.all.filter(
            item => (
                // element matches
                item.name === element.name
            )
        )
    }
}

export class Experiment {

    version = "2026.1.0"

    /** @type {Array<Routine|StandaloneRoutine>} All Routines in this experiment (whether or not they're in the flow) */
    routines = $state([])
    /** @type {boolean} Are all Routines in this experiment valid? */
    valid = $derived(
        this.routines.every(
            routine => routine.valid
        )
    )
    /** @type {Map} Map of every element in this experiment (settings, Routines, Routine settings, Components and Loops) by id */
    elements = $derived.by(() => {
        let output = new Map()
        // function to add an element
        let add = element => {
            if (element?.id) {
                output.set(element.id, element)
            }
        }
        // add experiment settings
        add(this.settings)
        // add Routines, along with their settings and Components
        for (let rt of this.routines) {
            add(rt)
            if (rt instanceof Routine) {
                add(rt.settings)
                rt.components.forEach(add)
            }
        }
        // add Loops
        this.flow.loops.forEach(add)

        return output
    })

    /**
     * Get an element of this experiment from its id
     * 
     * @param {string} id ID of the element to get
     * @returns {Routine|StandaloneRoutine|Component|LoopInitiator|undefined}
     */
    elementById(id) {
        return this.elements.get(id)
    }

    /**
     * Get an element of this experiment from its name (for references from outside, e.g. alerts 
     * or other windows - within this window, use ids)
     * 
     * @param {string} name Name of the element to find
     * @returns {Routine|StandaloneRoutine|Component|LoopInitiator|undefined}
     */
    elementByName(name) {
        return this.elements.values().find(
            element => (
                element.tag === "RoutineSettingsComponent" ? element.name + ".settings" : element.name
            ) === name
        )
    }
    /** experiment settings, undefined until profiles are available (see `ready`) */
    settings = $state.raw(undefined)
    file = $state(undefined)
    /** file currently being loaded into this experiment (if any) */
    loading = $state.raw(undefined)
    running = $state.raw(undefined)

    /** keep track of any prompts which have already been prompted for this experiment */
    prompts = {
        keyboardAccess: false
    }

    /** store past and future states for this experiment */
    history = $state({
        past: [],
        future: [],
        update: (msg) => {
            // store experiment state
            this.history.past.push(
                {
                    msg: msg,
                    state: this.toJSON()
                }
            )
            // limit to 16 items to save memory
            while (this.history.past.length >= 16) {
                delete this.history.past[0]
                this.history.past = this.history.past.slice(1);
            }
            // clear future
            this.history.future = []
            // update alerts
            this.alerts.update()
        },
        clear: () => {
            // clear arrays for past and future
            this.history.past = []
            this.history.future = []
        },
        undo: () => {
            // do nothing if we have no past
            if (!this.history.past) {
                return
            }
            // get last state
            let last = this.history.past.pop()
            // store present as future
            this.history.future.unshift({
                msg: last.msg, 
                state: this.toJSON()
            })
            // restore last state
            this.fromJSON(
                last.state
            )
        },
        redo: () => {
            // do nothin if we have no future
            if (!this.history.future) {
                return
            }
            // get next state
            let next = this.history.future.shift()
            // add current state to past
            this.history.past.push({
                msg: next.msg,
                state: this.toJSON()
            })
            // restore next state
            this.fromJSON(
                next.state
            )
        }
    })

    /** Stores all names used in this experiment */
    namespace = $derived.by(() => {
        // start with none
        let names = {}
        // define function to handle collisions
        function addName(param) {
            // take snapshot of value to get key
            let key = $state.snapshot(param.val)

            if (key in names) {
                // if already present, append to entry
                names[key] = [names[key], param]
            } else {
                // if not present, add as normal
                names[key] = param
            }
        }
        // iterate through all Routines
        for (let rt of this.routines) {
            // for a Routine, iterate through Components
            if (rt instanceof Routine) {
                for (let comp of rt.components) {
                    // add Component name and param
                    addName(comp.params['name'])
                }
                // add Routine name and param
                addName(rt.settings.params['name'])
            } else {
                // add Routine name and param
                addName(rt.params['name'])
            }
        }
        // iterate through all loops
        for (let loop of Object.values(this.flow.loops)) {
            // add Loop name
            addName(loop.params['name'])
        }
        // iterate through all devices
        for (let device of Object.values(devices)) {
            addName(device.params['name'])
        }
        
        return names
    })

    /**
     * If the given name conflicts with this experiment's namespace, transform it until it doesn't
     */
    resolveNameConflict(name) {
        // return as is if already valid
        if (!Object.keys(this.namespace).includes(name)) {
            return name
        }
        // choose where to start numbering
        let index = 1;
        if (String(name).match(/\d+$/)) {
            // if it already ends with a number, get the number
            index = parseInt(
                String(name).match(/\d+$/)[0]
            );
            // remove it from the name
            name = String(name).replace(/\d+$/, "")
        }
        // iterate index until name is unique
        while (Object.keys(this.namespace).includes(`${name}${index}`)) {
            index += 1
        }

        return `${name}${index}`
    }

    /**
     *
     * @param {String} filename Name of the experiment file
     */
    constructor(filename) {
        // create attributes
        this.flow = new Flow(this);
        // setup alerts
        this.alerts = new AlertsManager(this);
        // starting defaults
        this.reset()
        // set filename
        if (filename) {
            this.file = parsePath(filename);
        }
        // start waiting for profiles
        this.ready
    }

    /**
     * promise from the attempt which successfully initialised this experiment (if any); not
     * reactive, so that marking as initialised doesn't create a new (and so pending) promise
     */
    initialised = undefined
    /**
     * Resolves once profiles are available and settings have been created (until then, follows
     * any retries if getting profiles fails)
     */
    ready = $derived.by(() => {
        // once initialised, stay ready (even if profiles are reloaded later)
        if (this.initialised) {
            return this.initialised
        }
        // wait for all profiles needed to create an Experiment
        let promise = Promise.all([
            profiles.components.pending.promise,
            profiles.loops.pending.promise,
            profiles.devices.pending.promise
        ]).then(() => {
            // if another attempt has already initialised this experiment, don't recreate settings
            if (this.initialised) {
                return
            }
            this.settings = new Component("SettingsComponent")
            this.settings.exp = this
            // add a default Routine, if nothing has been added in the meantime
            if (!this.routines.length) {
                this.addDefaultRoutine()
            }
            // mark as initialised, so later profile reloads don't recreate settings
            this.initialised = promise
        })
        // silence errors getting profiles (they're already logged elsewhere)
        promise.catch(err => {})

        return promise
    })

    /**
     * Add a blank Routine called "trial" to this Experiment and its flow (requires profiles to 
     * be available)
     */
    addDefaultRoutine() {
        let routine = new Routine();
        routine.exp = this;
        routine.settings.params['name'].val = "trial";
        this.routines.push(routine)
        this.flow.flat.push(routine)
    }

    /**
     * Add a Routine to this experiment. Handles namespace conflicts and assigning parentage.
     * 
     * @param {Routine|StandaloneRoutine} routine Routine to add
     */
    addRoutine(routine) {
        // assign parentage
        routine.exp = this
        // handle namespace conflicts
        if (routine.settings) {
            routine.settings.params['name'].val = this.resolveNameConflict(routine.name)
        } else if (routine.params) {
            routine.params['name'].val = this.resolveNameConflict(routine.name)
        }
        // for each Component...
        if (routine.components) {
            for (let comp of routine.components) {
                // assign parentage
                comp.exp = this
                // handle namespace conflicts
                comp.params['name'].val = this.resolveNameConflict(comp.name)
            }
        }
        // add Routine
        this.routines.push(routine)
    }

    /**
     * Remove a Routine from this experiment (and so from the flow).
     * 
     * @param {Routine|StandaloneRoutine} routine Routine to remove
     */
    removeRoutine(routine) {
        // remove from Routines
        let index = this.routines.indexOf(routine)
        if (index >= 0) {
            this.routines.splice(index, 1)
        }
        // remove from flow
        for (let i = this.flow.flat.length - 1; i >= 0; i--) {
            if (this.flow.flat[i] === routine) {
                this.flow.removeElement(i)
            }
        }
    }

    /** 
     * Get a path relative to this experiment's root folder 
     */
    relativePath(value) {
        if (this.file?.parent && !path.isAbsolute(value)) {
            return path.join(this.file?.parent, value) 
        } else {
            return value
        }
    }

    /**
     * Reset this Experiment as if from new
     */
    reset(keepHistory=false, defaultRoutine=true) {
        // clear file
        this.file = {
            file: undefined,
            parent: undefined,
            name: "untitled.psyexp",
            stem: "untitled",
            ext: ".psyexp"
        }
        // mark all prompts as unasked
        for (let key in this.prompts) {
            this.prompts[key] = false
        }
        // set to current version
        this.version = "2026.1.0"
        // clear history
        if (!keepHistory) {
            this.history.clear()
        }
        // reset settings (if they've been created yet)
        this.settings?.reset()
        // remove all routines
        this.routines.length = 0
        // clear the flow
        this.flow.clear()
        // add a default routine (if profiles are available, otherwise it's added once they are)
        if (defaultRoutine && this.settings) {
            this.addDefaultRoutine()
        }
    }

    /**
     * Search this experiment for a particular phrase
     */
    search(searchTerm, useRegex=false, caseSensitive=false) {
        let results = []
        // abort if search term is blank
        if (searchTerm === "") {
            return results;
        }
        // search all routines
        for (let routine of this.routines) {
            results.push(
                ...routine.search(searchTerm, useRegex, caseSensitive)
            )
        }
        // search all loops
        for (let element of Object.values(this.flow.flat)) {
            if (element instanceof LoopInitiator) {
                results.push(
                    ...element.search(searchTerm, useRegex, caseSensitive)
                )
            }
        }
        // search settings
        results.push(
            ...(this.settings?.search() || [])
        )

        return results
    }

    async needsKeyboardAccess() {
        // wait for settings, if not yet available
        if (!this.settings) {
            await this.ready
        }
        // we always need this for ioHub or ptb
        if (
            this.settings.params['useLegacyKeyboard']?.val 
            && ["ioHub", "PsychToolbox"].includes(this.settings.params['keyboardBackend']?.val)
        ) {
            return true
        }
        // get all Components
        let comps = this.routines.filter(
            rt => rt instanceof Routine
        ).reduce(
            (acc, rt) => {
                acc.push(...rt.components)
                return acc
            },
            []
        )
        // do any keyboards need keypresses outside PsychoPy
        if (comps.some(
            comp => comp.tag === "KeyboardComponent" && !comp.params['muteOutsidePsychopy']?.val
        )) {
            return true
        }
        // if the gil is enabled, we always need keyboard permission
        if (python && await python.venv.hasGIL(this.useVersion)) {
            return true
        }

        return false
    }

    pilotMode = $derived(![true, "true", "True", 1, "1"].includes(this.settings?.params['runMode']?.val))

    getPilotMode() {
        return this.settings.params['runMode'].val
    }

    setPilotMode(value) {
        // convert to integer for inter-language compatibility
        if ([true, false].includes(value)) {
            value = value ? 0 : 1
        }
        // set param val
        this.settings.params['runMode'].val = value
    }

    useVersion = $derived(
        this.settings?.params['Use version'].val || "app"
    )

    /**
     * List of all Static Components in this Experiment
     */
    updateTargets = $derived.by(() => {
        let targets = [];
        // iterate through Routines
        for (let rt of this.routines) {
            targets.push(
                ...rt.updateTargets
            )
        }

        return targets
    })

    /**
     * Get this Experiment as a JSON string.
     */
    toJSON() {
        // create node
        let node = {
            filename: this.file.file,
            version: this.version,
            settings: this.settings?.toJSON(),
            routines: this.routines.map(routine => routine.toJSON()),
            flow: this.flow.toJSON(),
        };
        
        return node
    }

    /**
     * Populate this Experiment from a JSON object
     * 
     * @param {Object} node JSON object representing this Experiment
     */
    fromJSON(node) {
        // reset experiment
        this.reset(true, false)
        // set basic attributes
        if (node.filename) {
            this.file = parsePath(node.filename);
        }
        this.version = node.version;
        // copy settings (use defaults if snapshot has no settings)
        if (node.settings) {
            this.settings.fromJSON(node.settings);
        }
        // add each routine from JSON
        for (let profile of Object.values(node.routines)) {
            // make a new routine
            let rt
            if (profile.tag === "Routine") {
                rt = new Routine();
            } else {
                rt = new StandaloneRoutine(profile.tag);
            }
            rt.exp = this;
            // populate it from JSON
            rt.fromJSON(profile)
            // append it
            this.routines.push(rt)
        }
        // populate flow from JSON
        this.flow.fromJSON(node.flow)
    }

    /**
     * Populate this Experiment from an XML element
     * 
     * @param {Element} node XML element to create the Experiment from
     */
    fromXML(node) {
        // if given a string, parse it as XML
        if (typeof node === "string") {
            let document = new DOMParser().parseFromString(node, "application/xml");
            node = document.getElementsByTagName("PsychoPy2experiment")[0];
        }
        // reset experiment
        this.reset(true, false)
        // get version
        this.version = node.getAttribute("version");
        // get settings
        this.settings.fromXML(
            node.getElementsByTagName("Settings")[0]
        );
        // get routines
        let routinesNode = node.getElementsByTagName("Routines")[0];
        for (let routineNode of routinesNode.childNodes) {
            // skip blank nodes
            if (routineNode instanceof Text) {
                continue
            }
            // parse node
            let routine;
            if (routineNode.nodeName === "Routine") {
                routine = new Routine(); 
            } else {
                routine = new StandaloneRoutine(routineNode.nodeName);
            }
            routine.exp = this;
            routine.fromXML(routineNode);
            // make sure name matches node name (in case experiment was made before Routine Settings existed)
            if (routine.settings) {
                routine.settings.params['name'].val = routineNode.getAttribute("name")
            }
            // parse and append node
            this.routines.push(routine)
        }
        // get flow
        this.flow.fromXML(
            node.getElementsByTagName("Flow")[0]
        );
    }

    /**
     * Get this experiment as an XML element
     */
    toXML() {
        // create document
        let doc = document.implementation.createDocument(null, "xml");
        let main = doc.createElement("PsychoPy2experiment");
        main.setAttribute("encoding", "utf-8");
        main.setAttribute("version", this.version);
        // create settings node
        let settingsNode = this.settings.toXML();
        settingsNode.removeAttribute("name");
        settingsNode.removeAttribute("plugin");
        main.appendChild(settingsNode);
        // create routines node
        let routinesNode = doc.createElement("Routines");
        for (let routine of this.routines) {
            // get xml of each routine
            routinesNode.appendChild(
                routine.toXML()
            )
        }
        main.appendChild(routinesNode)
        // create flow node
        let flowNode = this.flow.toXML()
        main.appendChild(flowNode)

        return main
    }

    async fromFile(file) {
        // parse to object if needed
        if (typeof file === "string") {
            file = parsePath(file)
        }
        // mark as loading
        this.loading = file
        try {
            // read text content from file
            let content
            if (electron) {
                content = await electron.files.load(file.file)
            } else {
                // without electron, file needs to have a handle (from a UI interaction)
                content = await file.handle.text()
            }
            // wait for settings
            await this.ready
            // load from content
            this.fromXML(content)
            // store file
            this.file = file
        } finally {
            // mark as no longer loading
            this.loading = undefined
        }
        // update alerts
        this.alerts.update()
    }

    async toFile(file) {
        // wait for settings
        await this.ready
        // get experiment as xml
        let node = this.toXML()
        // convert to an xml string
        let ser = new XMLSerializer()
        let content = ser.serializeToString(node)
        // make human readable
        content = xmlFormat(content)
        // write file
        if (electron) {
            await electron.files.save(
                $state.snapshot(file.file), 
                content
            )
        } else {
            // get file writable from handle
            file.writable = await file.handle.createWritable();
            // write to file
            file.writable.seek(0);
            file.writable.write(content);
            file.writable.close();
        }
        // if indicated in exp settings, export JS
        if (this.settings.params['exportHTML'].val === "on Save") {
            this.writeScript("PsychoJS")
        }
    }

    /**
     * Write this experiment to a Python or JS script
     * 
     * @param {"PsychoPy"|"PsychoJS"} target Target library to write to 
     * @param {boolean} dryrun Prevent this function from saving any files
     * @returns 
     */
    async writeScript(target="PsychoPy", dryrun=false) {
        if (!python) {
            console.error("Script writing is not available in browser.")
            return
        }
        // error if there's no psyexp
        if (!dryrun && !this.file.file) {
            console.error("Can only compile to Python as a dryrun on an experiment with no psyexp file attached")
            return
        }
        // save to file
        if (!dryrun) {
            await this.toFile(this.file)
        }
        // construct output path
        let targetFile = path.join(
            this.file.parent,
            this.file.stem + (target === "PsychoJS" ? ".js" : ".py")
        )
        // make sure relevant Python version is setup
        if (this.useVersion !== "app") {
            await setupPython(this.useVersion)
        }
        // reload devices.json if necessary
        await python.liaison.send(this.useVersion, {
            command: "try",
            args: ["prefs.setDevicesFile", path.join(
                await electron.paths.user(), "devices.json"
            )]
        }).catch(
            err => console.error([`Failed to set devices file`, err])
        )
        // create experiment object via Liaison
        await python.liaison.send(this.useVersion, {
            command: "init",
            args: [
                "currentExperiment",
                "psychopy.experiment:Experiment"
            ]
        }).catch(
            reason => console.error(reason)
        )
        // load from file or string depending on dry run
        if (dryrun) {
            let xml = new XMLSerializer().serializeToString(this.toXML())
            await python.liaison.send(this.useVersion, {
                command: "run",
                args: [
                    "currentExperiment.applyXML",
                    xml,
                    $state.snapshot(this.file.file)
                ]
            }).catch(
                reason => console.error(reason)
            )
        } else {
            await python.liaison.send(this.useVersion, {
                command: "run",
                args: [
                    "currentExperiment.loadFromXML",
                    $state.snapshot(this.file.file)
                ]
            }).catch(
                reason => console.error(reason)
            )
        }
        // clear use version param (as version is handled by studio)
        await python.liaison.send(this.useVersion, {
            command: "init",
            args: [
                "useVersion",
                "currentExperiment.settings.params.__getitem__",
                "Use version",
            ]
        }).catch(
            reason => console.error(reason)
        )
        await python.liaison.send(this.useVersion, {
            command: "run",
            args: [
                "useVersion.__setattr__",
                "val",
                ""
            ]
        }).catch(
            reason => console.error(reason)
        )
        // write script
        let script = await python.liaison.send(this.useVersion, {
            command: "run",
            args: [
                "currentExperiment.writeScript",
            ],
            kwargs: {
                target: target, 
                modular: true,
                expPath: this.file.file
            }
        }).catch(
            reason => console.error(reason)
        )
        // save to python/js file
        if (!dryrun) {
            if (typeof script === "string") {
                await electron.files.save(targetFile, script)
            } else {
                console.error(script)
            }
        }

        return targetFile
    }

    /**
     * Run this experiment in Python.
     * 
     * @param {boolean} compile If true, compile the experiment to Python before running
     */
    async runPython(compile=true) {
        // fail if there's no Python to run in
        if (!python) {
            console.error("Script running is not available in browser.")
            return
        }
        // compile first if requested
        let target
        if (compile) {
            target = await this.writeScript("PsychoPy")
        } else {
            // otherwise, construct output path
            target = path.join(
                this.file.parent,
                this.file.stem + ".py"
            )
        }
        // make sure relevant Python version is setup
        if (this.useVersion) {
            await setupPython(this.useVersion)
        }
        // mark started
        await python.output.stdout.send(
            `--- Started experiment ${this.file.name} ---`
        )
        // run script
        this.running = await python.scripts.run(
            this.useVersion,
            target, 
            ...(this.pilotMode ? ["--pilot"] : []),
            "--prefs-json",
            await electron.paths.prefs()
        )
        // wait for it to finish
        await python.scripts.wait(this.useVersion, this.running)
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

    async stopPython() {
        // do nothing if nothing is running
        if (this.running === undefined) {
            return
        }
        // fail if there's no Python to run in
        if (!python) {
            console.error("Script running is not available in browser.")
            return
        }
        // figure out version
        let version = $state.snapshot(this.settings.params['Use version'].val) || "app"
        // mark finished (before stopping, so runPython knows it was stopped manually)
        let id = this.running
        this.running = undefined
        // request stop from electron
        await python.scripts.stop(version, id)
        await python.output.stdout.send(
            `--- Stopped experiment ${this.file.name} ---`
        )
    }

    /**
     * Run this experiment in JS.
     * 
     * @param {boolean} compile If true, compile the experiment to JS before running
     */
    async runJS(compile=true) {
        // wait for settings
        await this.ready
        // compile first if requested
        let target
        if (compile) {
            target = await this.writeScript("PsychoJS")
        } else {
            // otherwise, construct output path
            target = path.join(
                this.file.parent,
                this.file.stem + ".py"
            )
        }

        if (this.pilotMode) {
            // fail if there's no Python to run server in
            if (!python) {
                console.error("Script running is not available in browser.")
                return
            }
            // get PsychoJS library
            await python.liaison.send("app",
                {
                    command: "run",
                    args: [
                        "psychopy.tools.servertools:getPsychoJS"
                    ],
                    kwargs: {
                        cwd: this.file.parent,
                        useVersion: $state.snapshot(this.settings.params['Use version']?.val)
                    }
                }, 
                100000
            )
            // get window size from settings
            let size = $state.snapshot(this.settings.params['Window size (pixels)']?.val)
            if (typeof size === "string") {
                size = size.match(/\d+/g)?.map(Number)
            }
            let [width, height] = Array.isArray(size) ? size : []
            // start a server
            return await python.psychojs.run(
                $state.snapshot(this.file.parent), 
                {
                    __pilotToken: "local"
                },
                width,
                height,
                this.settings.params['Full-screen window']?.val
            )
        } else {
            // todo: Run in JS on Pavlovia (not pilot)
        }
    }
}
