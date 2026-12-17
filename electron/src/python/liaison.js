import { app } from 'electron';
import { getVenv } from "./venv.js";
import logging from "../tools/logging.js";
import { appVersion } from "../tools/version.js";
import { output, decoder, getSafeAddress } from "./utils.js";
import path from "path";


export class Liaison {
    constructor(venv) {
        // store venv
        this.venv = venv
        // store self in venv
        this.venv.liaison = this
        // populated upon start
        this.address = undefined
        this.constants = undefined
        this.process = undefined
        this.socket = undefined
        // ready markers
        this.started = false
        this.starting = undefined
        // promise for restart in progress, if any
        this.restarting = undefined
        // token for the current start attempt, which `stop` cancels
        this.attempt = undefined
        // interval which pings Liaison to keep the connection alive
        this.pingpong = undefined
        this.open = Liaison.marker()
        this.ready = Liaison.marker()
        // messages awaiting a reply, by message ID
        this.pending = {}
    }

    /**
     * Make a deferred promise which records whether it has settled, so we know whether it's safe to replace
     */
    static marker() {
        let output = Promise.withResolvers()
        output.settled = false
        output.promise.then(
            () => output.settled = true,
            () => output.settled = true
        )

        return output
    }


    /**
     * Start Liaison. If it's already starting/started (e.g. requested by another window), returns the
     * same promise rather than spawning a second Python process.
     */
    start() {
        if (!this.starting) {
            let attempt = { cancelled: false }
            this.attempt = attempt
            this.starting = this._start(attempt).catch(async err => {
                // fully tear down so we can retry clean (unless `stop` already has, in which case a
                // new attempt may have begun since and we mustn't stop that one)
                if (this.attempt === attempt) {
                    await this.stop()
                }
                throw err
            })
        }
        return this.starting
    }

    /**
     * @param {{cancelled: boolean}} attempt Token for this start attempt, which `stop` will cancel
     */
    async _start(attempt) {
        /**
         * Await a step of setup, then bail out if `stop` was called in the meantime - otherwise setup
         * would carry on against whatever socket/markers exist next, and could mark them ready too soon
         *
         * @param {Promise} promise Step to await
         */
        let checkpoint = async promise => {
            let result = await promise
            if (attempt.cancelled) {
                throw new Error("Liaison was stopped while starting")
            }
            return result
        }
        // mark started
        this.started = true
        // get liaison constants
        let constants
        try {
            constants = this.venv.execSync([
                "-m", "liaison.constants"
            ], 10000)
        } catch (err) {
            // a block from Windows Smart App Control can be dealt with
            if (this.venv.isBlocked()) {
                // log that Python was blocked
                logging.log(
                    "Launching Python was blocked by Windows Smart App Control. Recreating Python environment and trying again."
                )
                // recreate the environment
                await checkpoint(this.venv.recreate())
                // try again (if this fails, let it error)
                constants = this.venv.execSync([
                    "-m", "liaison.constants"
                ], 10000)
            } else {
                throw err
            }
        }
        this.constants = JSON.parse(constants)
        // get a safe address
        this.address = await checkpoint(getSafeAddress())
        // log start
        logging.log(`Starting Liaison at ${this.address}`)
        // spawn a python process
        await checkpoint(new Promise((resolve, reject) => {
            this.process = this.venv.spawn(
                [
                    "-m", "liaison.websocket", this.address
                ],
                {
                    // when we receive the Liaison start message, resolve this promise
                    onstdout: evt => {
                        if (decoder.decode(evt) === `${this.constants.START_MARKER}@${this.address}`) {
                            resolve(evt)
                        }
                    },
                    // if Python fails to launch, fail now rather than waiting for the timeout
                    onerror: reject
                },
                // tag output as coming from the app (rather than a script)
                "app"
            )
            // timeout after 1s
            setTimeout(reject, 10000)
        }))
        // create websocket connection
        this.socket = new WebSocket(`ws://${this.address}`);
        // resolve/reject on open/error
        this.socket.onopen = this.open.resolve
        this.socket.onerror = this.open.reject
        // timeout after 1s
        setTimeout(this.open.reject, 1000)
        // wait for websocket open/error
        await checkpoint(this.open.promise)
        // log started
        logging.log("Liaison started")
        // listen for websocket closing
        let socket = this.socket
        this.socket.onclose = evt => {
            logging.error(`Closed websocket on ws://${this.address}`, evt.reason)
            // fail anything still waiting
            if (this.socket === socket) {
                this.rejectPending(`Websocket closed before Liaison replied`)
            }
        }
        // listen for websocket messages
        this.socket.addEventListener("message", evt => {
            // convert data to JSON
            let msg = evt.data;
            if (msg instanceof Buffer) {
                msg = decoder.decode(msg)
            }
            if (typeof msg === "string") {
                try {
                    msg = JSON.parse(msg)
                } catch {}
            }
            // if message includes a tag, send to web contents so listeners can get at it
            if (typeof msg === "object" && "tag" in msg) {
                this.output(msg.tag, msg)
            }
        })
        // start a ping pong to keep the connection alive (clearing any left over from a previous start)
        clearInterval(this.pingpong)
        this.pingpong = setInterval(
            () => this.ping(), 30000
        )

        // setup alerts
        if (await checkpoint(this.send({
            command: "exists",
            args: ["psychopy.alerts.liaison:LiaisonAlertHandler"]
        }, 10000, true))) {
            await checkpoint(this.send({
                command: "init",
                args: ["alerts", "psychopy.alerts.liaison:LiaisonAlertHandler"],
                kwargs: {
                    liaison: "$liaison"
                }
            }, 30000, true))
            await checkpoint(this.send({
                command: "run",
                args: ["psychopy.alerts:addAlertHandler", "$alerts"]
            }, 30000, true).catch(
                err => logging.error(["Failed to add alert handler", err])
            ))
        }

        // setup prefs
        try {
            await checkpoint(this.send({
                command: "register",
                args: ["prefs", "psychopy.preferences:prefs"]
            }, 10000, true).catch(
                err => logging.error([`Failed to load prefs`, err])
            ))
            // point to devices json
            await checkpoint(this.send({
                command: "try",
                args: ["prefs.setDevicesFile", path.join(
                    app.getPath("appData"), "psychopy4", "devices.json"
                )]
            }, undefined, true).catch(
                err => logging.error([`Failed to set devices file`, err])
            ))
            // set prefs from JSON
            await checkpoint(this.send({
                command: "try",
                args: ["prefs.fromJSON", path.join(
                    app.getPath("appData"), "psychopy4", "preferences.json"
                )]
            }, undefined, true).catch(
                err => logging.error([`Failed to load preferences`, err])
            ))
        } catch (err) {
            // don't swallow being stopped mid-start
            if (attempt.cancelled) {
                throw err
            }
            // todo: this fails on <2026.0, how can we get prefs otherwise?
            err => logging.error(`Failed to setup preferences`, err)
        }

        // activate plugins
        if (await checkpoint(this.send({
            command: "exists",
            args: ["psychopy.plugins:activatePlugins"]
        }, 10000, true))) {
            await checkpoint(this.send({
                command: "run",
                args: ["psychopy.plugins:activatePlugins"]
            }, undefined, true).catch(
                err => logging.error(["Failed to activate plugins", err])
            ))
        }

        // mark ready
        this.ready.resolve()
    }

