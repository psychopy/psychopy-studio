<script>
    import { Notebook, NotebookPage } from "$lib/ui/notebook";
    import { showWindow } from "$lib/utils/views.svelte";
    import { DeepLink } from "$lib/dialogs/deepLink";
    import Frame from "$lib/ui/Frame.svelte";
    import Panel from "$lib/ui/Panel.svelte";
    import { PaneGroup, Pane, PaneResizer } from "paneforge";
    import Theme from "$lib/utils/Theme.svelte";
    import { AlertsOutput } from "$lib/python/alerts";
    import { Button } from "$lib/ui/button";
    import FilesPanel from "./files/Panel.svelte";
    import { current } from "./globals.svelte";
    import { setContext, onMount } from "svelte";
    import StdoutOutput from "./outputs/StdoutOutput.svelte";
    import PavloviaOutput from "./outputs/PavloviaOutput.svelte";
    import { electron, python, git } from "$lib/globals.svelte";
    import { fontsReady } from "$lib/utils/fonts.js";
    import SetupPython from "../../lib/python/SetupPython.svelte";
    import Ribbon from "./ribbon/Ribbon.svelte";
    import { Shortcuts } from '$lib/utils/shortcuts';
    import callbacks from "./callbacks.svelte";
    import TipsDialog from '$lib/dialogs/tips/TipsDialog.svelte';
    import KeyboardAccessPrompt from '$lib/dialogs/keyboardAccess/KeyboardAccessPrompt.svelte';
    import { translate } from "$lib/translation";
    

    setContext("current", current)
    setContext("callbacks", callbacks)

    // parse url params
    let params = new URLSearchParams(location.search)
    // if given a file to open, open it
    if (params.get("fileOpen")) {
        params.get("fileOpen").split(",").forEach(
            item => callbacks.addFile.fcn(item)
        )
    }
    
    // listen for messages from other windows
    if (electron) {
        onMount(() => {
            // for opening files via another window
            let unlisten = electron.windows.listen("fileOpen", (evt, file) => callbacks.addFile.fcn(file))
            // mark ready (only once listening, so no files are missed, and once fonts have loaded, so 
            // the window doesn't show with the default font)
            fontsReady().then(() => electron.windows.emit("ready", true))

            return unlisten
        })
    }

    onMount(() => {
        let unlisteners = [
            // setup listeners for stdout
            python.output.stdout.listen(
                (evt, message) => current.output.stdout += `${message}\n`
            ),
            python.output.stderr.listen(
                (evt, message) => {
                    current.output.stdout += `${message}\n`;
                    // focus runner and switch to stdout tab
                    showWindow("runner", true)
                    current.tab = "stdout";
                }
            ),
            python.liaison.listen("error",
                (evt, message) => {
                    current.output.stdout += `${message.error}\n`;
                    // focus runner and switch to stdout tab
                    showWindow("runner", true)
                    current.tab = "stdout";
                }
            ),
            // setup listener for pavlovia
            git.listen(
                (evt, message) => {
                    current.output.pavlovia += message + "\n";
                    // switch to pavlovia tab and flash to indicate new input
                    current.tab = "pavlovia";
                    electron?.windows.flash()
                }
            )
        ]

        return () => unlisteners.forEach(unlisten => unlisten())
    })

    // keep app state up to date with open files
    if (electron) {
        $effect(() => {
            electron.state.updateFrame(
                {
                    files: Object.values(current.runlist).map(item => item.file?.file)
                }
            )
        })
    }
</script>


{#if current.runlist[current.selection]?.file?.name}
    <title>{translate("PsychoPy Runner")}: {current.runlist[current.selection].file.name}</title>
{:else}
    <title>{translate("PsychoPy Runner")}</title>
{/if}
<Frame
    onFileDrop={(evt, file) => callbacks.addFile.fcn(file)}
    data-testid=runner
>
    {#snippet ribbon()}
        <Ribbon />
    {/snippet}

    <PaneGroup direction="horizontal">
        <Pane defaultSize={1/3}>
            <Panel
                title={translate("Files")}
            >
                <FilesPanel />
            </Panel>
        </Pane>

        <PaneResizer style="width: .3rem;"/>

        <Pane defaultSize={2/3}>
            <Panel
                title={translate("Output")}
            >
                <Notebook>
                    <NotebookPage
                        label={translate("Alerts")}
                        initial
                        bind:selected={
                            () => current.tab === "alerts",
                            (val) => {
                                if (val) {
                                    current.tab = "alerts"
                                }
                            }
                        }
                    >
                        <AlertsOutput
                            bind:alerts={current.output.alerts}
                            subscribe
                        >
                            {#snippet ctrls()}
                                <Button
                                    icon="/icons/btn-clear.svg"
                                    onclick={evt => current.output.alerts.length = 0}
                                    tooltip={translate("Clear alerts")}
                                    small
                                />
                            {/snippet}
                        </AlertsOutput>
                    </NotebookPage>
                    <NotebookPage
                        label={translate("Stdout")}
                        bind:selected={
                            () => current.tab === "stdout",
                            (val) => {
                                if (val) {
                                    current.tab = "stdout"
                                }
                            }
                        }
                    >
                        <StdoutOutput />
                    </NotebookPage>
                    <NotebookPage
                        label={translate("Pavlovia")}
                        bind:selected={
                            () => current.tab === "pavlovia",
                            (val) => {
                                if (val) {
                                    current.tab = "pavlovia"
                                }
                            }
                        }
                    >
                        <PavloviaOutput />
                    </NotebookPage>
                </Notebook>
            </Panel>
        </Pane>
    </PaneGroup>

    <TipsDialog 
        categories={["general", "runner", "silly"]}
        bind:shown={current.tip.shown}
    />
    <!-- this will prompt to user to give keyboard permission, if needed -->
    <KeyboardAccessPrompt 
        experiment={current.runlist[current.selection]}
    />
    <!-- this will setup themeing -->
    <Theme />
    <!-- this will setup keyboard shortcuts -->
    <Shortcuts
        {callbacks}
    />
    <!-- this will setup a Python instance -->
    <SetupPython />
    <!-- this will handle opening Pavlovia projects from a URI -->
    <DeepLink 
        project={params.get("projectOpen")}
        shown={params.get("projectOpen")}
    />
</Frame>
