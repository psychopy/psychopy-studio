<script>
    import { Button, ToggleButton } from "$lib/ui/button";
    import { Icon } from "$lib/ui/icon";
    import { SearchCtrl } from "$lib/ui/input";
    import { Dialog } from "$lib/ui/dialog";
    import { Breadcrumbs } from "$lib/ui/breadcrumbs";
    import { getContext } from "svelte";
    import { translate } from "$lib/translation";

    let {
        /** @bindable @type {Boolean} State dictating whether this dialog is shown */
        shown=$bindable(),
        /** @interface */
        children=undefined
    } = $props();

    let searchTerm = $state("");
    let current = getContext("current");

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
                <pre class=item-content>
<span class=elipsis-before>{result.text.before.slice(-contextLength.surround-contextLength.elipsis, -contextLength.surround)}</span>{result.text.before.slice(-contextLength.surround)}<b>{result.text.text}</b>{result.text.after.slice(0, contextLength.surround)}<span class=elipsis-after>{result.text.after.slice(contextLength.surround, contextLength.surround+contextLength.elipsis)}</span>
                </pre>
                <footer>
                    <Breadcrumbs 
                        param={result.breadcrumbs.param.name}
                        element={result.breadcrumbs.loop?.name || result.breadcrumbs.component?.name}
                        routine={result.breadcrumbs.routine?.name}
                        experiment={current.experiment.file.file}
                        onnavigate={(evt, target) => shown = false}
                    />
                </footer>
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
    .result-item footer {
        border-top: 1px solid var(--overlay);
        padding-top: .5rem;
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