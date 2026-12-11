<script>
    import Panel from '$lib/ui/Panel.svelte';
    import Frame from '$lib/ui/Frame.svelte';
    import { PaneGroup, Pane, PaneResizer } from "paneforge";
    import Theme from "$lib/utils/Theme.svelte";
    import { Shortcuts } from '$lib/utils/shortcuts';
    import callbacks from "./callbacks.svelte";
    import Ribbon from './ribbon/Ribbon.svelte';
    import RoutinesNotebook from './routines/Notebook.svelte';
    import ComponentsPanel from './components/Panel.svelte';
    import FlowPanel from './flow/Panel.svelte';
    import { current } from "./globals.svelte.js";
    import { setContext, onMount } from 'svelte';
    import { electron } from "$lib/globals.svelte";
    import { fontsReady } from "$lib/utils/fonts.js";
    import { SetupPython, PythonErrors } from '$lib/python';
    import { ParamsDialog } from "$lib/ui/paramCtrls";
    import CallbackDialogs from "./CallbackDialogs.svelte"
    import ReadMe from '$lib/dialogs/readme/ReadMe.svelte';
    import KeyboardAccessPrompt from '$lib/dialogs/keyboardAccess/KeyboardAccessPrompt.svelte';
    import { python } from "$lib/globals.svelte";
    import TipsDialog from '$lib/dialogs/tips/TipsDialog.svelte';
    import { translate } from "$lib/translation";

    // parse url params
    let params = new URLSearchParams(location.search)
    // if given a file to open, open it
    if (params.get("fileOpen")) {
        params.get("fileOpen").split(",").forEach(
            item => callbacks.openFile.fcn(item)
        )
    }

    // reference current in context for ease of access
    setContext("current", current)
    setContext("callbacks", callbacks)
    // listen for messages from other windows
    if (electron) {
        onMount(() => {
            let listeners = []
            // for opening files via another window
            listeners.push(
                electron.windows.listen("fileOpen", (evt, file) => callbacks.openFile.fcn(file))
            )
            // for navigating via another window
            listeners.push(
                electron.windows.listen("navigate", (evt, element) => current.navigate(element))
            )
            // mark ready (only once listening, so no files are missed, and once fonts have loaded, so 
            // the window doesn't show with the default font)
            fontsReady().then(() => electron.windows.emit("ready", true))

            return () => listeners.forEach(unlisten => unlisten())
        })
    }


    // keep app state up to date with open files
    if (electron) {
        $effect(() => {
            electron.state.updateFrame(
                {
                    // if still loading a file, store that file rather than the blank experiment
                    files: [(current.experiment?.loading || current.experiment?.file)?.file],
                    // is a file still loading? (lets other windows wait for it to finish)
                    loading: Boolean(current.experiment?.loading)
                }
            )
        })
    }
</script>

{#if current.experiment.loading}
    <title>{translate("PsychoPy Builder")}: {translate("Loading {}...").replace("{}", current.experiment.loading.name)}</title>
{:else if current.experiment.file}
    <title>{translate("PsychoPy Builder")}: {current.experiment.file?.name}</title>
{:else}
    <title>{translate("PsychoPy Builder")}</title>
{/if}

<Frame
    onFileDrop={(evt, file) => callbacks.openFile.fcn(file)}
    data-testid=builder
>
    {#snippet ribbon()}
        <Ribbon />
    {/snippet}
    <PaneGroup direction="vertical">
        <Pane defaultSize={2/3}>
            <PaneGroup direction="horizontal">
                <Pane defaultSize={3/4}>
                    <Panel 
                        title={translate("Routines")} 
                        id=routines-panel
                    >
                        <RoutinesNotebook />
                    </Panel>
                </Pane>
                
                <PaneResizer style="width: .3rem;"/>

                <Pane defaultSize={1/4}>
                    <Panel 
                        title={translate("Components")} 
                        id=components-panel
                    >
                        <ComponentsPanel />
                    </Panel>
                </Pane>
            </PaneGroup>
        </Pane>

        <PaneResizer style="height: .3rem;" />

        <Pane defaultSize={1/3}>
            <Panel 
                title={translate("Flow")} 
                id=flow-panel
                hspan={4}
            >
                <FlowPanel />
            </Panel>
        </Pane>
    </PaneGroup>

    <!-- params dialog for whichever element is being edited (keyed so each element gets a fresh dialog) -->
    {#key current.dialog}
        {#if current.dialogElement}
            <ParamsDialog 
                element={current.dialogElement}
                bind:shown={current.dialogShown}
            />
        {/if}
    {/key}
    <ReadMe 
        script={current.readme.script}
        bind:shown={current.readme.shown}
    />
    <TipsDialog 
        categories={["general", "builder", "silly"]}
        bind:shown={current.tip.shown}
    />
    <!-- dialogs shown by callbacks -->
    <CallbackDialogs />
    <!-- this will prompt to user to give keyboard permission, if needed -->
    <KeyboardAccessPrompt 
        experiment={current.experiment}
    />
    <!-- this will setup themeing -->
    <Theme />
    <!-- this will setup keyboard shortcuts -->
    <Shortcuts
        {callbacks}
    />
    <!-- this will setup a Python instance -->
    {#if python}
        <SetupPython />
        <PythonErrors 
            bind:enabled={current.errorPopups}
        />
    {/if}

</Frame>

<style>
    :global(#routine-pnl) {
        grid-column-end: span 2;
        grid-row-end: span 2;
    }
    :global(#components-pnl) {
        grid-column-end: span 1;
        grid-row-end: span 2;
        background-color: var(--mantle);
    }
    :global(#flow-pnl) {
        grid-column-end: span 3;
        grid-row-end: span 1;
        background-color: var(--mantle);
    }
</style>