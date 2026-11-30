<script>
    import { Button, ToggleButton } from "$lib/ui/button";
    import { Icon } from "$lib/ui/icon";
    import { SearchCtrl } from "$lib/ui/input";
    import { Dialog } from "$lib/ui/dialog";
    import { current } from "../../../routes/builder/globals.svelte";
    import { translate } from "$lib/translation";

    let {
        /** @bindable @type {Boolean} State dictating whether this dialog is shown */
        shown=$bindable(),
        /** @interface */
        children=undefined
    } = $props();

    let searchTerm = $state("");

    let results = $derived(
        current.experiment.search(searchTerm, params.useRegex, params.caseSensitive)
    )

    let params = $state({
        useRegex: false,
        caseSensitive: false
    })

    // how many characters should surround each result?
    let contextLength = {
        surround: 32,
        elipsis: 8
    }

</script>

<Dialog
    data-testid=find-in-experiment
    title={translate("Find in experiment...")}
    onopen={(evt) => searchTerm = ""}
    bind:shown={shown}
    buttons={["OK"]}
    width=65rem
>
    <div class=container>  
        <SearchCtrl 
            bind:value={searchTerm}
            bind:params={params}
        >
            {#snippet ctrls(params)}
                <ToggleButton 
                    bind:value={params.useRegex} 
                    icon="/icons/btn-regex.svg"
                    tooltip={translate("Use RegEx syntax")}
                    small
                />
                <ToggleButton 
                    bind:value={params.caseSensitive} 
                    icon="/icons/btn-case.svg"
                    tooltip={translate("Use case-sensitive searching")}
                    small
                />
            {/snippet}
        </SearchCtrl>

        <div class=results-list>
            {#each results as result}
            <div
                class=result-item
            >
                <div class=item-breadcrumbs>
                    {#if result.breadcrumbs.loop}
                        <Button 
                            label={result.breadcrumbs.loop.name}
                            onclick={(evt) => {
                                // open loop dialog
                                current.dialog = result.breadcrumbs.loop.id
                                // close this dialog
                                shown = false;
                            }}
                            tight
                        />
                    {/if}
                    {#if result.breadcrumbs.routine}
                        <Button 
                            label={result.breadcrumbs.routine.name}
                            onclick={(evt) => {
                                // navigate to routine
                                current.tab = result.breadcrumbs.routine.id
                                // close this dialog
                                shown = false;
                            }}
                            tight
                        />
                    {/if}
                    {#if result.breadcrumbs.component}
                        <Icon 
                            src="/icons/sym-arrow-right.svg"
                            size=".5rem"
                        />
                        <Button 
                            label={
                                ["RoutineSettingsComponent", "SettingsComponent"].includes(result.breadcrumbs.component.tag)
                                ? "settings"
                                : result.breadcrumbs.component.name
                            }
                            onclick={(evt) => {
                                // navigate to routine (if any)
                                if (result.breadcrumbs.component.routine) {
                                    current.tab = result.breadcrumbs.component.routine.id
                                }
                                // open component dialog
                                current.dialog = result.breadcrumbs.component.id
                                // close this dialog
                                shown = false;
                            }}
                            tight
                        />
                    {/if}
                    {#if result.breadcrumbs.param}
                        <Icon 
                            src="/icons/sym-arrow-right.svg"
                            size=".5rem"
                        />
                        {result.breadcrumbs.param.name}
                    {/if}
                </div>
                <pre class=item-content>
<span class=elipsis-before>{result.text.before.slice(-contextLength.surround-contextLength.elipsis, -contextLength.surround)}</span>{result.text.before.slice(-contextLength.surround)}<b>{result.text.text}</b>{result.text.after.slice(0, contextLength.surround)}<span class=elipsis-after>{result.text.after.slice(contextLength.surround, contextLength.surround+contextLength.elipsis)}</span>
                </pre>
            </div>
            {/each}
        </div>
    </div>
    {@render children?.()}
</Dialog>


<style>

    .container {
        display: flex;
        flex-direction: column;
        position: relative;
        grid-template-rows: min-content 1fr;
        padding: 1rem;
        min-width: 35rem;
        box-sizing: border-box;
        gap: 1rem;
    }
    .results-list {
        display: flex;
        flex-direction: column;
        gap: .5rem;
        overflow-y: auto;
    }
    .result-item {
        padding: .5rem 1rem;
        border-radius: .5rem;
        border: 1px solid var(--overlay);
        background-color: var(--base);
        display: grid;
        grid-template-rows: [breadcrumbs] min-content [content] min-content [end];
    }
    .result-item .item-breadcrumbs {
        grid-row-start: breadcrumbs;

        display: flex;
        flex-direction: row;
        gap: .5rem;
        margin: .5rem 0;
        align-items: center;
    }

    .result-item .item-content {
        font-family: var(--mono);
        padding: .5rem;
        margin: .5rem;
        border-left: 1px solid var(--blue);
        text-align: left;
    }
    .result-item .item-content b {
        font-family: var(--mono);
    }

    .elipsis-before {
        background: linear-gradient(-90deg, var(--text-on-base), transparent);
        background-clip: text;
        color: transparent;
    }
    .elipsis-after {
        background: linear-gradient(90deg, var(--text-on-base), transparent);
        background-clip: text;
        color: transparent;
    }
</style>