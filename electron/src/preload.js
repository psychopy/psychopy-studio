const { ipcRenderer, contextBridge, webUtils } = require('electron');


/**
 * Listen on an IPC channel
 *
 * @param {string} channel IPC channel to listen on
 * @param {Function} lsnr Function to call when a message is received
 * @returns {Function} Function which removes this listener (the listener can't be removed by
 * passing it back in, as functions are re-wrapped each time they cross the context bridge)
 */
function listen(channel, lsnr) {
  // start listening
  ipcRenderer.on(channel, lsnr)
  // return function to remove this listener
  return () => ipcRenderer.removeListener(channel, lsnr)
}


// details about Electron process
const electron = {
  windows: {
    new: (target) => ipcRenderer.invoke("electron.windows.new", target).then(resp => resp),
    get: (target) => ipcRenderer.invoke("electron.windows.get", target).then(resp => resp),
    send: (id, tag, data) => ipcRenderer.invoke("electron.windows.send", id, tag, data).then(resp => resp),
    navigate: (file, element) => ipcRenderer.invoke("electron.windows.navigate", file, element).then(resp => resp),
    emit: (tag, data) => ipcRenderer.send(tag, data),
    listen: (tag, lsnr) => listen(tag, lsnr),
    focus: (id) => ipcRenderer.invoke("electron.windows.focus", id).then(resp => resp),
    flash: (id) => ipcRenderer.invoke("electron.windows.flash", id).then(resp => resp),
    devtools: (id) => ipcRenderer.invoke("electron.windows.devtools", id).then(resp => resp),
    close: (id) => ipcRenderer.invoke("electron.windows.close", id).then(resp => resp),
    hideMenu: () => ipcRenderer.invoke("electron.windows.hideMenu").then(resp => resp),
    setMenu: (template) => ipcRenderer.invoke("electron.windows.setMenu", template).then(resp => resp),
  },
  paths: {
    getPathForFile: (file) => webUtils.getPathForFile(file), 
    documents: () => ipcRenderer.invoke("electron.paths.documents").then(resp => resp),
    user: () => ipcRenderer.invoke("electron.paths.user").then(resp => resp),
    devices: () => ipcRenderer.invoke("electron.paths.devices").then(resp => resp),
    prefs: () => ipcRenderer.invoke("electron.paths.prefs").then(resp => resp),
    pavlovia: {
      dir: () => ipcRenderer.invoke("electron.paths.pavlovia").then(resp => resp),
      users: () => ipcRenderer.invoke("electron.paths.pavlovia.users").then(resp => resp),
      projects: () => ipcRenderer.invoke("electron.paths.pavlovia.projects").then(resp => resp),
    }
  },
  files: {
    load: (file) => ipcRenderer.invoke("electron.files.load", file).then(resp => resp),
    save: (file, content) => ipcRenderer.invoke("electron.files.save", file, content).then(resp => resp),
    exists: (file) => ipcRenderer.invoke("electron.files.exists", file).then(resp => resp),
    stat: (file) => ipcRenderer.invoke("electron.files.stat", file).then(resp => resp),
    mkdir: (path, recursive=true) => ipcRenderer.invoke("electron.files.mkdir", path, recursive).then(resp => resp),
    openDialog: (options) => ipcRenderer.invoke("electron.files.openDialog", options).then(resp => resp),
    saveDialog: (options) => ipcRenderer.invoke("electron.files.saveDialog", options).then(resp => resp),
    scandir: (root) => ipcRenderer.invoke("electron.files.scandir", root).then(resp => resp),
    showItemInFolder: (folder) => ipcRenderer.invoke("electron.files.showItemInFolder", folder),
    openPath: (path) => ipcRenderer.invoke("electron.files.openPath", path),
    openExternal: (url) => ipcRenderer.invoke("electron.files.openExternal", url),
    downloadFolder: (url, target, name) => ipcRenderer.invoke("electron.files.downloadFolder", url, target, name)
  },
  clipboard: {
    get: () => ipcRenderer.invoke("electron.clipboard.get").then(resp => resp),
    set: (value) => ipcRenderer.invoke("electron.clipboard.set", value).then(resp => resp)
  },
  state: {
    updateFrame: (details) => ipcRenderer.invoke("electron.state.updateFrame", details).then(resp => resp),
    setProfiles: (key, value) => ipcRenderer.invoke("electron.state.setProfiles", key, value).then(resp => resp),
    getProfiles: () => ipcRenderer.sendSync("electron.state.getProfiles"),
    getLastDate: () => ipcRenderer.sendSync("electron.state.getLastDate")
  },
  system: {
    requestKeyboardAccess: () => ipcRenderer.invoke("electron.system.requestKeyboardAccess").then(resp => resp),
    hasKeyboardAccess: () => ipcRenderer.invoke("electron.system.hasKeyboardAccess").then(resp => resp)
  },
  version: () => ipcRenderer.invoke("electron.version").then(resp => resp),
  platform: () => ipcRenderer.invoke("electron.platform").then(resp => resp),
  isTest: () => ipcRenderer.invoke("electron.isTest").then(resp => resp),
  quit: () => ipcRenderer.invoke("electron.quit")
};
contextBridge.exposeInMainWorld('electron', electron)

