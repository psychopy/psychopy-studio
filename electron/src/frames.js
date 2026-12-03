import path from "node:path";
import fs from "fs";
import proc from "child_process";
import { BrowserWindow, Menu, shell } from "electron";
import logging from "./tools/logging.js";
import { favicon } from "./resources/index.js";
import { details as svelte } from "./svelte.js";
import { prefs } from "./tools/preferences.js";
import state from "./tools/state.js";


// store window objects against their ID
export var windows = {
  splash: undefined
};
// store menus for each window against the window's ID
export var menus = {
  splash: undefined
}


export async function newWindow(target = null, show = true, fullscreen = false) {
  // create window
  let win = new BrowserWindow({
    title: "PsychoPy",
    icon: favicon,
    width: 1600,
    height: 900,
    show: false,
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.js')
    }
  });
  // setup flash behaviour
  win.requestAttention = () => win.flashFrame(!win.isFocused())
  win.on("focus", evt => win.flashFrame(false))
  // prevent default key behaviour for CMD+R
  win.webContents.on("before-input-event", (evt, input) => {
    if (input.modifiers.includes("meta") && input.key.toLowerCase() === "r") {
      evt.preventDefault()
    }
  })
  // open new windows in browser unless opened by electron
  win.webContents.setWindowOpenHandler(
    ({ url }) => {
      shell.openExternal(url);

      return { action: 'deny' }
    }
  )
  // on mac, we have to setup menu to update on focus (Windows and Linux windows have their own menu)
  if (process.platform === "darwin") {
    win.on("focus", evt => {
      if (menus[win.webContents.id]) {
        Menu.setApplicationMenu(menus[win.webContents.id])
      }
    })
  }
  

  // load target URL
  let url = new URL(`http://${svelte.address.host}:${svelte.address.port}/${target || ''}`);
  logging.log(`Loading ${url}...`)
  win.loadURL(url.toString());
  // store handle against id
  windows[win.webContents.id] = win;
  // create new entry in states
  state.newFrame(
    win.webContents.id,
    url.pathname.split("/")[1]
  )
  // track size and pos of window
  win.on("resize", evt => state.updateFrame(win.webContents.id, { size: win.getSize() }))
  win.on("move", evt => state.updateFrame(win.webContents.id, { pos: win.getPosition() }))
  win.on("maximize", evt => state.updateFrame(win.webContents.id, { maximized: true }))
  win.on("maximize", evt => state.updateFrame(win.webContents.id, { maximized: true }))
  // track when window closes
  win.on("close", evt => state.closeFrame(win.webContents.id))
  // create promise waiting for ready event
  let ready = Promise.withResolvers()
  // show when ready (if requested)
  if (show) {
    // only show once
    let shown = false
    let showWindow = () => {
      if (shown || win.isDestroyed()) {
        return
      }
      shown = true
      logging.log(`Loaded ${url}`)
      win.show();
      // fulscreen if requested
      if (fullscreen) {
        win.maximize();
      }
      // flash until looked at
      win.requestAttention();
      // make sure the splash screen is closed
      if (windows.splash && !windows.splash.isDestroyed()) {
        windows.splash.close()
      }
      // show dev tools if debugging
      if (prefs?.params?.debugMode?.val === "True") {
        win.webContents.openDevTools();
      }
    }
    // show and return ID once ready message is received (has to be sent via electron.windows.emit)
    win.webContents.on("ipc-message", (evt, tag) => {
      if (tag === "ready") {
        showWindow()
        ready.resolve(win.webContents.id)
      }
    })
    // fallback, in case a page never says it's ready
    win.once("ready-to-show", evt => setTimeout(showWindow, 5000))
  } else {
    // if not showing, return ID once ready to show
    win.once("ready-to-show", evt => ready.resolve(win.webContents.id))
  }
  // wait until ready
  return await ready.promise
}