    async stop() {
        // cancel any start in progress, so it doesn't carry on setting up after we've stopped
        if (this.attempt) {
            this.attempt.cancelled = true
            this.attempt = undefined
        }
        // stop pinging
        clearInterval(this.pingpong)
        this.pingpong = undefined
        // kill Python process
        if (this.process) {
            await this.process.kill()
            this.process = undefined
        }
        // kill websocket
        if (this.socket) {
            this.socket.close()
            this.socket = undefined
        }
        // reset ready markers, but only replace settled ones - anything awaiting an unsettled one
        // (e.g. a `python.liaison.ready` invoke) would otherwise be orphaned and never get a reply
        this.started = false
        this.starting = undefined
        if (this.open.settled) {
            this.open = Liaison.marker()
        }
        if (this.ready.settled) {
            this.ready = Liaison.marker()
        }
        // fail any messages still awaiting a reply
        this.rejectPending(`Liaison was stopped before it replied`)
    }

    /**
     * Stop Liaison and start it again in a new Python process. If it's already restarting (e.g.
     * requested by another window), returns the same promise rather than restarting twice.
     *
     * Sends `liaison:restarting` to all windows once the old process is stopped, then
     * `liaison:restarted` once the new one is ready (or has failed to start, in which case the
     * message includes an `error`).
     */
    restart() {
        if (!this.restarting) {
            this.restarting = this._restart().finally(() => {
                this.restarting = undefined
            })
        }
        return this.restarting
    }

