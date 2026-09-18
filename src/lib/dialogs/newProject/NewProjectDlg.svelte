<script>
    import { Dialog, DialogButton } from "$lib/ui/dialog";
    import { InputTextCtrl, InputFileCtrl } from "$lib/ui/input";
    import { TreeRoot, TreeBranch, TreeNode } from "$lib/ui/tree";
    import { fileIcons, parsePath } from "$lib/utils/files";
    import { Experiment } from "$lib/experiment";
    import { newWindow } from "$lib/utils/views.svelte";
    import path from "path-browserify";
    import { translate } from "$lib/translation";

    let {
        shown=$bindable()
    } = $props();

    function datef(offset) {
        // current time
        let d = new Date(Date.now())
        // apply offset
        d.setMinutes(d.getMinutes() - offset)
        // pad a number to 2 digits
        let pad = n => String(n).padStart(2, "0")
        // format (month is 0-indexed, so add 1)
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
    }
    
    let fields = $state({
        // parent folder for the project
        folder: "",
        // name of the project
        name: "",
        // name of the (first) experiment
        experiment: ""
    });
    // valid state for each field
    let valid = $state({
        name: {},
        folder: {},
        experiment: {}
    })
    // define an example structure
    let structure = $derived([
        {
            name: fields.name || "exampleProject",
            children: [
                {
                    name: "analysis",
                    description: "Files relevant to your analysis",
                    children: [
                        `analysis-${name}.r`,
                    ]
                },
                {
                    name: "data",
                    description: "Data from your experiment(s)",
                    children: [
                        {
                            name: "raw",
                            description: "Raw data straight from running the experiment(s)",
                            children: [
                                `exp-exampleExperiment_p-123456_time-${datef(1)}.csv`,
                                `exp-exampleExperiment_p-123456_time-${datef(1)}.log`,
                                `exp-exampleExperiment_p-pilot_time-${datef(2)}.csv`,
                                `exp-exampleExperiment_p-pilot_time-${datef(2)}.log`
                            ]
                        },
                        "data_description.json"
                    ]
                },
                {
                    name: "documentation",
                    description: "Documentation for collaborators to understand your project",
                    children: [
                        "README.md"
                    ]
                },
                {
                    name: "ethics",
                    description: "Files from your ethics application",
                    children: [
                        "application.docx",
                        "result.pdf"
                    ]
                },

                {
                    name: "experiments",
                    description: "Your experiments themselves",
                    children: {
                        name: "exampleExperiment",
                        children: [
                            {
                                name: "conditions",
                                description: "Conditions files for your experiment's loops",
                                children: [
                                    "trialConds.xlsx"
                                ]
                            },
                            "exampleExperiment.psyexp", 
                            "README.md",
                            "exampleExperiment.py", 
                            "exampleExperiment.js", 
                            "index.html"
                        ]
                    }
                },
                {
                    name: "materials",
                    children: [
                        {
                            name: "stimuli",
                            description: "Stimuli for your experiment(s)",
                            children: [
                                "condA.png",
                                "condB.png"
                            ]
                        }
                    ]
                },
                {
                    name: "preregistration",
                    description: "Files from recruitment, consent forms, debriefs, etc.",
                    children: [
                        `exampleExperiment_consent.docx`, 
                        `exampleExperiment_debrief.docx`
                    ]
                },
                {
                    name: "reports",
                    description: "Writeups of your project",
                    children: [
                        `conference-${fields.name}.ppt`,
                        `writeup-${fields.name}.repmd`
                    ]
                },
                "README.md",
                "project_description.json"
            ]
        }
    ])
    // continuously check validity
    $effect(() => {
        // start off valid if we have any value
        for (let key in fields) {
            valid[key].valid = Boolean(fields[key])
            valid[key].error = undefined
        }
        // check that folder exists
        if (fields.folder) {
            electron.files.exists(fields.folder).then(
                result => {
                    if (!result) {
                        valid.folder.valid = false
                        // if file doesn't exist, set message
                        valid.folder.error = translate("Folder does not exist")
                    }
                    
                }
            )
        }
        // check that new folder wouldn't conflict
        if (fields.folder && fields.name) {
            electron.files.exists(path.join(fields.folder, fields.name)).then(
                result => {
                    if (result) {
                        valid.name.valid = false
                        // if conflict, set message
                        valid.name.error = translate("File or folder by this name already exists")
                    }
                }
            )
        }
    })

    /**
     * Setup a blank folder for this project
     */
    async function createProject() {
        // folder for the project itself
        let root = path.join(fields.folder, fields.name)
        // subfolders to create (relative to project folder)
        let subfolders = [
            "analysis",
            "data",
            "data/raw",
            "documentation",
            "ethics",
            "experiments",
            `experiments/${fields.experiment}`,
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
            path.join(root, "experiments", fields.experiment, `${fields.experiment}.psyexp`)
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
    }
</script>

{#snippet folderNode(struct, open=false)}
    <TreeBranch
        label={struct.name}
        tooltip={struct.description}
        open={open}
    >
        {#each struct.children as child}
            {#if child instanceof Object}
                {@render folderNode(child)}
            {:else}
                <TreeNode 
                    label={child}
                    icon="/icons/filetypes/{fileIcons[parsePath(child || "").ext] || "unknown"}.svg"
                />
            {/if}
        {/each}
    </TreeBranch>
{/snippet}

<Dialog
    title={translate("New project")}
    bind:shown={shown}
>
    <div class=content>
        {translate("Project name")}
        <InputTextCtrl 
            bind:value={fields.name}
            placeholder="psychopy_project"
            valid={valid.name.valid}
            
        />
        {#if !valid.name.valid && valid.name.error}
            <span class=error>{valid.name.error}</span>
        {/if}

        {translate("Name for the first experiment in this project")}
        <InputTextCtrl 
            bind:value={fields.experiment}
            placeholder="psychopy_experiment"
            valid={valid.experiment.valid}
        />
        {#if !valid.name.valid && valid.name.error}
            <span class=error>{valid.name.error}</span>
        {/if}

        {translate("Where to create the project")}
        <InputFileCtrl 
            bind:value={fields.folder}
            filetypes="/"
            valid={valid.folder.valid}
        />
        {#if !valid.folder.valid && valid.folder.error}
            <span class=error>{valid.folder.error}</span>
        {/if}

        {translate("Here's a preview of how your project might look:")}
        <TreeRoot>
            {@render folderNode(structure[0], true)}
        </TreeRoot>
    </div>

    <DialogButton 
        action=OK
        onclick={createProject}
        disabled={Object.values(valid).some(value => !value.valid)}
    />
    <DialogButton action=CANCEL />
</Dialog>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: .5rem;
        padding: 1rem;
        min-width: 40rem;
    }

    .error {
        color: var(--red);
        margin-top: -.25rem;
    }
</style>
