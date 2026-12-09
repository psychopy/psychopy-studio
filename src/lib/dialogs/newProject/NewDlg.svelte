<script>
    import { Dialog, DialogButton } from "$lib/ui/dialog";
    import { RadioButton } from "$lib/ui/button";
    import { newWindow } from "$lib/utils/views.svelte";
    import NewProjectDlg from "./NewProjectDlg.svelte";
    import { translate } from "$lib/translation";

    let {
        shown=$bindable()
    } = $props()

    let mode = $state.raw();
    let showNewProjectDlg = $state.raw(false)
</script>


<Dialog
    title={translate("New project or experiment")}
    bind:shown={shown}
    shrink
    data-testid="new-dlg"
>
    <div class=container>
        <RadioButton 
            bind:selection={mode}
            value={evt => showNewProjectDlg = true}
            opaque
            data-testid="new-project"
        >
            {#snippet label()}
                <h3>{translate("New project")}</h3>
                <p>{translate("Create a new project folder with a standard structure; with folders for data, materials (stimuli), analysis files and writeup.")}</p>
            {/snippet}
        </RadioButton>
        <RadioButton 
            bind:selection={mode}
            value={evt => newWindow("builder")}
            opaque
            data-testid="new-experiment"
        >
            {#snippet label()}
                <h3>{translate("New experiment")}</h3>
                <p>{translate("Create a blank experiment file; it's up to you where to save it.")}</p>
            {/snippet}
        </RadioButton>
        
        <DialogButton action=CANCEL />
        <DialogButton 
            action=OK
            onclick={evt => mode()}
            disabled={!mode}
        />
    </div>
</Dialog>

<NewProjectDlg 
    bind:shown={showNewProjectDlg}
/>

<style>
    .container {
        display: flex;
        flex-direction: column;
        min-width: 40rem;
        gap: .5rem;
        padding: 1rem;
    }
</style>