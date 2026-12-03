<script>
    import { Button } from "$lib/ui/button";
    import { Icon } from "$lib/ui/icon";
    import { parsePath } from "$lib/utils/files";
    import { electron } from "$lib/globals.svelte";
    import { getContext } from "svelte";

    let {
        param=undefined,
        element=undefined,
        routine=undefined,
        experiment:experimentPath=undefined,
        onnavigate=(evt, target) => {},
        ...props
    } = $props();

    let current = getContext("current");
    // parse Experiment path
    let experiment = $derived(experimentPath ? parsePath(experimentPath) : undefined)
    // infer from given experiment whether the reference is internal
    let internal = $derived(!experiment || current.experiment?.file?.file === experimentPath)
</script>

<div 
    class=breadcrumbs
    {...props}
>
    {#if experiment}
        <Button
            label={experiment.name}
            onclick={evt => {
                // navigate to Routine
                electron.windows.navigate(experimentPath)
                // call onnavigate function
                onnavigate(evt, routine)
            }}
            disabled={internal}
            small
        />
        {#if routine || element || param}
            <Icon 
                src="/icons/sym-arrow-right.svg"
                size=".5rem"
            />
        {/if}
    {/if}
    {#if routine}
        <Button
            label={routine}
            onclick={evt => {
                // navigate to Routine
                if (internal) {
                    current.navigate(routine)
                } else {
                    electron.windows.navigate(experimentPath, routine)
                }
                // call onnavigate function
                onnavigate(evt, routine)
            }}
            small
        />
        {#if element || param}
            <Icon 
                src="/icons/sym-arrow-right.svg"
                size=".5rem"
            />
        {/if}
    {/if}
    {#if element}
        <Button
            label={element}
            onclick={evt => {
                // navigate to element
                if (internal) {
                    current.navigate(element)
                } else {
                    electron.windows.navigate(experimentPath, element)
                }
                // call onnavigate function
                onnavigate(evt, element)
            }}
            small
        />
        {#if param}
            <Icon 
                src="/icons/sym-arrow-right.svg"
                size=".5rem"
            />
        {/if}
    {/if}
    {#if param}
        {param}
    {/if}
</div>


<style>
    .breadcrumbs {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: .5rem;
    }
</style>