/**
 * Wait for a window to finish loading a file, using the frame details it sends via
 * `electron.state.updateFrame`
 *
 * @param {number|string} id ID of the window to wait for
 * @param {string} file Absolute path of the file to wait for
 * @returns {Promise<void>} Resolves once the file has loaded; rejects if the window finishes
 * loading without the file being open (i.e. loading failed) or the window closes
 */
function waitForFile(id, file) {
  let promise = Promise.withResolvers()
  // has the window started loading this file yet?
  let started = false
  // define function to stop listening and settle the promise
  let finish = (settle, value) => {
    state.events.off("update", onUpdate)
    state.events.off("close", onClose)
    settle(value)
  }
  // define function to check the window's state to see whether it's finished loading
  let check = () => {
    let frame = state.state.frames[id]
    if (!frame) {
      return
    }
    if (frame.files.some(
      item => item && path.resolve(item) === file
    )) {
      if (frame.loading) {
        // file is loading
        started = true
      } else {
        // file is loaded
        finish(promise.resolve)
      }
    } else if (started && !frame.loading) {
      // was loading the file, but has stopped without it being open
      finish(promise.reject, new Error(`Window ${id} failed to load ${file}`))
    }
  }
  // assign check function to window update
  let onUpdate = (updated) => {
    if (String(updated) === String(id)) {
      check()
    }
  }
  state.events.on("update", onUpdate)
  // assign finish function to close event
  let onClose = (closed) => {
    if (String(closed) === String(id)) {
      finish(promise.reject, new Error(`Window ${id} closed before ${file} loaded`))
    }
  }
  state.events.on("close", onClose)
  // check now, in case the file is already loaded
  check()

  return promise.promise
}


/**
 * Navigate to an element of an experiment in Builder, from any window: finds the Builder window
 * with the given file open (or opens one with it if there isn't one), waits for the file to load,
 * then sends a `navigate` message to that window and focuses it
 *
 * @param {string} file Path of the experiment file containing the element
 * @param {string} element Reference to the element, passed as-is to the Builder window's
 * `navigate` listener
 * @returns {Promise<number|string>} ID of the Builder window navigated
 */
export async function navigateTo(file, element) {
  file = path.resolve(file)
  // look for a Builder window which already has this file open (or is loading it)
  let id = Object.keys(state.state.frames).find(
    key => state.state.frames[key].view === "builder" &&
      windows[key] && !windows[key].isDestroyed() &&
      state.state.frames[key].files.some(
        item => item && path.resolve(item) === file
      )
  )
  // if there isn't one, open one with this file
  if (id === undefined) {
    id = await newWindow(`builder?fileOpen=${encodeURIComponent(file)}`)
  }
  // wait for the file to load, so the window's experiment is available
  await waitForFile(id, file)
  // send navigate request and bring window to the front
  windows[id].webContents.send("navigate", element)
  windows[id].focus()

  return id
}


/**
 * Create a menu from template received from the frontend
 * 
 * @param {array} template Same as for Menu.buildFromTemplate, but with a frontend callback ID 
 * rather than a function for `click` attributes
 */
export function setMenu(win, template) {
  function setupCallback(entry) {
    if (entry.click) {
      // click callbacks are supplied from the frontend as an ID
      let id = entry.click;
      // create a function which sends this ID back to the frontend to call a function
      entry.click = evt => {
        win.webContents.send(
          `menu:${id}`, true
        )
      }
    }
    // iterate through submenu items
    if (entry.submenu) {
      for (let subentry of entry.submenu) {
        // recur
        setupCallback(subentry)
      } 
    }
  }

  // setup callbacks for items
  for (let entry of template) {
    setupCallback(entry)
  }
  // create menu from template
  menus[win.webContents.id] = Menu.buildFromTemplate(template)
  // apply to the current window
  if (process.platform === "darwin") {
    // on Mac, menu has to be set for the whole application when the window gains focus, so set now 
    // if window has focus, otherwise will set when window gets focus
    if (win.isFocused()) {
      Menu.setApplicationMenu(menus[win.webContents.id])
    }
  } else {
    win.setMenu(menus[win.webContents.id])
  }
}