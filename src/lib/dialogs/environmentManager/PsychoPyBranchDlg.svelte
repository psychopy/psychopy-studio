<script>
    import { translate } from "$lib/translation";
    import { python } from "$lib/globals.svelte";
    import { restartPython } from "$lib/python/functions.svelte.js";
    import VenvChooser from "./VenvChooser.svelte"
    import ProgressDlg from "./ProgressDlg.svelte";
    import { Dialog, DialogButton } from "$lib/ui/dialog"

    let {
        shown=$bindable()
    } = $props()

    let showProgress = $state.raw(false)
    let details = $state({
        venv: "app",
        repo: "https://github.com/psychopy/psychopy",
        branch: "dev"
    })
</script>


<Dialog
    data-testid=plugin-mgr
    title={translate("Install PsychoPy from Git")}
    bind:shown={shown}
    shrink
>
    <div class=content>
        <div class=instructions>
            <p>
                Installing the PsychoPy library from Git allows you to test out fixes and changes to the PsychoPy library from within PsychoPy Studio. This is not recommended for general use, only if you are testing a fix from the developers or wanting to <a href="https://psychopy.org/developers">contribute to PsychoPy</a>.
            </p>
            <p>
                Installing PsychoPy this way requires you to have <a href="https://git-scm.com/install/">Git installed on your system</a>.
            </p>
        </div>

        {translate("Python environment:")}
        <VenvChooser 
            bind:value={details.venv}
        />
        {translate("Git repository:")}
        <input bind:value={details.repo} />
        {translate("Branch:")}
        <input bind:value={details.branch} />

        <hr />

        {translate("This will run the following command on OK:")}
        <code class=preview>
            uv pip install git+{details.repo}@{details.branch} --python 
            {#await python.venv.executable(details.venv) then executable}
                {executable}
            {/await}
        </code>
        <hr />
        
    </div>
    {#snippet buttons()}
        <DialogButton
            action=OK
            onclick={evt => {
                // get venv now, in case the selection changes while installing
                let venv = details.venv
                showProgress = true
                shown = false
                // not awaited, as the dialog waits for this function before closing
                python.venv.installPackage(
                    venv,
                    `git+${details.repo}@${details.branch}`
                ).then(
                    // restart Python so it uses the new version (if not running, it'll get it on start)
                    resp => python.liaison.started(venv)
                ).then(
                    started => started && restartPython(venv)
                )
            }}
        />
        <DialogButton action=CANCEL />
    {/snippet}
</Dialog>

<ProgressDlg 
    tag="uv"
    bind:shown={showProgress}
/>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: .5rem;
        width: 55rem;
        padding: 1rem;
        box-sizing: border-box;
    }
</style>