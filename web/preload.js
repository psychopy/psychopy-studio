
/**
 * Treat this file as a hitlist for functions which the web-only version of PsychoPy Studio should expose to the front-end. 
 * These are all the same functions and arguments as can be found in electron/preload.js, so for a webview to work it should 
 * implement each of these functions and expose them to the frontend via objects with this structure.
 */



export const electron = {
  windows: {
    new: (target) => {},
    get: (target) => {},
    send: (id, tag, data) => {},
    emit: (tag, data) => {},
    listen: (tag, lsnr) => {},
    focus: (id) => {},
    flash: (id) => {},
    devtools: (id) => {},
    close: (id) => {},
    hideMenu: () => {},
    setMenu: (template) => {},
  },
  paths: {
    getPathForFile: (file) => {}, 
    documents: () => {},
    user: () => {},
    devices: () => {},
    prefs: () => {},
    pavlovia: {
      dir: () => {},
      users: () => {},
      projects: () => {},
    }
  },
  files: {
    load: (file) => {},
    save: (file, content) => {},
    exists: (file) => {},
    stat: (file) => {},
    mkdir: (path, recursive=true) => {},
    openDialog: (options) => {},
    saveDialog: (options) => {},
    scandir: (root) => {},
    showItemInFolder: (folder) => {},
    openPath: (path) => {},
    openExternal: (url) => {},
    downloadFolder: (url, target, name) => {}
  },
  clipboard: {
    get: () => {},
    set: (value) => {}
  },
  state: {
    updateFrame: (details) => {}
  },
  system: {
    requestKeyboardAccess: () => {},
    hasKeyboardAccess: () => {}
  },
  version: () => {},
  platform: () => {},
  quit: () => {}
};

// details about Python process
export const python = {
  liaison: {
    start: (venv) => {},
    stop: (venv) => {},
    restart: (venv) => {},
    listen: (tag, lsnr) => {},
    send: (venv, message, timeout) => {},
    started: (venv) => {},
    ready: (venv) => {}
  },
  venv: {
    setup: (venv, prerelease=false) => {},
    executable: (venv) => {},
    installPackage: (venv, name, version=undefined) => {},
    uninstallPackage: (venv, name) => {},
    getPackages: (venv) => {},
    delete: (venv) => {},
    getPackageDetails: (venv, name) => {},
    hasGIL: (venv) => {}
  },
  uv: {
    folder: () => {},
    executable: () => {},
    systemInfo: () => {},
    exists: () => {},
    needsUpdate: () => {},
    resolvePackageVersion: (version, pipname) => {},
    findDirectory: (option) => {},
    setDirectory: (option) => {},
    install: () => {},
    makeExecutable: (psychopyVersion, pythonVersion, force=false) => {},
    findPython: (version) => {},
    getEnvironments: () => {},
    output: {
      send: (message) => {},
      listen: (lsnr) => {}
    }
  },
  output: {
    stdout: {
      send: (message) => {},
      listen: (lsnr) => {}
    },
    stderr: {
      send: (message) => {},
      listen: (lsnr) => {}
    }
  },
  shell: {
    list: (venv) => {},
    send: (venv, id, msg) => {},
    open: (venv) => {},
    close: (venv, id) => {}
  },
  scripts: {
    run: (venv, file, ...args) => {},
    wait: (venv, id) => {},
    stop: (venv, id) => {},
  },
  psychojs: {
    run: (cwd, params={}) => {},
    stop: (address) => {},
  }
}

export const git = {
  listen: (lsnr) => {},
  output: (message) => {},
  server: () => {},
  login: () => {},
  loadUsers: () => {},
  clearUsers: () => {},
  listUsers: () => {},
  listGroups: (username) => {},
  listSurveys: (username) => {},
  getUserInfo: (username) => {},
  authenticate: {
    url: (url, username) => {},
    fetch: (url, username, options={}, param="access_token") => {},
    user: (username) => {},
  },
  getRemote: (folder, user) => {},
  getProjectInfo: (details, username) => {},
  clone: (details, username) => {},
  fork: (details, username) => {},
  listProjectForks: (project, username) => {},
  pull: (folder, user) => {},
  check: (folder) => {},
  stage: (folder, files=undefined) => {},
  commit: (message, folder, user) => {},
  push: (folder, user) => {},
  newProject: (details, folder, user) => {},
  loadProjects: () => {},
  linkProject: (key, folder) => {},
}
