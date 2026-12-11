import path from "path-browserify";
import { electron } from "$lib/globals.svelte";
import { Experiment } from "$lib/experiment";
import { newWindow } from "$lib/utils/views.svelte";


/**
 * Setup a blank folder for a project, including a blank experiment, and open that experiment in
 * a new Builder window
 *
 * @param {string} folder Folder in which to create the project
 * @param {string} name Name of the project (and of its folder)
 * @param {string} experiment Name of the first experiment in the project
 * @returns {Promise<Experiment>} The newly created experiment
 */
export async function createProject(folder, name, experiment) {
    // folder for the project itself
    let root = path.join(folder, name)
    // subfolders to create (relative to project folder)
    let subfolders = [
        "analysis",
        "data",
        "data/raw",
        "documentation",
        "ethics",
        "experiments",
        `experiments/${experiment}`,
        "materials",
        "materials/stimuli",
        "preregistration",
        "reports"
    ]
    // blank files to create (relative to project folder)
    let files = [
        "README.md",
        "project_description.json",
        "data/data_description.json",
        "documentation/README.md"
    ]
    // make project folder
    await electron.files.mkdir(root)
    // make subfolders
    for (let subfolder of subfolders) {
        await electron.files.mkdir(path.join(root, subfolder))
    }
    // make blank files
    for (let file of files) {
        await electron.files.save(path.join(root, file), "")
    }
    // create a blank experiment in the experiment folder
    let exp = new Experiment(
        path.join(root, "experiments", experiment, `${experiment}.psyexp`)
    )
    // wait for settings to be created
    await exp.ready
    // save data to the project's data/raw folder (relative to the experiment folder)
    exp.settings.params['Data filename'].val = (
        "\"../../data/raw/exp-{expName}_p-{participant}_time-{date}\".format(**expInfo)"
    )
    await exp.toFile(exp.file)
    // open it in a new Builder window
    await newWindow(`builder?fileOpen=${encodeURIComponent(exp.file.file)}`)

    return exp
}