// details about Python process
const python = {
  liaison: {
    start: (venv) => ipcRenderer.invoke("python.liaison.start",venv).then(resp => resp),
    stop: (venv) => ipcRenderer.invoke("python.liaison.stop",venv).then(resp => resp),
    restart: (venv) => ipcRenderer.invoke("python.liaison.restart", venv).then(resp => resp),
    listen: (tag, lsnr) => listen(`liaison:${tag}`, lsnr),
    send: (venv, message, timeout) => ipcRenderer.invoke("python.liaison.send", venv, message, timeout).then(resp => resp),
    started: (venv) => ipcRenderer.invoke("python.liaison.started", venv).then(resp => resp),
    ready: (venv) => ipcRenderer.invoke("python.liaison.ready", venv).then(resp => resp),
    ping: (venv) => ipcRenderer.invoke("python.liaison.ping", venv).then(resp => resp)
  },
  venv: {
    setup: (venv, prerelease=false) => ipcRenderer.invoke("python.venv.setup", venv, prerelease).then(resp => resp),
    hasSetupThisSession: (venv) => ipcRenderer.invoke("python.venv.hasSetupThisSession", venv).then(resp => resp),
    executable: (venv) => ipcRenderer.invoke("python.venv.executable", venv).then(resp => resp),
    installPackage: (venv, name, version=undefined) => ipcRenderer.invoke("python.venv.installPackage", venv, name, version).then(resp => resp),
    uninstallPackage: (venv, name) => ipcRenderer.invoke("python.venv.uninstallPackage", venv, name).then(resp => resp),
    getPackages: (venv) => ipcRenderer.invoke("python.venv.getPackages", venv).then(resp => resp),
    delete: (venv) => ipcRenderer.invoke("python.venv.delete", venv).then(resp => resp),
    getPackageDetails: (venv, name) => ipcRenderer.invoke("python.venv.getPackageDetails", venv, name).then(resp => resp),
    hasGIL: (venv) => ipcRenderer.invoke("python.venv.hasGIL", venv).then(resp => resp)
  },
  uv: {
    folder: () => ipcRenderer.invoke("python.uv.folder").then(resp => resp),
    executable: () => ipcRenderer.invoke("python.uv.executable").then(resp => resp),
    systemInfo: () => ipcRenderer.invoke("python.uv.systemInfo").then(resp => resp),
    exists: () => ipcRenderer.invoke("python.uv.exists").then(resp => resp),
    needsUpdate: () => ipcRenderer.invoke("python.uv.needsUpdate").then(resp => resp),
    resolvePackageVersion: (version, pipname) => ipcRenderer.invoke("python.uv.resolvePackageVersion", version, pipname).then(resp => resp),
    findDirectory: (option) => ipcRenderer.invoke("python.uv.findDirectory", option).then(resp => resp),
    setDirectory: (option) => ipcRenderer.invoke("python.uv.setDirectory", option).then(resp => resp),
    install: () => ipcRenderer.invoke("python.uv.install").then(resp => resp),
    makeExecutable: (psychopyVersion, pythonVersion, force=false) => ipcRenderer.invoke("python.uv.makeExecutable", psychopyVersion, pythonVersion, force).then(resp => resp),
    findPython: (version) => ipcRenderer.invoke("python.uv.findPython", version).then(resp => resp),
    getEnvironments: () => ipcRenderer.invoke("python.uv.getEnvironments").then(resp => resp),
    output: {
      send: (message) => ipcRenderer.send("uv", message),
      listen: (lsnr) => listen("uv", lsnr)
    }
  },
  output: {
    stdout: {
      send: (message) => ipcRenderer.send("stdout", message),
      listen: (lsnr) => listen("stdout", lsnr)
    },
    stderr: {
      send: (message) => ipcRenderer.send("stderr", message),
      listen: (lsnr) => listen("stderr", lsnr)
    },
    app: {
      stderr: {
        listen: (lsnr) => listen("stderr:app", lsnr)
      }
    }
  },
  shell: {
    list: (venv) => ipcRenderer.invoke("python.shell.list", venv).then(resp => resp),
    send: (venv, id, msg) => ipcRenderer.invoke("python.shell.send", venv, id, msg).then(resp => resp),
    open: (venv) => ipcRenderer.invoke("python.shell.open", venv).then(resp => resp),
    close: (venv, id) => ipcRenderer.invoke("python.shell.close", venv, id).then(resp => resp)
  },
  scripts: {
    run: (venv, file, ...args) => ipcRenderer.invoke("python.scripts.run", venv, file, ...args).then(resp => resp),
    wait: (venv, id) => ipcRenderer.invoke("python.scripts.wait", venv, id).then(resp => resp),
    stop: (venv, id) => ipcRenderer.invoke("python.scripts.stop", venv, id).then(resp => resp),
  },
  psychojs: {
    run: (cwd, params={}, width, height, fullscreen) => ipcRenderer.invoke("python.psychojs.run", cwd, params, width, height, fullscreen).then(resp => resp),
    stop: (address) => ipcRenderer.invoke("python.psychojs.stop", address).then(resp => resp),
  }
}
contextBridge.exposeInMainWorld('python', python)