    async _restart() {
        // if still starting, let that finish first so whatever requested it isn't told that it failed
        await this.starting?.catch(() => {})
        // details for windows to identify which Liaison this is
        let details = {
            version: this.venv.psychopyVersion,
            // is this the app's own Liaison? (venvs don't include prerelease details in their version)
            isApp: this.venv.psychopyVersion === (appVersion.match(/\d+\.\d+\.\d+/)?.[0] ?? appVersion)
        }
        // stop the current process
        await this.stop()
        // tell windows only once stopped, so that `ready` is waiting on the new process by the time they ask
        this.output("restarting", details)
        // start a new process
        try {
            await this.start()
        } catch (err) {
            this.output("restarted", {
                ...details,
                // errors can be an Error, a Liaison error message or (if timed out) undefined
                error: err?.message || err?.error?.join?.("\n") || "Timed out waiting for Python to start"
            })
            throw err
        }
        this.output("restarted", details)
    }

    /**
     * Reject all messages which are still awaiting a reply
     *
     * @param {string} reason Error message to reject with
     */
    rejectPending(reason) {
        for (let deferred of Object.values(this.pending)) {
            deferred.reject({
                error: [reason]
            })
        }
    }

    /**
     * Send a message to this Liaison
     * 
     * @param {object} msg Message to send, should be a JSON stringifiable object
     * @param {*} timeout Time after which to give up if Liaison doesn't respond, leave undefined for no limit
     * @param {*} ignoreReady If true, will not wait for setup to complete - this should only be used for messages sent during setup
     * 
     * @returns {Promise} Resolves to the response when Liaison responds, rejects on timeout or error
     */
    async send(msg, timeout=undefined, ignoreReady=false) {
        // wait for liaison to exist before sending messages
        await this.open.promise
        // if not calling during setup, wait for setup to complete
        if (!ignoreReady) {
            await this.ready.promise
        }
        // wait for other messages to finish (without inheriting their failures)
        await Promise.allSettled(
            Object.values(this.pending).map(deferred => deferred.promise)
        )
        // if Liaison was stopped while we waited, there's nothing to send to
        if (!this.socket) {
            throw {
                error: [`Liaison was stopped before message could be sent: ${JSON.stringify(msg, undefined, 4)}`]
            }
        }
        // keep a ref to the socket we're sending on, in case it's replaced before we get a reply
        let socket = this.socket
        // generate random ID
        let msgid = crypto.randomUUID()
        // start timer
        let startTime = performance.now()
        // create promise and store it in Liaison's object of pending messages
        let promise = Promise.withResolvers()
        this.pending[msgid] = promise
        // setup timeout
        let timer
        if (timeout) {
            timer = setTimeout(evt => promise.reject({
                error: [`Message timed out: ${JSON.stringify(msg, undefined, 4)}`],
                evt: evt
            }), timeout)
        }
        // clean up so nothing waits on this message
        let cleanup = () => {
            delete this.pending[msgid]
            clearTimeout(timer)
            socket.removeEventListener("message", lsnr)
        }
        promise.promise.then(cleanup, cleanup)
        // define listener to find reply then remove itself
        let lsnr = evt => {
            // parse reply
            let data
            try {
                data = JSON.parse(evt.data)
            } catch {
                return
            }
            // ignore messages which aren't replies to this one
            if (data?.evt?.id !== msgid) {
                return
            }
            // resolve or reject (listener is removed by cleanup once settled)
            if ("response" in data) {
                // log reply
                logging.log(data.response, `RECEIVED\t${performance.now() - startTime}ms\t${msgid}`, "liaison", false)
                // resolve
                promise.resolve(data.response)
            } else {
                // log error
                logging.log(data.error, `ERROR\t${performance.now() - startTime}ms\t${msgid}`, "liaison", false)
                // reject
                promise.reject(data)
            }
        }
        // listen for reply
        socket.addEventListener("message", lsnr)
        // log message
        logging.log(msg,`SENT\t${msgid}`, "liaison", false)
        // send message with ident
        try {
            socket.send(
              JSON.stringify({
                command: msg,
                id: msgid
              })
            );
        } catch (err) {
            // if sending failed, no reply is coming
            promise.reject({
                error: [`Failed to send message: ${err?.message || err}`]
            })
        }

        return promise.promise
    }

    /**
     * Send a harmless message to the server, can be used to check if it's alive or to wait until 
     * messages have flushed.
     */
    async ping() {
        return this.send(
            { command: "ping" }, 
            30000, 
            true
        ).catch(
            err => logging.error(`Liaison isn't responding (sent a ping and didn't receive a pong within 30s)`)
        )
    }

    output(tag, message) {
        output(`liaison:${tag}`, message)
    }
}


/**
 * Get a Liaison object from its PsychoPy version
 * 
 * @param {string} version Version string to look for 
 * @returns {Liaison}
 */
export async function getLiaison(version) {
    // get venv for this version
    let venv = await getVenv(version)
    // get/make liaison for it
    if (venv.liaison) {
        return venv.liaison
    } else {
        let output = new Liaison(venv)
        return output
    }
}
