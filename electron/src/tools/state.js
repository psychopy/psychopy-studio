import fs from "fs";
import path from "path";
import { EventEmitter } from "node:events";
import { app, ipcMain } from "electron";


// path to JSON file with details of last app load
const lastStateFile = path.join(
    app.getPath("appData"), "psychopy4", "last_app_state.json"
);

// object storing details of current app state
export var state = {
  frames: {},
  profiles: {},
  date: null
}

/**
 * Emits "update" (with the window ID) whenever a frame's details are updated, and "close" (with
 * the window ID) when a frame is closed
 */
export const events = new EventEmitter()

/**
 * Store details of a new frame
 * 
 * @param {number} id Window ID of the new frame
 */
export function newFrame(id, view) {
    state.frames[id] = {
        pos: [null, null],
        size: [null, null],
        maximized: false,
        files: [],
        view: view,
    }
}

/**
 * Remove details of a closed frame
 * 
 * @param {number} id Window ID of the closed frame
 */
export function closeFrame(id, view) {
    delete state.frames[id]
    events.emit("close", id)
}

/**
 * Update the details of a frame
 * 
 * @param {*} id Window ID of the frame whose details to update
 * @param {object} details Object with details to update - non-present attributes won't be updated
 */
export function updateFrame(id, details) {
    Object.assign(
        state.frames[id],
        details
    )
    events.emit("update", id)
}

/**
 * Store the last received value for a set of element profiles, and save to file
 * 
 * @param {string} key Which set of profiles these are (e.g. "components", "loops", "devices")
 * @param {object} value Profiles as received from Python
 */
export function setProfiles(key, value) {
    state.profiles[key] = value
    saveState()
}

/**
 * Get the last received values for each set of element profiles
 * 
 * @returns {object} Object of profiles keyed by set (e.g. "components", "loops", "devices")
 */
export function getProfiles() {
    return state.profiles
}

/**
 * Get the date and time at which the app was last closed
 * 
 * @returns {string|null} Date and time (as an ISO string) at which the app was last closed, or null if not known
 */
export function getLastDate() {
    return lastState.date
}

/**
 * Store the current date and time as when the app was closed
 */
export function saveCloseDate() {
    state.date = new Date().toISOString()
}

/**
 * Save current app state to JSON file, marking the current date and time as when the app was 
 * closed (as the last save of a session is made on close)
 */
export function saveState() {
    saveCloseDate()
    fs.writeFileSync(
        lastStateFile,
        JSON.stringify(state, undefined, 4)
    )
}

// make sure last app load file exists
if (!fs.existsSync(lastStateFile)) {
    saveState()
}

// load last state from file
export var lastState = {
    frames: {},
    profiles: {},
    date: null
};
try {
    Object.assign(
        lastState,
        JSON.parse(
            fs.readFileSync(lastStateFile)
        )
    )
} catch (err) {
    console.error("Failed to load previous app state.", err)
}
// carry over last received profiles, so they're preserved even if not received again this session
Object.assign(state.profiles, lastState.profiles)


export const handlers = {
    updateFrame: ipcMain.handle("electron.state.updateFrame", (evt, details) => updateFrame(evt.sender.id, details)),
    setProfiles: ipcMain.handle("electron.state.setProfiles", (evt, key, value) => setProfiles(key, value)),
    // synchronous so that profiles are available as soon as a window loads
    getProfiles: ipcMain.on("electron.state.getProfiles", (evt) => { evt.returnValue = getProfiles() }),
    // synchronous so that the date is available as soon as a window loads
    getLastDate: ipcMain.on("electron.state.getLastDate", (evt) => { evt.returnValue = getLastDate() }),
}


export default {
    state: state,
    events: events,
    newFrame: newFrame,
    updateFrame: updateFrame,
    closeFrame: closeFrame,
    setProfiles: setProfiles,
    getProfiles: getProfiles,
    getLastDate: getLastDate,
    saveCloseDate: saveCloseDate,
    saveState: saveState
}