const git = {
  listen: (lsnr) => listen("git", lsnr),
  output: (message) => ipcRenderer.invoke("git.output", message).then(resp => resp),
  server: () => ipcRenderer.invoke("git.server").then(resp => resp),
  login: () => ipcRenderer.invoke("git.login").then(resp => resp),
  loadUsers: () => ipcRenderer.invoke("git.loadUsers").then(resp => resp),
  clearUsers: () => ipcRenderer.invoke("git.clearUsers").then(resp => resp),
  listUsers: () => ipcRenderer.invoke("git.listUsers").then(resp => resp),
  listGroups: (username) => ipcRenderer.invoke("git.listGroups", username).then(resp => resp),
  listSurveys: (username) => ipcRenderer.invoke("git.listSurveys", username).then(resp => resp),
  getUserInfo: (username) => ipcRenderer.invoke("git.getUserInfo", username).then(resp => resp),
  authenticate: {
    url: (url, username) => ipcRenderer.invoke("git.authenticate.url", url, username).then(resp => resp),
    // rebuild a Response-like object from the contents sent over IPC
    fetch: (url, username, options={}, param="access_token") => ipcRenderer.invoke(
      "git.authenticate.fetch", url, username, options, param
    ).then(resp => ({
      ok: resp.ok,
      status: resp.status,
      statusText: resp.statusText,
      headers: resp.headers,
      text: async () => resp.body,
      json: async () => JSON.parse(resp.body),
    })),
    user: (username) => ipcRenderer.invoke("git.authenticate.user", username).then(resp => resp),
  },
  getRemote: (folder, user) => ipcRenderer.invoke("git.getRemote", folder, user).then(resp => resp),
  getProjectInfo: (details, username) => ipcRenderer.invoke("git.getProjectInfo", details, username).then(resp => resp),
  clone: (details, username) => ipcRenderer.invoke("git.clone", details, username).then(resp => resp),
  fork: (details, username) => ipcRenderer.invoke("git.fork", details, username).then(resp => resp),
  listProjectForks: (project, username) => ipcRenderer.invoke("git.listProjectForks", project, username).then(resp => resp),
  pull: (folder, user) => ipcRenderer.invoke("git.pull", folder, user).then(resp => resp),
  check: (folder) => ipcRenderer.invoke("git.check", folder).then(resp => resp),
  stage: (folder, files=undefined) => ipcRenderer.invoke("git.stage", folder, files).then(resp => resp),
  commit: (message, folder, user) => ipcRenderer.invoke("git.commit", message, folder, user).then(resp => resp),
  push: (folder, user) => ipcRenderer.invoke("git.push", folder, user).then(resp => resp),
  newProject: (details, folder, user) => ipcRenderer.invoke("git.newProject", details, folder, user).then(resp => resp),
  loadProjects: () => ipcRenderer.invoke("git.loadProjects").then(resp => resp),
  linkProject: (key, folder) => ipcRenderer.invoke("git.linkProject", key, folder).then(resp => resp),
}
contextBridge.exposeInMainWorld('git', git)